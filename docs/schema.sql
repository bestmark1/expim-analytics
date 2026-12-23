-- =============================================================================
-- EXPIM Management Analytics — Целевая схема БД (PostgreSQL 16+)
-- В локальном прототипе используется эквивалентная облегчённая SQLite-схема
-- (см. backend/db.py), сохраняющая те же связи и инварианты FIFO.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Мастер-данные (Core Catalog & Marketplaces)
-- -----------------------------------------------------------------------------

CREATE TABLE products (
    id              BIGSERIAL PRIMARY KEY,
    internal_sku    TEXT NOT NULL UNIQUE,      -- Единый внутренний артикул компании
    name            TEXT NOT NULL,
    category        TEXT,
    unit            TEXT NOT NULL DEFAULT 'шт',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE marketplaces (
    id              SMALLSERIAL PRIMARY KEY,
    code            TEXT NOT NULL UNIQUE CHECK (code IN ('ozon', 'wb')),
    name            TEXT NOT NULL
);

-- Маппинг разных внешних идентификаторов маркетплейсов на один внутренний товар
CREATE TABLE marketplace_sku_mappings (
    id                  BIGSERIAL PRIMARY KEY,
    product_id          BIGINT NOT NULL REFERENCES products(id),
    marketplace_id      SMALLINT NOT NULL REFERENCES marketplaces(id),
    external_sku        TEXT NOT NULL,         -- Ozon sku / WB nm_id
    external_offer_id   TEXT,                  -- Ozon offer_id / WB supplierArticle
    barcode             TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (marketplace_id, external_sku)
);

CREATE INDEX idx_mp_sku_product ON marketplace_sku_mappings (product_id);
CREATE INDEX idx_mp_sku_barcode ON marketplace_sku_mappings (marketplace_id, barcode);

-- -----------------------------------------------------------------------------
-- 2. Интеграционный слой (Immutable Raw Staging & Sync Audit)
-- -----------------------------------------------------------------------------

CREATE TABLE sync_runs (
    id              BIGSERIAL PRIMARY KEY,
    marketplace_id  SMALLINT NOT NULL REFERENCES marketplaces(id),
    entity_type     TEXT NOT NULL,             -- orders, sales, returns, finance_transactions
    window_from     TIMESTAMPTZ NOT NULL,
    window_to       TIMESTAMPTZ NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
    records_fetched INTEGER NOT NULL DEFAULT 0,
    records_changed INTEGER NOT NULL DEFAULT 0,
    error_message   TEXT,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ
);

-- Сырые ответы API маркетплейсов (append-only / versioned по payload_hash)
-- Позволяют безопасно обрабатывать обновления задним числом и пересобирать витрины
CREATE TABLE mp_raw_events (
    id                  BIGSERIAL PRIMARY KEY,
    marketplace_id      SMALLINT NOT NULL REFERENCES marketplaces(id),
    entity_type         TEXT NOT NULL,         -- sale, return, finance_tx, ad_spend
    external_event_id   TEXT NOT NULL,         -- Уникальный ID операции у Ozon / WB
    event_date          DATE NOT NULL,         -- Дата операции в учёте МП
    payload             JSONB NOT NULL,
    payload_hash        TEXT NOT NULL,         -- SHA-256 от канонического JSON
    mapping_status      TEXT NOT NULL DEFAULT 'mapped'
                        CHECK (mapping_status IN ('mapped', 'unmapped')),
    sync_run_id         BIGINT REFERENCES sync_runs(id),
    received_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (marketplace_id, entity_type, external_event_id, payload_hash)
);

CREATE INDEX idx_raw_events_lookup
    ON mp_raw_events (marketplace_id, entity_type, external_event_id, received_at DESC);
CREATE INDEX idx_raw_events_date ON mp_raw_events (event_date);

-- -----------------------------------------------------------------------------
-- 3. Закупки и складские партии (Purchasing & Inventory Lots)
-- -----------------------------------------------------------------------------

CREATE TABLE suppliers (
    id              BIGSERIAL PRIMARY KEY,
    name            TEXT NOT NULL UNIQUE,
    inn             TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchase_receipts (
    id              BIGSERIAL PRIMARY KEY,
    supplier_id     BIGINT REFERENCES suppliers(id),
    receipt_date    DATE NOT NULL,
    document_no     TEXT,
    currency        CHAR(3) NOT NULL DEFAULT 'RUB',
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Каждая строка поступления образует отдельную FIFO-партию
CREATE TABLE stock_batches (
    id              BIGSERIAL PRIMARY KEY,
    receipt_id      BIGINT REFERENCES purchase_receipts(id),
    product_id      BIGINT NOT NULL REFERENCES products(id),
    purchase_date   DATE NOT NULL,
    initial_qty     INTEGER NOT NULL CHECK (initial_qty > 0),
    unit_cost       NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    source_type     TEXT NOT NULL DEFAULT 'purchase'
                    CHECK (source_type IN ('purchase', 'return_restock', 'adjustment')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stock_batches_fifo
    ON stock_batches (product_id, purchase_date ASC, id ASC);

-- -----------------------------------------------------------------------------
-- 4. Продажи, возвраты и расходы маркетплейсов (Normalized Ledger)
-- -----------------------------------------------------------------------------

CREATE TABLE sales (
    id                      BIGSERIAL PRIMARY KEY,
    marketplace_id          SMALLINT NOT NULL REFERENCES marketplaces(id),
    product_id              BIGINT NOT NULL REFERENCES products(id),
    external_order_id       TEXT,              -- Номер отправления / заказа на МП
    external_order_line_id  TEXT,              -- Идемпотентный ключ позиции заказа (поддержка мультитоварных заказов)
    sale_date               DATE NOT NULL,
    qty                     INTEGER NOT NULL CHECK (qty > 0),
    unit_price              NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    status                  TEXT NOT NULL DEFAULT 'completed'
                            CHECK (status IN ('completed', 'cancelled', 'returned')),
    raw_event_id            BIGINT REFERENCES mp_raw_events(id),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (marketplace_id, external_order_line_id)
);

CREATE INDEX idx_sales_date_mp ON sales (sale_date, marketplace_id, product_id);

CREATE TABLE returns (
    id                  BIGSERIAL PRIMARY KEY,
    sale_id             BIGINT NOT NULL REFERENCES sales(id),
    marketplace_id      SMALLINT NOT NULL REFERENCES marketplaces(id),
    product_id          BIGINT NOT NULL REFERENCES products(id),
    external_return_id  TEXT,
    return_date         DATE NOT NULL,
    qty                 INTEGER NOT NULL CHECK (qty > 0),
    refund_amount       NUMERIC(12, 2) NOT NULL CHECK (refund_amount >= 0),
    return_logistics    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    is_sellable         BOOLEAN NOT NULL DEFAULT TRUE, -- TRUE -> возврат в партию, FALSE -> списание в брак
    raw_event_id        BIGINT REFERENCES mp_raw_events(id),
    UNIQUE (marketplace_id, external_return_id)
);

-- Унифицированный реестр расходов (комиссия, логистика, реклама, хранение, штрафы)
-- Привязан либо к конкретной продаже (sale_id), либо к товару/площадке на дату (например, реклама/хранение)
CREATE TABLE expenses (
    id                  BIGSERIAL PRIMARY KEY,
    marketplace_id      SMALLINT NOT NULL REFERENCES marketplaces(id),
    product_id          BIGINT REFERENCES products(id),
    sale_id             BIGINT REFERENCES sales(id),
    external_tx_id      TEXT,
    expense_date        DATE NOT NULL,
    category            TEXT NOT NULL
                        CHECK (category IN ('commission', 'logistics', 'ads', 'storage', 'penalty', 'other')),
    amount              NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    raw_event_id        BIGINT REFERENCES mp_raw_events(id),
    UNIQUE (marketplace_id, external_tx_id, category)
);

CREATE INDEX idx_expenses_sale ON expenses (sale_id);
CREATE INDEX idx_expenses_date_mp ON expenses (expense_date, marketplace_id, product_id);

-- -----------------------------------------------------------------------------
-- 5. FIFO-проекция (Пересчитываемый слой себестоимости и остатков)
-- -----------------------------------------------------------------------------

-- При любом заднечисленном изменении (новая ранняя закупка, корректировка продажи/возврата)
-- проекция атомарно пересчитывается по затронутому product_id от min(effective_date).
CREATE TABLE fifo_allocations (
    id              BIGSERIAL PRIMARY KEY,
    sale_id         BIGINT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    batch_id        BIGINT NOT NULL REFERENCES stock_batches(id),
    product_id      BIGINT NOT NULL REFERENCES products(id),
    qty             INTEGER NOT NULL CHECK (qty > 0),
    unit_cost       NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    allocated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (sale_id, batch_id)
);

CREATE INDEX idx_fifo_sale ON fifo_allocations (sale_id);
CREATE INDEX idx_fifo_batch ON fifo_allocations (batch_id);

-- -----------------------------------------------------------------------------
-- 6. Outbox-события и аналитические витрины для модулей и ИИ-агентов
-- -----------------------------------------------------------------------------

CREATE TABLE domain_events (
    id              BIGSERIAL PRIMARY KEY,
    event_type      TEXT NOT NULL,             -- e.g. 'fifo.recalculated', 'batch.created', 'sale.synced'
    aggregate_id    TEXT NOT NULL,
    payload         JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at    TIMESTAMPTZ
);

-- Блокировка закрытых бухгалтерских периодов от тихих заднечисленных правок
CREATE TABLE closed_periods (
    period_month    DATE PRIMARY KEY,          -- Первое число закрытого месяца (YYYY-MM-01)
    closed_by       TEXT NOT NULL,
    closed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Стабильный read-контракт дневного P&L для BI / дашбордов / ИИ-ассистентов.
-- Включает как прямые расходы на продажу (sale_id IS NOT NULL), так и непрямые
-- расходы (реклама, хранение, штрафы с sale_id IS NULL) через FULL OUTER JOIN по зерну дня.
CREATE VIEW v_daily_product_pnl AS
WITH cogs_by_sale AS (
    SELECT sale_id, SUM(qty * unit_cost) AS cogs
    FROM fifo_allocations
    GROUP BY sale_id
),
sales_daily AS (
    SELECT
        s.sale_date AS report_date,
        s.marketplace_id,
        s.product_id,
        SUM(s.qty) AS qty_sold,
        SUM(s.qty * s.unit_price) AS revenue,
        COALESCE(SUM(c.cogs), 0) AS cogs
    FROM sales s
    LEFT JOIN cogs_by_sale c ON c.sale_id = s.id
    WHERE s.status = 'completed'
    GROUP BY s.sale_date, s.marketplace_id, s.product_id
),
expenses_daily AS (
    SELECT
        expense_date AS report_date,
        marketplace_id,
        product_id,
        SUM(CASE WHEN category = 'commission' THEN amount ELSE 0 END) AS commission,
        SUM(CASE WHEN category = 'logistics'  THEN amount ELSE 0 END) AS logistics,
        SUM(CASE WHEN category = 'ads'        THEN amount ELSE 0 END) AS ads,
        SUM(CASE WHEN category IN ('storage', 'penalty', 'other') THEN amount ELSE 0 END) AS other_expenses,
        SUM(amount) AS expenses_total
    FROM expenses
    GROUP BY expense_date, marketplace_id, product_id
)
SELECT
    COALESCE(sd.report_date, ed.report_date) AS report_date,
    m.code AS marketplace,
    p.internal_sku,
    p.name AS product_name,
    COALESCE(sd.qty_sold, 0) AS qty_sold,
    COALESCE(sd.revenue, 0) AS revenue,
    COALESCE(sd.cogs, 0) AS cogs,
    COALESCE(ed.commission, 0) AS commission,
    COALESCE(ed.logistics, 0) AS logistics,
    COALESCE(ed.ads, 0) AS ads,
    COALESCE(ed.other_expenses, 0) AS other_expenses,
    COALESCE(ed.expenses_total, 0) AS expenses_total,
    COALESCE(sd.revenue, 0) - COALESCE(sd.cogs, 0) - COALESCE(ed.expenses_total, 0) AS net_profit
FROM sales_daily sd
FULL OUTER JOIN expenses_daily ed
    ON ed.report_date = sd.report_date
   AND ed.marketplace_id = sd.marketplace_id
   AND ed.product_id = sd.product_id
JOIN marketplaces m ON m.id = COALESCE(sd.marketplace_id, ed.marketplace_id)
LEFT JOIN products p ON p.id = COALESCE(sd.product_id, ed.product_id);

-- Стабильный read-контракт текущих остатков по FIFO-партиям
CREATE VIEW v_inventory_balances AS
WITH alloc_by_batch AS (
    SELECT batch_id, SUM(qty) AS allocated_qty
    FROM fifo_allocations
    GROUP BY batch_id
)
SELECT
    b.id AS batch_id,
    p.id AS product_id,
    p.internal_sku,
    p.name AS product_name,
    b.purchase_date,
    b.initial_qty,
    COALESCE(a.allocated_qty, 0) AS allocated_qty,
    b.initial_qty - COALESCE(a.allocated_qty, 0) AS remaining_qty,
    b.unit_cost,
    (b.initial_qty - COALESCE(a.allocated_qty, 0)) * b.unit_cost AS remaining_value
FROM stock_batches b
JOIN products p ON p.id = b.product_id
LEFT JOIN alloc_by_batch a ON a.batch_id = b.id;
