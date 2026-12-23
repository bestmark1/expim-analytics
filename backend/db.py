"""Инициализация SQLite, сидирование тестовых данных EXPIM и транзакционные операции записи."""

from __future__ import annotations

import os
import sqlite3
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from backend.fifo import recalculate_fifo

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = ROOT / "data" / "expim.db"

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS products (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    internal_sku    TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS marketplaces (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    code            TEXT NOT NULL UNIQUE CHECK (code IN ('ozon', 'wb')),
    name            TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS marketplace_sku_mappings (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id          INTEGER NOT NULL REFERENCES products(id),
    marketplace_id      INTEGER NOT NULL REFERENCES marketplaces(id),
    external_sku        TEXT NOT NULL,
    external_offer_id   TEXT NOT NULL,
    UNIQUE (marketplace_id, external_sku)
);

CREATE TABLE IF NOT EXISTS stock_batches (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id      INTEGER NOT NULL REFERENCES products(id),
    purchase_date   TEXT NOT NULL,
    initial_qty     INTEGER NOT NULL CHECK (initial_qty > 0),
    unit_cost       REAL NOT NULL CHECK (unit_cost >= 0),
    notes           TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_stock_batches_fifo
    ON stock_batches (product_id, purchase_date ASC, id ASC);

CREATE TABLE IF NOT EXISTS sales (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    marketplace_id  INTEGER NOT NULL REFERENCES marketplaces(id),
    product_id      INTEGER NOT NULL REFERENCES products(id),
    sale_date       TEXT NOT NULL,
    qty             INTEGER NOT NULL CHECK (qty > 0),
    unit_price      REAL NOT NULL CHECK (unit_price >= 0),
    notes           TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_sales_date_mp
    ON sales (sale_date, marketplace_id, product_id);

CREATE TABLE IF NOT EXISTS expenses (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id         INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    marketplace_id  INTEGER NOT NULL REFERENCES marketplaces(id),
    product_id      INTEGER NOT NULL REFERENCES products(id),
    expense_date    TEXT NOT NULL,
    category        TEXT NOT NULL CHECK (category IN ('commission', 'logistics', 'ads')),
    amount          REAL NOT NULL CHECK (amount >= 0),
    UNIQUE (sale_id, category)
);

CREATE INDEX IF NOT EXISTS idx_expenses_sale
    ON expenses (sale_id);

CREATE TABLE IF NOT EXISTS fifo_allocations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id         INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    batch_id        INTEGER NOT NULL REFERENCES stock_batches(id),
    product_id      INTEGER NOT NULL REFERENCES products(id),
    qty             INTEGER NOT NULL CHECK (qty > 0),
    unit_cost       REAL NOT NULL CHECK (unit_cost >= 0),
    UNIQUE (sale_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_fifo_sale ON fifo_allocations (sale_id);
CREATE INDEX IF NOT EXISTS idx_fifo_batch ON fifo_allocations (batch_id);
"""


def _round_money(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def get_db_path() -> Path:
    env_path = os.environ.get("EXPIM_DB_PATH")
    if env_path:
        return Path(env_path)
    # На Vercel файловая система кода read-only, для SQLite используется /tmp
    if os.environ.get("VERCEL"):
        return Path("/tmp/expim.db")
    return DEFAULT_DB_PATH


def get_connection(
    db_path: Path | None = None, *, ensure_schema: bool = True
) -> sqlite3.Connection:
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    need_bootstrap = ensure_schema and (not path.exists() or path.stat().st_size == 0)
    conn = sqlite3.connect(str(path), isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    if need_bootstrap:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.executescript(SCHEMA_SQL)
        count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if count == 0:
            seed_expim_data(conn)
    return conn


def init_db(db_path: Path | None = None, *, seed_if_empty: bool = True) -> Path:
    path = db_path or get_db_path()
    conn = get_connection(path, ensure_schema=False)
    try:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.executescript(SCHEMA_SQL)
        if seed_if_empty:
            count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
            if count == 0:
                seed_expim_data(conn)
    finally:
        conn.close()
    return path


def seed_expim_data(conn: sqlite3.Connection) -> None:
    """Заполняет базу точными тестовыми данными из задания EXPIM."""
    conn.execute("BEGIN IMMEDIATE")
    try:
        conn.execute("DELETE FROM fifo_allocations")
        conn.execute("DELETE FROM expenses")
        conn.execute("DELETE FROM sales")
        conn.execute("DELETE FROM stock_batches")
        conn.execute("DELETE FROM marketplace_sku_mappings")
        conn.execute("DELETE FROM products")
        conn.execute("DELETE FROM marketplaces")
        conn.execute(
            "DELETE FROM sqlite_sequence WHERE name IN "
            "('products','marketplaces','marketplace_sku_mappings',"
            "'stock_batches','sales','expenses','fifo_allocations')"
        )

        # Маркетплейсы
        conn.execute("INSERT INTO marketplaces (code, name) VALUES ('ozon', 'Ozon')")
        ozon_id = int(conn.execute("SELECT id FROM marketplaces WHERE code = 'ozon'").fetchone()[0])
        conn.execute("INSERT INTO marketplaces (code, name) VALUES ('wb', 'Wildberries')")
        wb_id = int(conn.execute("SELECT id FROM marketplaces WHERE code = 'wb'").fetchone()[0])

        # Товары и маппинг внешних SKU на Ozon и Wildberries
        cur_a = conn.execute(
            "INSERT INTO products (internal_sku, name) VALUES ('EXP-SKU-A', 'Товар А')"
        )
        prod_a = int(cur_a.lastrowid)
        cur_b = conn.execute(
            "INSERT INTO products (internal_sku, name) VALUES ('EXP-SKU-B', 'Товар Б')"
        )
        prod_b = int(cur_b.lastrowid)

        conn.executemany(
            """
            INSERT INTO marketplace_sku_mappings
                (product_id, marketplace_id, external_sku, external_offer_id)
            VALUES (?, ?, ?, ?)
            """,
            [
                (prod_a, ozon_id, "OZ-104210", "EXP-A-OZ"),
                (prod_a, wb_id, "WB-8841201", "EXP-A-WB"),
                (prod_b, ozon_id, "OZ-104895", "EXP-B-OZ"),
                (prod_b, wb_id, "WB-8849904", "EXP-B-WB"),
            ],
        )

        # Поступления товаров (01.12, 03.12, 04.12)
        conn.executemany(
            """
            INSERT INTO stock_batches (product_id, purchase_date, initial_qty, unit_cost, notes)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (prod_a, "2025-12-01", 1, 800.0, "Первая закупка партии А"),
                (prod_a, "2025-12-03", 3, 1000.0, "Дозакупка по новой цене"),
                (prod_b, "2025-12-04", 5, 600.0, "Основная партия Б"),
            ],
        )

        # Продажи и привязанные к ним расходы (05.12, 06.12, 07.12)
        sales_spec = [
            (ozon_id, prod_a, "2025-12-05", 2, 1500.0, "Продажа на Ozon", 300.0, 100.0, 150.0),
            (wb_id, prod_a, "2025-12-06", 1, 1500.0, "Продажа на Wildberries", 150.0, 50.0, 100.0),
            (ozon_id, prod_b, "2025-12-07", 2, 1200.0, "Продажа на Ozon", 240.0, 120.0, 80.0),
        ]

        for mp_id, prod_id, s_date, qty, price, notes, comm, logi, ads in sales_spec:
            cur = conn.execute(
                """
                INSERT INTO sales (marketplace_id, product_id, sale_date, qty, unit_price, notes)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (mp_id, prod_id, s_date, qty, price, notes),
            )
            sale_id = int(cur.lastrowid)
            conn.executemany(
                """
                INSERT INTO expenses
                    (sale_id, marketplace_id, product_id, expense_date, category, amount)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    (sale_id, mp_id, prod_id, s_date, "commission", comm),
                    (sale_id, mp_id, prod_id, s_date, "logistics", logi),
                    (sale_id, mp_id, prod_id, s_date, "ads", ads),
                ],
            )

        recalculate_fifo(conn)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise


def create_purchase(
    conn: sqlite3.Connection,
    *,
    product_id: int | None,
    new_product_name: str | None,
    purchase_date: str,
    qty: int,
    unit_cost: float,
    notes: str = "",
) -> dict:
    """Добавляет партию поступления и пересчитывает FIFO по товару (в т.ч. задним числом)."""
    rounded_cost = _round_money(unit_cost)
    conn.execute("BEGIN IMMEDIATE")
    try:
        resolved_product_id = product_id
        if resolved_product_id is None:
            assert new_product_name is not None
            normalized_name = " ".join(new_product_name.split())
            target_key = normalized_name.casefold()
            # SQLite LOWER() работает только с ASCII, поэтому кириллический дедуп делаем в Python
            existing_rows = conn.execute("SELECT id, name FROM products").fetchall()
            matched = next(
                (
                    r
                    for r in existing_rows
                    if " ".join(str(r["name"]).split()).casefold() == target_key
                ),
                None,
            )
            if matched:
                resolved_product_id = int(matched["id"])
            else:
                next_num = int(conn.execute("SELECT COUNT(*) + 1 FROM products").fetchone()[0])
                sku = f"EXP-SKU-{next_num:03d}"
                cur_p = conn.execute(
                    "INSERT INTO products (internal_sku, name) VALUES (?, ?)",
                    (sku, normalized_name),
                )
                resolved_product_id = int(cur_p.lastrowid)
                mps = conn.execute("SELECT id, code FROM marketplaces").fetchall()
                for mp in mps:
                    prefix = "OZ" if mp["code"] == "ozon" else "WB"
                    conn.execute(
                        """
                        INSERT INTO marketplace_sku_mappings
                            (product_id, marketplace_id, external_sku, external_offer_id)
                        VALUES (?, ?, ?, ?)
                        """,
                        (
                            resolved_product_id,
                            int(mp["id"]),
                            f"{prefix}-{105000 + resolved_product_id}",
                            f"{sku}-{prefix}",
                        ),
                    )
        else:
            exists = conn.execute(
                "SELECT id FROM products WHERE id = ?",
                (resolved_product_id,),
            ).fetchone()
            if not exists:
                raise LookupError(f"Товар с id={resolved_product_id} не найден")

        cur = conn.execute(
            """
            INSERT INTO stock_batches (product_id, purchase_date, initial_qty, unit_cost, notes)
            VALUES (?, ?, ?, ?, ?)
            """,
            (resolved_product_id, purchase_date, qty, rounded_cost, notes.strip()),
        )
        batch_id = int(cur.lastrowid)

        recalculate_fifo(conn, product_id=resolved_product_id)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    row = conn.execute(
        """
        SELECT b.id, b.product_id, p.name AS product_name, p.internal_sku,
               b.purchase_date, b.initial_qty, b.unit_cost, b.notes
        FROM stock_batches b
        JOIN products p ON p.id = b.product_id
        WHERE b.id = ?
        """,
        (batch_id,),
    ).fetchone()
    return dict(row)


def create_sale(
    conn: sqlite3.Connection,
    *,
    marketplace_code: str,
    product_id: int,
    sale_date: str,
    qty: int,
    unit_price: float,
    commission: float = 0.0,
    logistics: float = 0.0,
    ads: float = 0.0,
    notes: str = "",
) -> dict:
    """Добавляет продажу с расходами и атомарно пересчитывает FIFO."""
    rounded_price = _round_money(unit_price)
    rounded_comm = _round_money(commission)
    rounded_logi = _round_money(logistics)
    rounded_ads = _round_money(ads)

    conn.execute("BEGIN IMMEDIATE")
    try:
        mp_row = conn.execute(
            "SELECT id FROM marketplaces WHERE code = ?",
            (marketplace_code,),
        ).fetchone()
        if not mp_row:
            raise LookupError(f"Маркетплейс '{marketplace_code}' не найден")
        mp_id = int(mp_row["id"])

        prod_row = conn.execute(
            "SELECT id FROM products WHERE id = ?",
            (product_id,),
        ).fetchone()
        if not prod_row:
            raise LookupError(f"Товар с id={product_id} не найден")

        cur = conn.execute(
            """
            INSERT INTO sales (marketplace_id, product_id, sale_date, qty, unit_price, notes)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (mp_id, product_id, sale_date, qty, rounded_price, notes.strip()),
        )
        sale_id = int(cur.lastrowid)

        conn.executemany(
            """
            INSERT INTO expenses
                (sale_id, marketplace_id, product_id, expense_date, category, amount)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                (sale_id, mp_id, product_id, sale_date, "commission", rounded_comm),
                (sale_id, mp_id, product_id, sale_date, "logistics", rounded_logi),
                (sale_id, mp_id, product_id, sale_date, "ads", rounded_ads),
            ],
        )

        # Проверит остаток на дату продажи и пересчитает FIFO; при нехватке откатит транзакцию
        recalculate_fifo(conn, product_id=product_id)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

    allocs = conn.execute(
        """
        SELECT fa.batch_id, b.purchase_date, fa.qty, fa.unit_cost,
               ROUND(fa.qty * fa.unit_cost, 2) AS line_cost
        FROM fifo_allocations fa
        JOIN stock_batches b ON b.id = fa.batch_id
        WHERE fa.sale_id = ?
        ORDER BY b.purchase_date ASC, b.id ASC
        """,
        (sale_id,),
    ).fetchall()

    return {
        "id": sale_id,
        "marketplace_code": marketplace_code,
        "product_id": product_id,
        "sale_date": sale_date,
        "qty": qty,
        "unit_price": rounded_price,
        "revenue": _round_money(qty * rounded_price),
        "cogs": _round_money(sum(float(a["line_cost"]) for a in allocs)),
        "expenses_total": _round_money(rounded_comm + rounded_logi + rounded_ads),
        "fifo_allocations": [dict(a) for a in allocs],
    }
