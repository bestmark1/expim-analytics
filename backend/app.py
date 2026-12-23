"""FastAPI-приложение прототипа EXPIM Management Analytics."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.db import (
    create_purchase,
    create_sale,
    get_connection,
    init_db,
    seed_expim_data,
)
from backend.fifo import InsufficientStockError
from backend.reporting import build_dashboard_payload
from backend.schemas import PurchaseCreate, SaleCreate, validate_strict_iso_date

ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = ROOT / "frontend" / "dist"


def _parse_optional_date(raw: str | None, field_name: str) -> str | None:
    if raw is None or raw == "":
        return None
    try:
        return validate_strict_iso_date(raw)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Поле {field_name} должно быть строго в формате YYYY-MM-DD",
        ) from exc


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db(seed_if_empty=True)
    yield


app = FastAPI(
    title="EXPIM Management Analytics API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/schema")
def get_schema() -> dict[str, str]:
    schema_path = ROOT / "docs" / "schema.sql"
    return {
        "path": "docs/schema.sql",
        "sql": schema_path.read_text(encoding="utf-8") if schema_path.exists() else "",
    }


@app.get("/api/dashboard")
def get_dashboard(
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    marketplace: str | None = Query(default=None),
    product_id: int | None = Query(default=None, ge=1),
) -> dict:
    parsed_from = _parse_optional_date(date_from, "date_from")
    parsed_to = _parse_optional_date(date_to, "date_to")
    if parsed_from and parsed_to and parsed_from > parsed_to:
        raise HTTPException(
            status_code=422,
            detail="Дата начала периода (date_from) не может быть позже даты окончания (date_to)",
        )
    if marketplace not in (None, "", "all", "ozon", "wb"):
        raise HTTPException(
            status_code=422,
            detail="Допустимые значения marketplace: all, ozon, wb",
        )

    conn = get_connection()
    try:
        return build_dashboard_payload(
            conn,
            date_from=parsed_from,
            date_to=parsed_to,
            marketplace_code=marketplace,
            product_id=product_id,
        )
    finally:
        conn.close()


@app.post("/api/purchases", status_code=201)
def post_purchase(payload: PurchaseCreate) -> dict:
    conn = get_connection()
    try:
        created = create_purchase(
            conn,
            product_id=payload.product_id,
            new_product_name=payload.new_product_name,
            purchase_date=payload.purchase_date,
            qty=payload.qty,
            unit_cost=payload.unit_cost,
            notes=payload.notes,
        )
        return {"purchase": created}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except InsufficientStockError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        conn.close()


@app.post("/api/sales", status_code=201)
def post_sale(payload: SaleCreate) -> dict:
    conn = get_connection()
    try:
        created = create_sale(
            conn,
            marketplace_code=payload.marketplace_code,
            product_id=payload.product_id,
            sale_date=payload.sale_date,
            qty=payload.qty,
            unit_price=payload.unit_price,
            commission=payload.commission,
            logistics=payload.logistics,
            ads=payload.ads,
            notes=payload.notes,
        )
        return {"sale": created}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except InsufficientStockError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        conn.close()


@app.post("/api/reset")
def post_reset() -> dict:
    conn = get_connection()
    try:
        seed_expim_data(conn)
        return {"status": "reset", "message": "Данные восстановлены к исходному набору EXPIM"}
    finally:
        conn.close()


if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_index() -> FileResponse:
        return FileResponse(str(FRONTEND_DIST / "index.html"))
