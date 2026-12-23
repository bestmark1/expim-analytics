"""Pydantic-схемы запросов и ответов API."""

from __future__ import annotations

import datetime as dt
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate_strict_iso_date(value: str) -> str:
    """Принимает строго YYYY-MM-DD (исключает YYYYMMDD / YYYY-Www-D в Python 3.13)."""
    if not ISO_DATE_RE.fullmatch(value):
        raise ValueError("Дата должна быть строго в формате YYYY-MM-DD")
    try:
        parsed = dt.date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("Некорректная календарная дата (формат YYYY-MM-DD)") from exc
    return parsed.isoformat()


class PurchaseCreate(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    product_id: int | None = Field(default=None, ge=1)
    new_product_name: str | None = Field(default=None, min_length=1, max_length=120)
    purchase_date: str
    qty: int = Field(ge=1, le=1_000_000)
    unit_cost: float = Field(ge=0, le=100_000_000)
    notes: str = Field(default="", max_length=300)

    @field_validator("purchase_date")
    @classmethod
    def check_date(cls, v: str) -> str:
        return validate_strict_iso_date(v)

    @field_validator("new_product_name")
    @classmethod
    def normalize_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = " ".join(v.split())
        return cleaned or None

    @model_validator(mode="after")
    def check_product_selector(self) -> PurchaseCreate:
        if self.product_id is None and not self.new_product_name:
            raise ValueError("Укажите product_id или название нового товара (new_product_name)")
        if self.product_id is not None and self.new_product_name:
            raise ValueError("Укажите либо существующий product_id, либо new_product_name")
        return self


class SaleCreate(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    marketplace_code: Literal["ozon", "wb"]
    product_id: int = Field(ge=1)
    sale_date: str
    qty: int = Field(ge=1, le=1_000_000)
    unit_price: float = Field(ge=0, le=100_000_000)
    commission: float = Field(default=0.0, ge=0, le=100_000_000)
    logistics: float = Field(default=0.0, ge=0, le=100_000_000)
    ads: float = Field(default=0.0, ge=0, le=100_000_000)
    notes: str = Field(default="", max_length=300)

    @field_validator("sale_date")
    @classmethod
    def check_date(cls, v: str) -> str:
        return validate_strict_iso_date(v)
