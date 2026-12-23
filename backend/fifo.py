"""Детерминированный движок расчёта себестоимости по методу FIFO."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass


class InsufficientStockError(ValueError):
    """Возникает при попытке списать больше товара, чем поступило на дату продажи."""

    def __init__(
        self,
        *,
        product_id: int,
        product_name: str,
        sale_id: int,
        sale_date: str,
        available_qty: int,
        requested_qty: int,
    ) -> None:
        self.product_id = product_id
        self.product_name = product_name
        self.sale_id = sale_id
        self.sale_date = sale_date
        self.available_qty = available_qty
        self.requested_qty = requested_qty
        super().__init__(
            f"Недостаточно остатка по товару «{product_name}» на дату {sale_date}: "
            f"доступно {available_qty} шт., требуется {requested_qty} шт."
        )


@dataclass
class _LotState:
    batch_id: int
    purchase_date: str
    unit_cost: float
    remaining_qty: int


def recalculate_fifo(conn: sqlite3.Connection, product_id: int | None = None) -> int:
    """Пересчитывает проекцию fifo_allocations хронологически по FIFO.

    Важно: вызывать внутри открытой транзакции. При нехватке остатка выбрасывает
    InsufficientStockError, позволяя вызывающему откатить транзакцию без порчи данных.
    Возвращает количество созданных строк аллокаций.
    """
    if product_id is not None:
        product_rows = conn.execute(
            "SELECT id, name FROM products WHERE id = ?",
            (product_id,),
        ).fetchall()
    else:
        product_rows = conn.execute(
            "SELECT id, name FROM products ORDER BY id ASC"
        ).fetchall()

    total_allocations = 0

    for prod in product_rows:
        pid = int(prod["id"])
        pname = str(prod["name"])

        batches = conn.execute(
            """
            SELECT id, purchase_date, initial_qty, unit_cost
            FROM stock_batches
            WHERE product_id = ?
            ORDER BY purchase_date ASC, id ASC
            """,
            (pid,),
        ).fetchall()

        lots = [
            _LotState(
                batch_id=int(b["id"]),
                purchase_date=str(b["purchase_date"]),
                unit_cost=float(b["unit_cost"]),
                remaining_qty=int(b["initial_qty"]),
            )
            for b in batches
        ]

        sales = conn.execute(
            """
            SELECT id, sale_date, qty
            FROM sales
            WHERE product_id = ?
            ORDER BY sale_date ASC, id ASC
            """,
            (pid,),
        ).fetchall()

        new_allocations: list[tuple[int, int, int, int, float]] = []

        for sale in sales:
            sale_id = int(sale["id"])
            sale_date = str(sale["sale_date"])
            needed = int(sale["qty"])

            eligible_available = sum(
                lot.remaining_qty
                for lot in lots
                if lot.purchase_date <= sale_date and lot.remaining_qty > 0
            )
            if eligible_available < needed:
                raise InsufficientStockError(
                    product_id=pid,
                    product_name=pname,
                    sale_id=sale_id,
                    sale_date=sale_date,
                    available_qty=eligible_available,
                    requested_qty=needed,
                )

            left_to_allocate = needed
            for lot in lots:
                if left_to_allocate == 0:
                    break
                if lot.purchase_date > sale_date or lot.remaining_qty <= 0:
                    continue
                take = min(lot.remaining_qty, left_to_allocate)
                lot.remaining_qty -= take
                left_to_allocate -= take
                new_allocations.append((sale_id, lot.batch_id, pid, take, lot.unit_cost))

        conn.execute("DELETE FROM fifo_allocations WHERE product_id = ?", (pid,))
        conn.executemany(
            """
            INSERT INTO fifo_allocations (sale_id, batch_id, product_id, qty, unit_cost)
            VALUES (?, ?, ?, ?, ?)
            """,
            new_allocations,
        )
        total_allocations += len(new_allocations)

    return total_allocations
