"""Интеграционные тесты FastAPI-эндпоинтов с изолированной SQLite-базой."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import app
from backend.db import init_db


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_path = tmp_path / "api_expim.db"
    monkeypatch.setenv("EXPIM_DB_PATH", str(db_path))
    init_db(db_path, seed_if_empty=True)
    with TestClient(app) as test_client:
        yield test_client


def test_dashboard_and_dynamic_recalculation_flow(client: TestClient):
    """Сквозной сценарий: чтение дашборда → добавление поступления и продажи → пересчёт → сброс."""
    r0 = client.get("/api/dashboard")
    assert r0.status_code == 200
    body0 = r0.json()
    assert body0["summary"]["net_profit"] == 1610.0
    assert body0["summary"]["inventory_value"] == 2800.0
    assert len(body0["sql_report"]["rows"]) == 3

    # Добавляем поступление: 08.12 Товар А, 2 шт по 1 100 ₽
    r_buy = client.post(
        "/api/purchases",
        json={
            "product_id": 1,
            "purchase_date": "2025-12-08",
            "qty": 2,
            "unit_cost": 1100.0,
            "notes": "Тестовая дозакупка",
        },
    )
    assert r_buy.status_code == 201

    # Добавляем продажу: 09.12 WB Товар А, 2 шт по 1 600 ₽ (должна списать 1×1000 + 1×1100 = 2100 ₽)
    r_sell = client.post(
        "/api/sales",
        json={
            "marketplace_code": "wb",
            "product_id": 1,
            "sale_date": "2025-12-09",
            "qty": 2,
            "unit_price": 1600.0,
            "commission": 320.0,
            "logistics": 100.0,
            "ads": 80.0,
        },
    )
    assert r_sell.status_code == 201
    sale = r_sell.json()["sale"]
    assert sale["revenue"] == 3200.0
    assert sale["cogs"] == 2100.0
    assert [(a["qty"], a["unit_cost"]) for a in sale["fifo_allocations"]] == [
        (1, 1000.0),
        (1, 1100.0),
    ]

    r1 = client.get("/api/dashboard")
    s1 = r1.json()["summary"]
    assert s1["revenue"] == 10100.0
    assert s1["cogs"] == 6100.0
    assert s1["expenses_total"] == 1790.0
    assert s1["net_profit"] == 2210.0
    assert s1["inventory_value"] == 2900.0  # 1×1100 (А) + 3×600 (Б)
    assert s1["balance_check_ok"] is True

    # Сброс возвращает исходные контрольные цифры EXPIM
    r_reset = client.post("/api/reset")
    assert r_reset.status_code == 200
    r2 = client.get("/api/dashboard")
    assert r2.json()["summary"]["net_profit"] == 1610.0
    assert r2.json()["summary"]["inventory_value"] == 2800.0


def test_api_validation_errors(client: TestClient):
    """Некорректные даты и продажа сверх остатка возвращают понятный HTTP 422."""
    bad_range = client.get("/api/dashboard?date_from=2025-12-10&date_to=2025-12-01")
    assert bad_range.status_code == 422

    oversell = client.post(
        "/api/sales",
        json={
            "marketplace_code": "ozon",
            "product_id": 1,
            "sale_date": "2025-12-08",
            "qty": 99,
            "unit_price": 1500.0,
        },
    )
    assert oversell.status_code == 422
    assert "Недостаточно остатка" in oversell.json()["detail"]

    # P1-1: ненормализованные ISO-даты (YYYYMMDD / YYYY-Www-D) отклоняются строго
    for bad_date in ("20251201", "2025-W49-5"):
        r_get = client.get(f"/api/dashboard?date_from={bad_date}")
        assert r_get.status_code == 422
        r_post = client.post(
            "/api/sales",
            json={
                "marketplace_code": "wb",
                "product_id": 2,
                "sale_date": bad_date,
                "qty": 1,
                "unit_price": 1200.0,
            },
        )
        assert r_post.status_code == 422

