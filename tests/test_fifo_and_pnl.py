"""Автотесты ядра FIFO, финансовой отчётности, периодов и анти-fan-out инвариантов."""

from __future__ import annotations

from pathlib import Path

import pytest

from backend.db import create_purchase, create_sale, get_connection, init_db
from backend.fifo import InsufficientStockError
from backend.reporting import build_dashboard_payload, run_management_report_sql


@pytest.fixture()
def seeded_conn(tmp_path: Path):
    db_path = tmp_path / "test_expim.db"
    init_db(db_path, seed_if_empty=True)
    conn = get_connection(db_path)
    try:
        yield conn
    finally:
        conn.close()


def test_golden_expim_dataset_numbers(seeded_conn):
    """Проверяет точные контрольные цифры из тестового задания EXPIM."""
    data = build_dashboard_payload(seeded_conn)
    s = data["summary"]

    assert s["revenue"] == 6900.0
    assert s["cogs"] == 4000.0
    assert s["commission"] == 690.0
    assert s["logistics"] == 270.0
    assert s["ads"] == 330.0
    assert s["expenses_total"] == 1290.0
    assert s["net_profit"] == 1610.0
    assert s["margin_pct"] == 23.33
    assert s["units_sold"] == 5
    assert s["inventory_qty"] == 4
    assert s["inventory_value"] == 2800.0
    assert s["purchased_value_to_date"] == 6800.0
    assert s["balance_check_ok"] is True

    # Детальная проверка FIFO-аллокаций каждой продажи
    sales_by_date = {row["sale_date"]: row for row in data["sales"]}

    sale_05 = sales_by_date["2025-12-05"]
    assert sale_05["cogs"] == 1800.0
    assert sale_05["net_profit"] == 650.0
    assert [(a["qty"], a["unit_cost"]) for a in sale_05["fifo_allocations"]] == [
        (1, 800.0),
        (1, 1000.0),
    ]

    sale_06 = sales_by_date["2025-12-06"]
    assert sale_06["cogs"] == 1000.0
    assert sale_06["net_profit"] == 200.0
    assert [(a["qty"], a["unit_cost"]) for a in sale_06["fifo_allocations"]] == [
        (1, 1000.0),
    ]

    sale_07 = sales_by_date["2025-12-07"]
    assert sale_07["cogs"] == 1200.0
    assert sale_07["net_profit"] == 760.0
    assert [(a["qty"], a["unit_cost"]) for a in sale_07["fifo_allocations"]] == [
        (2, 600.0),
    ]


def test_period_filter_preserves_fifo_history_and_point_in_time_inventory(seeded_conn):
    """Фильтр date_from не сдвигает FIFO-партии; остатки считаются на date_to."""
    # Срез 06.12..07.12: продажа 06.12 должна списать партию по 1000 ₽, а не по 800 ₽
    late = build_dashboard_payload(seeded_conn, date_from="2025-12-06", date_to="2025-12-07")
    assert late["summary"]["revenue"] == 3900.0
    assert late["summary"]["cogs"] == 2200.0
    assert late["summary"]["expenses_total"] == 740.0
    assert late["summary"]["net_profit"] == 960.0
    assert late["summary"]["inventory_value"] == 2800.0
    assert late["summary"]["balance_check_ok"] is True

    # Срез 01.12..05.12: на 05.12 остатки = 2*1000 (А) + 5*600 (Б) = 5000 ₽
    early = build_dashboard_payload(seeded_conn, date_from="2025-12-01", date_to="2025-12-05")
    assert early["summary"]["revenue"] == 3000.0
    assert early["summary"]["cogs"] == 1800.0
    assert early["summary"]["net_profit"] == 650.0
    assert early["summary"]["inventory_qty"] == 7
    assert early["summary"]["inventory_value"] == 5000.0
    assert early["summary"]["balance_check_ok"] is True


def test_backdated_purchase_recalculates_fifo_and_profit(seeded_conn):
    """Добавление закупки задним числом (02.12) автоматически пересчитывает FIFO и прибыль."""
    create_purchase(
        seeded_conn,
        product_id=1,
        new_product_name=None,
        purchase_date="2025-12-02",
        qty=1,
        unit_cost=700.0,
        notes="Закупка задним числом",
    )

    data = build_dashboard_payload(seeded_conn)
    sales_by_date = {row["sale_date"]: row for row in data["sales"]}

    # Продажа 05.12 (2 шт) теперь берёт 1×800 (01.12) + 1×700 (02.12) = 1500 ₽
    assert sales_by_date["2025-12-05"]["cogs"] == 1500.0
    assert sales_by_date["2025-12-05"]["net_profit"] == 950.0
    # Продажа 06.12 (1 шт) берёт 1×1000 (03.12)
    assert sales_by_date["2025-12-06"]["cogs"] == 1000.0
    # Итоговая себестоимость снизилась на 300 ₽, прибыль выросла на 300 ₽
    assert data["summary"]["cogs"] == 3700.0
    assert data["summary"]["net_profit"] == 1910.0
    # Остаток Товара А: 2×1000 = 2000 ₽; Товара Б: 3×600 = 1800 ₽ -> 3800 ₽
    assert data["summary"]["inventory_value"] == 3800.0
    assert data["summary"]["balance_check_ok"] is True


def test_oversell_and_sale_before_purchase_rollback_cleanly(seeded_conn):
    """Продажа сверх остатка или раньше поступления отклоняется без порчи БД."""
    # У Товара А осталась 1 шт. — попытка продать 2 шт. должна упасть
    with pytest.raises(InsufficientStockError):
        create_sale(
            seeded_conn,
            marketplace_code="ozon",
            product_id=1,
            sale_date="2025-12-08",
            qty=2,
            unit_price=1500.0,
            commission=300.0,
        )

    # Товар Б поступил только 04.12 — продажа 02.12 невозможна
    with pytest.raises(InsufficientStockError):
        create_sale(
            seeded_conn,
            marketplace_code="wb",
            product_id=2,
            sale_date="2025-12-02",
            qty=1,
            unit_price=1200.0,
        )

    # Проверяем, что транзакции откатились и контрольные цифры не изменились
    data = build_dashboard_payload(seeded_conn)
    assert data["summary"]["revenue"] == 6900.0
    assert data["summary"]["cogs"] == 4000.0
    assert data["summary"]["balance_check_ok"] is True


def test_sql_management_report_has_no_fanout_mutation_check(seeded_conn):
    """Проверяет sql/management_report.sql напрямую и доказывает защиту от SQL fan-out."""
    rows = run_management_report_sql(seeded_conn)
    assert len(rows) == 3
    assert round(sum(r["revenue"] for r in rows), 2) == 6900.0
    assert round(sum(r["cogs"] for r in rows), 2) == 4000.0
    assert round(sum(r["expenses_total"] for r in rows), 2) == 1290.0
    assert round(sum(r["net_profit"] for r in rows), 2) == 1610.0

    # Мутационная «мина»: наивный JOIN без предварительных CTE на тех же данных
    # обязан исказить суммы (у продажи #1: 2 FIFO-партии × 3 статьи расхода = 6 строк).
    naive = seeded_conn.execute(
        """
        SELECT
            SUM(fa.qty * fa.unit_cost) AS broken_cogs,
            SUM(e.amount) AS broken_expenses
        FROM sales s
        JOIN fifo_allocations fa ON fa.sale_id = s.id
        JOIN expenses e ON e.sale_id = s.id
        """
    ).fetchone()
    assert naive["broken_cogs"] > 4000.0
    assert naive["broken_expenses"] > 1290.0


def test_fractional_prices_and_cyrillic_dedup_regression(seeded_conn):
    """Регрессия P1-3/P1-4: копейки в fifo_formula и кириллический дедуп товаров."""
    # 'товар а' в другом регистре и с лишними пробелами обязан сматчиться на существующий id=1
    created = create_purchase(
        seeded_conn,
        product_id=None,
        new_product_name="  товар   а ",
        purchase_date="2025-12-08",
        qty=2,
        unit_cost=99.95,
        notes="Партия с копейками",
    )
    assert created["product_id"] == 1

    # Продаём 2 шт. Товара А: 1×1000 (партия #2) + 1×99.95 (партия #4) = 1099.95
    sale = create_sale(
        seeded_conn,
        marketplace_code="ozon",
        product_id=1,
        sale_date="2025-12-09",
        qty=2,
        unit_price=10.004,
        commission=10.004,
        logistics=10.004,
        ads=10.004,
    )
    # P1-2: ответ create_sale совпадает с округлёнными значениями в БД
    assert sale["unit_price"] == 10.0
    assert sale["revenue"] == 20.0
    assert sale["expenses_total"] == 30.0
    assert sale["cogs"] == 1099.95

    data = build_dashboard_payload(seeded_conn)
    sale_09 = next(row for row in data["sales"] if row["sale_date"] == "2025-12-09")
    assert "99,95 ₽" in sale_09["fifo_formula"]
    assert sale_09["revenue"] == 20.0
    assert sale_09["expenses_total"] == 30.0
    assert data["summary"]["balance_check_ok"] is True

