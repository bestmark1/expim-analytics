# Задание №1. Архитектура и структура данных

Цель — спроектировать ядро внутренней системы управленческой аналитики EXPIM, которое объединяет закупки, складской учёт (FIFO), продажи на Ozon/Wildberries и финансовый результат, выдерживает обновления маркетплейсов задним числом и позволяет наращивать новые модули без переделки основы.

---

## 1. Архитектура системы

Выбран подход **модульного монолита с разделением на 4 слоя данных** (Ingestion → Core Ledger → Analytical Projections → Modules/AI). Для товарного бизнеса на этапе роста это даёт транзакционную целостность PostgreSQL, простоту эксплуатации и чёткие границы для будущего выделения сервисов.

```mermaid
flowchart LR
    subgraph MP["Внешние источники"]
        OZ["Ozon Seller API"]
        WB["Wildberries API"]
        ERP["Ручной ввод / 1С / Excel закупок"]
    end

    subgraph ING["1. Слой интеграций (Workers)"]
        CON_OZ["Ozon Connector"]
        CON_WB["WB Connector"]
        RAW[("mp_raw_events\n(append-only JSONB + hash)")]
        NORM["Нормализатор и\nSKU-маппер"]
    end

    subgraph CORE["2. Операционное ядро (PostgreSQL)"]
        CAT["Мастер-данные\nproducts, marketplaces,\nmarketplace_sku_mappings"]
        LEDGER["Учётный реестр\nstock_batches, sales,\nreturns, expenses"]
        FIFO["FIFO Engine\n(пересчитываемая проекция\nfifo_allocations)"]
        OUTBOX[("domain_events\n(Transactional Outbox)")]
    end

    subgraph READ["3. Аналитический слой"]
        MAT["Витрины и агрегаты\nv_daily_product_pnl,\nmaterialized / rollup tables"]
    end

    subgraph MOD["4. Подключаемые модули"]
        UI["Управленческий дашборд\n(P&L, остатки, drill-down)"]
        AUTO["Автоматизация\n(автозаказ, алерты маржи)"]
        AI["ИИ-ассистенты и агенты\n(Read-only SQL Views +\nSemantic Layer / MCP)"]
    end

    OZ --> CON_OZ --> RAW
    WB --> CON_WB --> RAW
    RAW --> NORM --> LEDGER
    ERP --> LEDGER
    CAT -.маппинг SKU.-> NORM
    LEDGER --> FIFO --> MAT
    LEDGER --> OUTBOX
    MAT --> UI
    MAT --> AUTO
    MAT --> AI
    OUTBOX -.события.-> AUTO
    OUTBOX -.события.-> AI
```

### Ключевые архитектурные принципы

1. **Единый мастер-каталог (`products`) + таблица маппинга (`marketplace_sku_mappings`).** Вся аналитика работает по внутреннему `product_id`. Разные идентификаторы Ozon (`sku`, `offer_id`) и WB (`nm_id`, `barcode`) переводятся в `product_id` на входе при нормализации.
2. **Сырые данные неизменяемы (`mp_raw_events`), а FIFO — пересчитываемая проекция (`fifo_allocations`).** Мы никогда не «затираем» историю и не храним мутируемый остаток как единственный источник правды. Если Ozon/WB прислал корректировку или бухгалтер внёс закупку задним числом, движок пересчитывает `fifo_allocations` по затронутому `product_id` в одной транзакции.
3. **Устранение SQL fan-out на уровне контракта.** У одной продажи может быть несколько FIFO-партий и несколько строк расходов (`commission`, `logistics`, `ads`). Агрегация себестоимости и расходов всегда выполняется в независимых CTE/подзапросах по `sale_id` до объединения с продажами.

---

## 2. Основные сущности и структура БД (ERD)

Полный SQL DDL находится в [docs/schema.sql](schema.sql).

```mermaid
erDiagram
    products ||--o{ marketplace_sku_mappings : "имеет коды на МП"
    marketplaces ||--o{ marketplace_sku_mappings : "площадка"
    suppliers ||--o{ purchase_receipts : "поставляет"
    purchase_receipts ||--o{ stock_batches : "содержит партии"
    products ||--o{ stock_batches : "закупается партиями"

    marketplaces ||--o{ mp_raw_events : "сырые события"
    sync_runs ||--o{ mp_raw_events : "загружено в запуске"

    marketplaces ||--o{ sales : "продажи"
    products ||--o{ sales : "проданный товар"
    mp_raw_events ||--o| sales : "источник"

    sales ||--o{ fifo_allocations : "списание себестоимости"
    stock_batches ||--o{ fifo_allocations : "расход партии FIFO"

    sales ||--o{ returns : "возвраты"
    sales ||--o{ expenses : "прямые расходы на продажу"
    marketplaces ||--o{ expenses : "расходы площадки"
    products ||--o{ expenses : "аллокация расходов на товар"

    products {
        bigint id PK
        text internal_sku UK
        text name
    }
    marketplace_sku_mappings {
        bigint id PK
        bigint product_id FK
        smallint marketplace_id FK
        text external_sku
        text barcode
    }
    stock_batches {
        bigint id PK
        bigint product_id FK
        date purchase_date
        int initial_qty
        numeric unit_cost
        text source_type
    }
    sales {
        bigint id PK
        smallint marketplace_id FK
        bigint product_id FK
        text external_order_id
        date sale_date
        int qty
        numeric unit_price
        text status
    }
    fifo_allocations {
        bigint id PK
        bigint sale_id FK
        bigint batch_id FK
        int qty
        numeric unit_cost
    }
    expenses {
        bigint id PK
        smallint marketplace_id FK
        bigint product_id FK
        bigint sale_id FK
        date expense_date
        text category
        numeric amount
    }
    returns {
        bigint id PK
        bigint sale_id FK
        date return_date
        int qty
        numeric refund_amount
        bool is_sellable
    }
```

### Назначение ключевых таблиц

| Сущность | Роль | Почему именно так |
|---|---|---|
| `products` + `marketplace_sku_mappings` | Единый SKU и внешние ID площадок | Один товар продаётся на Ozon и WB под разными артикулами и штрихкодами |
| `purchase_receipts` + `stock_batches` | Закупки и FIFO-партии | Каждое поступление фиксирует свою дату и цену закупки; `source_type` позволяет учитывать возвраты в товарный сток (`return_restock`) |
| `sales` + `returns` | Реализация и возвраты | Возврат не удаляет продажу, а создаёт связанную операцию возврата (при `is_sellable=true` формирует партию возврата или корректирует остаток по выбранной учётной политике) |
| `expenses` | Комиссия, логистика, реклама, хранение, штрафы | Нормализованные строки с `category` и опциональным `sale_id` позволяют учитывать как расходы на конкретную продажу, так и распределяемые расходы (реклама/хранение на SKU за день) |
| `fifo_allocations` | Расшифровка FIFO | Показывает собственнику в drill-down, из какой именно партии и по какой цене взята каждая проданная единица |
| `mp_raw_events` + `sync_runs` | Аудит и защита от заднечисленных правок | Хранит сырой JSON с `payload_hash`; при изменении данных МП за прошлую неделю старый снимок остаётся в истории, а новая версия запускает пересчёт |

---

## 3. Как связаны поступления, товары, продажи и финансы

Сквозная цепочка расчёта прибыли и остатков на примере **Товара А**:

1. **Закупка → Партии (`stock_batches`)**:
   - Партия #1 (`01.12`): `1 шт × 800 ₽`
   - Партия #2 (`03.12`): `3 шт × 1 000 ₽`
2. **Продажа (`sales`)**:
   - `05.12 Ozon`: `2 шт × 1 500 ₽ = 3 000 ₽` (выручка)
3. **FIFO-списание (`fifo_allocations`)** — строго по `(purchase_date ASC, batch.id ASC)`:
   - `1 шт` из Партии #1 (`800 ₽`) + `1 шт` из Партии #2 (`1 000 ₽`) → **COGS = 1 800 ₽**.
4. **Расходы (`expenses`, `sale_id = sale#1`)**:
   - `commission = 300 ₽`, `logistics = 100 ₽`, `ads = 150 ₽` → **Расходы = 550 ₽**.
5. **Финансовый результат и остаток**:
   - **Прибыль продажи** = `3 000 − 1 800 − 550 = 650 ₽`.
   - **Остаток в Партии #2** после продаж `05.12` (1 шт) и `06.12` (1 шт): `3 − 2 = 1 шт × 1 000 ₽ = 1 000 ₽`.
   - **Балансовое тождество** (автопроверка целостности): `Сумма закупок == COGS проданного + Стоимость остатков`.

---

## 4. Организация интеграции с API Ozon и Wildberries

Интеграции изолированы в независимых коннекторах за единым интерфейсом (`MarketplaceConnector`), чтобы специфика API площадок не протекала в финансовое ядро:

1. **Раздельный съём по расписанию + скользящее окно перепроверки:**
   - Оперативные заказы/продажи — каждые 15–30 минут.
   - Финансовые отчёты и расходы (Ozon `/v3/finance/transaction/list`, WB `reportDetailByPeriod`) — раз в час + **ночная сверка за последние 14–30 дней**, потому что WB и Ozon регулярно доначисляют логистику, хранение и корректируют отчёты реализации задним числом.
2. **Двухфазная запись (Raw Staging → Normalized Ledger):**
   - Коннектор сохраняет сырой ответ в `mp_raw_events` с ключом `(marketplace_id, entity_type, external_event_id, payload_hash)`.
   - Если `payload_hash` не изменился — повторная выгрузка игнорируется (идемпотентность).
   - Если `payload_hash` изменился — пишется новая версия сырого события, обновляется запись в `sales`/`expenses`/`returns`, и ставится задача пересчёта FIFO/агрегатов для `(product_id, event_date)`.
3. **Контроль несмапленных SKU:**
   - Если пришёл новый `external_sku` без связки в `marketplace_sku_mappings`, событие остаётся в `mp_raw_events` со статусом `unmapped`, а система шлёт алерт менеджеру (финансовый отчёт явно подсвечивает наличие несмапленных операций вместо молчаливого пропуска).
4. **Устойчивость к лимитам API:**
   - Per-marketplace rate limiter, экспоненциальный retry на `429/5xx`, курсорная пагинация и аудит каждого запуска в `sync_runs`.

---

## 5. Подключение новых модулей без переработки основы

Основа системы спроектирована так, чтобы новые направления подключались **аддитивно** (через чтение стабильных контрактов и подписку на события), не меняя ядро учёта:

| Будущий модуль | Как подключается к ядру | Что НЕ требует переделки |
|---|---|---|
| **Закупки и автозаказ** | Читает `v_inventory_balances` + темп продаж из `v_daily_product_pnl`, создаёт черновики в `purchase_receipts` | Схема продаж, FIFO и витрины P&L |
| **Складской учёт (FBO/FBS/собственный склад)** | Добавляет таблицу `warehouses` и `warehouse_id` в `stock_batches` и `sales` (либо отдельную таблицу перемещений `stock_transfers`) | Формулы P&L и API маркетплейсов |
| **Полный финучёт (налоги, ОХР, ДДС)** | Новая таблица `overhead_expenses` (аренда, ФОТ, налоги) + надстройка `v_company_pnl` поверх `v_daily_product_pnl` | Товарная юнит-экономика и FIFO |
| **Автоматизация процессов** | Подписчик на `domain_events` (Outbox): алерт при падении маржи ниже порога, стоп-кран на рекламу при остатке < 5 дней | Синхронные пути записи и отчётности |
| **ИИ-ассистенты и агенты** | Работают через **read-only слой**: стабильные SQL-представления (`v_daily_product_pnl`, `v_inventory_balances`), единый `GLOSSARY.md` / semantic layer и MCP-инструменты с запретом прямой записи в учётные таблицы | Вся бизнес-логика расчётов остаётся детерминированной в коде/SQL |

---

## Краткое обоснование технических решений

- **PostgreSQL как целевая БД (SQLite в прототипе):** ACID-транзакции критичны для FIFO и финансовой отчётности; `JSONB` закрывает хранение сырых ответов Ozon/WB без отдельной NoSQL-базы.
- **Пересчитываемый FIFO вместо мутации остатков «на лету»:** единственный надёжный способ пережить заднечисленные корректировки маркетплейсов и опоздавшие накладные поставщиков без расхождения баланса.
- **Разделение `sales`, `expenses`, `fifo_allocations`:** даёт собственнику прозрачный drill-down до каждой партии закупки и каждой статьи расхода.
