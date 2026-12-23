"""Формирование управленческой отчётности, разрезов, остатков и детализации (drill-down)."""

from __future__ import annotations

import sqlite3
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANAGEMENT_REPORT_SQL_PATH = ROOT / "sql" / "management_report.sql"


def load_management_report_sql() -> str:
    return MANAGEMENT_REPORT_SQL_PATH.read_text(encoding="utf-8")


def _fmt_short_date(iso_date: str) -> str:
    parts = iso_date.split("-")
    if len(parts) == 3:
        return f"{parts[2]}.{parts[1]}"
    return iso_date


def _fmt_rub_amount(value: float) -> str:
    rounded = Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if rounded == rounded.to_integral_value():
        return f"{int(rounded):,}".replace(",", " ")
    return f"{rounded:,.2f}".replace(",", " ").replace(".", ",")


def _round_half_up(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _pct(part: float, whole: float) -> float:
    if whole == 0:
        return 0.0
    return _round_half_up(part * 100.0 / whole)


def run_management_report_sql(
    conn: sqlite3.Connection,
    *,
    date_from: str | None = None,
    date_to: str | None = None,
    marketplace_code: str | None = None,
    product_id: int | None = None,
) -> list[dict]:
    """Выполняет sql/management_report.sql напрямую и возвращает строки отчёта."""
    sql = load_management_report_sql()
    rows = conn.execute(
        sql,
        {
            "date_from": date_from,
            "date_to": date_to,
            "marketplace_code": marketplace_code,
            "product_id": product_id,
        },
    ).fetchall()
    return [dict(r) for r in rows]


def build_dashboard_payload(
    conn: sqlite3.Connection,
    *,
    date_from: str | None = None,
    date_to: str | None = None,
    marketplace_code: str | None = None,
    product_id: int | None = None,
) -> dict:
    """Собирает полный аналитический срез для дашборда руководителя."""
    mp_filter = None if marketplace_code in (None, "", "all") else marketplace_code

    bounds = conn.execute(
        """
        SELECT MIN(d) AS min_date, MAX(d) AS max_date
        FROM (
            SELECT purchase_date AS d FROM stock_batches
            UNION ALL
            SELECT sale_date AS d FROM sales
        )
        """
    ).fetchone()
    min_date = bounds["min_date"]
    max_date = bounds["max_date"]

    # 1. Основной SQL-отчёт по парам (маркетплейс, товар) за период
    sql_rows = run_management_report_sql(
        conn,
        date_from=date_from,
        date_to=date_to,
        marketplace_code=mp_filter,
        product_id=product_id,
    )

    query_params = {
        "date_from": date_from,
        "date_to": date_to,
        "marketplace_code": mp_filter,
        "product_id": product_id,
    }

    # 2. Детализированные продажи за период с FIFO-аллокациями и статьями расходов
    sales_rows = conn.execute(
        """
        WITH expenses_by_sale AS (
            SELECT
                sale_id,
                SUM(CASE WHEN category = 'commission' THEN amount ELSE 0 END) AS commission,
                SUM(CASE WHEN category = 'logistics'  THEN amount ELSE 0 END) AS logistics,
                SUM(CASE WHEN category = 'ads'        THEN amount ELSE 0 END) AS ads,
                SUM(amount) AS expenses_total
            FROM expenses
            GROUP BY sale_id
        ),
        cogs_by_sale AS (
            SELECT sale_id, SUM(qty * unit_cost) AS cogs
            FROM fifo_allocations
            GROUP BY sale_id
        )
        SELECT
            s.id,
            s.sale_date,
            m.code AS marketplace_code,
            m.name AS marketplace_name,
            p.id AS product_id,
            p.internal_sku,
            p.name AS product_name,
            s.qty,
            s.unit_price,
            ROUND(s.qty * s.unit_price, 2) AS revenue,
            ROUND(COALESCE(c.cogs, 0), 2) AS cogs,
            ROUND(COALESCE(e.commission, 0), 2) AS commission,
            ROUND(COALESCE(e.logistics, 0), 2) AS logistics,
            ROUND(COALESCE(e.ads, 0), 2) AS ads,
            ROUND(COALESCE(e.expenses_total, 0), 2) AS expenses_total,
            s.notes
        FROM sales s
        JOIN marketplaces m ON m.id = s.marketplace_id
        JOIN products p ON p.id = s.product_id
        LEFT JOIN cogs_by_sale c ON c.sale_id = s.id
        LEFT JOIN expenses_by_sale e ON e.sale_id = s.id
        WHERE (:date_from IS NULL OR s.sale_date >= :date_from)
          AND (:date_to IS NULL OR s.sale_date <= :date_to)
          AND (:marketplace_code IS NULL OR m.code = :marketplace_code)
          AND (:product_id IS NULL OR p.id = :product_id)
        ORDER BY s.sale_date ASC, s.id ASC
        """,
        query_params,
    ).fetchall()

    # Без динамического IN (...) — не упирается в SQLITE_MAX_VARIABLE_NUMBER
    alloc_rows = conn.execute(
        """
        SELECT
            fa.sale_id,
            fa.batch_id,
            b.purchase_date,
            fa.qty,
            fa.unit_cost,
            ROUND(fa.qty * fa.unit_cost, 2) AS line_cost
        FROM fifo_allocations fa
        JOIN sales s ON s.id = fa.sale_id
        JOIN marketplaces m ON m.id = s.marketplace_id
        JOIN stock_batches b ON b.id = fa.batch_id
        WHERE (:date_from IS NULL OR s.sale_date >= :date_from)
          AND (:date_to IS NULL OR s.sale_date <= :date_to)
          AND (:marketplace_code IS NULL OR m.code = :marketplace_code)
          AND (:product_id IS NULL OR s.product_id = :product_id)
        ORDER BY fa.sale_id ASC, b.purchase_date ASC, b.id ASC
        """,
        query_params,
    ).fetchall()

    allocs_by_sale: dict[int, list[dict]] = {int(r["id"]): [] for r in sales_rows}
    for a in alloc_rows:
        sid = int(a["sale_id"])
        if sid in allocs_by_sale:
            allocs_by_sale[sid].append(dict(a))

    detailed_sales: list[dict] = []
    for r in sales_rows:
        revenue = float(r["revenue"])
        cogs = float(r["cogs"])
        expenses_total = float(r["expenses_total"])
        net_profit = _round_half_up(revenue - cogs - expenses_total)
        allocs = allocs_by_sale[int(r["id"])]
        fifo_formula = " + ".join(
            f"{a['qty']} шт × {_fmt_rub_amount(float(a['unit_cost']))} ₽ "
            f"(партия #{a['batch_id']} от {_fmt_short_date(str(a['purchase_date']))})"
            for a in allocs
        )
        detailed_sales.append(
            {
                **dict(r),
                "net_profit": net_profit,
                "margin_pct": _pct(net_profit, revenue),
                "fifo_allocations": allocs,
                "fifo_formula": fifo_formula,
            }
        )

    # 3. Остатки по партиям на дату date_to (point-in-time balance)
    batch_rows = conn.execute(
        """
        WITH alloc_to_date AS (
            SELECT
                fa.batch_id,
                SUM(fa.qty) AS allocated_qty
            FROM fifo_allocations fa
            JOIN sales s ON s.id = fa.sale_id
            WHERE (:date_to IS NULL OR s.sale_date <= :date_to)
            GROUP BY fa.batch_id
        )
        SELECT
            b.id,
            b.product_id,
            p.internal_sku,
            p.name AS product_name,
            b.purchase_date,
            b.initial_qty,
            b.unit_cost,
            ROUND(b.initial_qty * b.unit_cost, 2) AS batch_total_cost,
            COALESCE(a.allocated_qty, 0) AS allocated_qty,
            b.initial_qty - COALESCE(a.allocated_qty, 0) AS remaining_qty,
            ROUND(
                (b.initial_qty - COALESCE(a.allocated_qty, 0)) * b.unit_cost, 2
            ) AS remaining_value,
            b.notes,
            CASE
                WHEN (:date_from IS NULL OR b.purchase_date >= :date_from)
                 AND (:date_to IS NULL OR b.purchase_date <= :date_to)
                THEN 1 ELSE 0
            END AS in_selected_period
        FROM stock_batches b
        JOIN products p ON p.id = b.product_id
        LEFT JOIN alloc_to_date a ON a.batch_id = b.id
        WHERE (:date_to IS NULL OR b.purchase_date <= :date_to)
          AND (:product_id IS NULL OR b.product_id = :product_id)
        ORDER BY b.purchase_date ASC, b.id ASC
        """,
        {
            "date_from": date_from,
            "date_to": date_to,
            "product_id": product_id,
        },
    ).fetchall()
    inventory_batches = [
        {**dict(b), "in_selected_period": bool(b["in_selected_period"])}
        for b in batch_rows
    ]

    purchased_to_date = _round_half_up(sum(float(b["batch_total_cost"]) for b in inventory_batches))
    inventory_qty = sum(int(b["remaining_qty"]) for b in inventory_batches)
    inventory_value = _round_half_up(sum(float(b["remaining_value"]) for b in inventory_batches))
    cogs_to_date_row = conn.execute(
        """
        SELECT ROUND(COALESCE(SUM(fa.qty * fa.unit_cost), 0), 2) AS cogs_to_date
        FROM fifo_allocations fa
        JOIN sales s ON s.id = fa.sale_id
        WHERE (:date_to IS NULL OR s.sale_date <= :date_to)
          AND (:product_id IS NULL OR fa.product_id = :product_id)
        """,
        {"date_to": date_to, "product_id": product_id},
    ).fetchone()
    cogs_to_date = float(cogs_to_date_row["cogs_to_date"])
    balance_check_ok = abs(purchased_to_date - (cogs_to_date + inventory_value)) < 0.01

    # 4. Итоговые KPI за выбранный период
    revenue_total = _round_half_up(sum(float(r["revenue"]) for r in sql_rows))
    cogs_total = _round_half_up(sum(float(r["cogs"]) for r in sql_rows))
    commission_total = _round_half_up(sum(float(r["commission"]) for r in sql_rows))
    logistics_total = _round_half_up(sum(float(r["logistics"]) for r in sql_rows))
    ads_total = _round_half_up(sum(float(r["ads"]) for r in sql_rows))
    expenses_total = _round_half_up(sum(float(r["expenses_total"]) for r in sql_rows))
    net_profit_total = _round_half_up(revenue_total - cogs_total - expenses_total)
    units_sold_total = sum(int(r["units_sold"]) for r in sql_rows)

    # 5. Разрез по товарам
    products_rows = conn.execute(
        """
        SELECT id, internal_sku, name
        FROM products
        WHERE (:product_id IS NULL OR id = :product_id)
        ORDER BY id ASC
        """,
        {"product_id": product_id},
    ).fetchall()

    mappings_rows = conn.execute(
        """
        SELECT mm.product_id, m.code AS marketplace_code, m.name AS marketplace_name,
               mm.external_sku, mm.external_offer_id
        FROM marketplace_sku_mappings mm
        JOIN marketplaces m ON m.id = mm.marketplace_id
        ORDER BY mm.product_id ASC, m.code ASC
        """
    ).fetchall()
    mappings_by_prod: dict[int, list[dict]] = {}
    for m in mappings_rows:
        mappings_by_prod.setdefault(int(m["product_id"]), []).append(dict(m))

    by_product_map: dict[int, dict] = {}
    for p in products_rows:
        pid = int(p["id"])
        by_product_map[pid] = {
            "product_id": pid,
            "internal_sku": p["internal_sku"],
            "product_name": p["name"],
            "sku_mappings": mappings_by_prod.get(pid, []),
            "units_sold": 0,
            "revenue": 0.0,
            "cogs": 0.0,
            "commission": 0.0,
            "logistics": 0.0,
            "ads": 0.0,
            "expenses_total": 0.0,
            "net_profit": 0.0,
            "margin_pct": 0.0,
            "inventory_qty": 0,
            "inventory_value": 0.0,
        }

    for r in sql_rows:
        entry = by_product_map[int(r["product_id"])]
        entry["units_sold"] += int(r["units_sold"])
        entry["revenue"] = _round_half_up(entry["revenue"] + float(r["revenue"]))
        entry["cogs"] = _round_half_up(entry["cogs"] + float(r["cogs"]))
        entry["commission"] = _round_half_up(entry["commission"] + float(r["commission"]))
        entry["logistics"] = _round_half_up(entry["logistics"] + float(r["logistics"]))
        entry["ads"] = _round_half_up(entry["ads"] + float(r["ads"]))
        entry["expenses_total"] = _round_half_up(
            entry["expenses_total"] + float(r["expenses_total"])
        )

    for b in inventory_batches:
        pid = int(b["product_id"])
        if pid in by_product_map:
            by_product_map[pid]["inventory_qty"] += int(b["remaining_qty"])
            by_product_map[pid]["inventory_value"] = _round_half_up(
                by_product_map[pid]["inventory_value"] + float(b["remaining_value"])
            )

    by_product: list[dict] = []
    for entry in by_product_map.values():
        entry["net_profit"] = _round_half_up(
            entry["revenue"] - entry["cogs"] - entry["expenses_total"]
        )
        entry["margin_pct"] = _pct(entry["net_profit"], entry["revenue"])
        by_product.append(entry)
    by_product.sort(key=lambda x: (-x["net_profit"], x["product_id"]))

    # 6. Разрез по маркетплейсам
    mp_rows = conn.execute("SELECT id, code, name FROM marketplaces ORDER BY id ASC").fetchall()
    by_mp_map: dict[str, dict] = {
        str(m["code"]): {
            "marketplace_code": str(m["code"]),
            "marketplace_name": str(m["name"]),
            "orders_count": 0,
            "units_sold": 0,
            "revenue": 0.0,
            "cogs": 0.0,
            "commission": 0.0,
            "logistics": 0.0,
            "ads": 0.0,
            "expenses_total": 0.0,
            "net_profit": 0.0,
            "margin_pct": 0.0,
            "revenue_share_pct": 0.0,
            "expenses_share_pct": 0.0,
            "expense_ratio_pct": 0.0,
        }
        for m in mp_rows
        if mp_filter is None or str(m["code"]) == mp_filter
    }

    for r in sql_rows:
        entry = by_mp_map[str(r["marketplace_code"])]
        entry["orders_count"] += int(r["orders_count"])
        entry["units_sold"] += int(r["units_sold"])
        entry["revenue"] = _round_half_up(entry["revenue"] + float(r["revenue"]))
        entry["cogs"] = _round_half_up(entry["cogs"] + float(r["cogs"]))
        entry["commission"] = _round_half_up(entry["commission"] + float(r["commission"]))
        entry["logistics"] = _round_half_up(entry["logistics"] + float(r["logistics"]))
        entry["ads"] = _round_half_up(entry["ads"] + float(r["ads"]))
        entry["expenses_total"] = _round_half_up(
            entry["expenses_total"] + float(r["expenses_total"])
        )

    by_marketplace: list[dict] = []
    for entry in by_mp_map.values():
        entry["net_profit"] = _round_half_up(
            entry["revenue"] - entry["cogs"] - entry["expenses_total"]
        )
        entry["margin_pct"] = _pct(entry["net_profit"], entry["revenue"])
        entry["revenue_share_pct"] = _pct(entry["revenue"], revenue_total)
        entry["expenses_share_pct"] = _pct(entry["expenses_total"], expenses_total)
        entry["expense_ratio_pct"] = _pct(entry["expenses_total"], entry["revenue"])
        by_marketplace.append(entry)
    by_marketplace.sort(key=lambda x: (-x["revenue"], x["marketplace_code"]))

    # 7. Структура расходов
    expense_breakdown = [
        {
            "category": "commission",
            "label": "Комиссия маркетплейсов",
            "amount": commission_total,
            "share_pct": _pct(commission_total, expenses_total),
            "pct_of_revenue": _pct(commission_total, revenue_total),
        },
        {
            "category": "ads",
            "label": "Реклама и продвижение",
            "amount": ads_total,
            "share_pct": _pct(ads_total, expenses_total),
            "pct_of_revenue": _pct(ads_total, revenue_total),
        },
        {
            "category": "logistics",
            "label": "Логистика и доставка",
            "amount": logistics_total,
            "share_pct": _pct(logistics_total, expenses_total),
            "pct_of_revenue": _pct(logistics_total, revenue_total),
        },
    ]
    expense_breakdown.sort(key=lambda x: -x["amount"])

    # Актуальный остаток по всей истории для каждого товара (не зависит от фильтра дат)
    current_stock_rows = conn.execute(
        """
        WITH alloc_all AS (
            SELECT batch_id, SUM(qty) AS allocated_qty
            FROM fifo_allocations
            GROUP BY batch_id
        )
        SELECT
            b.product_id,
            SUM(b.initial_qty - COALESCE(a.allocated_qty, 0)) AS current_inventory_qty
        FROM stock_batches b
        LEFT JOIN alloc_all a ON a.batch_id = b.id
        GROUP BY b.product_id
        """
    ).fetchall()
    current_stock_by_prod = {
        int(r["product_id"]): int(r["current_inventory_qty"]) for r in current_stock_rows
    }

    all_products = [
        {
            **dict(p),
            "current_inventory_qty": current_stock_by_prod.get(int(p["id"]), 0),
            "sku_mappings": mappings_by_prod.get(int(p["id"]), []),
        }
        for p in conn.execute(
            "SELECT id, internal_sku, name FROM products ORDER BY id ASC"
        ).fetchall()
    ]
    all_marketplaces = [
        dict(m)
        for m in conn.execute("SELECT id, code, name FROM marketplaces ORDER BY id ASC").fetchall()
    ]

    return {
        "filters": {
            "date_from": date_from,
            "date_to": date_to,
            "marketplace": mp_filter or "all",
            "product_id": product_id,
            "min_date": min_date,
            "max_date": max_date,
        },
        "summary": {
            "revenue": revenue_total,
            "cogs": cogs_total,
            "commission": commission_total,
            "logistics": logistics_total,
            "ads": ads_total,
            "expenses_total": expenses_total,
            "net_profit": net_profit_total,
            "margin_pct": _pct(net_profit_total, revenue_total),
            "units_sold": units_sold_total,
            "inventory_qty": inventory_qty,
            "inventory_value": inventory_value,
            "purchased_value_to_date": purchased_to_date,
            "cogs_to_date": cogs_to_date,
            "balance_check_ok": balance_check_ok,
        },
        "by_product": by_product,
        "by_marketplace": by_marketplace,
        "expense_breakdown": expense_breakdown,
        "inventory_batches": inventory_batches,
        "sales": detailed_sales,
        "purchases": [b for b in inventory_batches if b["in_selected_period"]],
        "catalog": {
            "products": all_products,
            "marketplaces": all_marketplaces,
        },
        "sql_report": {
            "path": "sql/management_report.sql",
            "sql": load_management_report_sql(),
            "rows": sql_rows,
        },
    }
