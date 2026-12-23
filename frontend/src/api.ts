import type { DashboardPayload } from "./types";

export interface DashboardQuery {
  dateFrom: string;
  dateTo: string;
  marketplace: string;
}

export async function fetchDashboard(
  query: DashboardQuery,
  signal?: AbortSignal
): Promise<DashboardPayload> {
  const params = new URLSearchParams();
  if (query.dateFrom) params.set("date_from", query.dateFrom);
  if (query.dateTo) params.set("date_to", query.dateTo);
  if (query.marketplace && query.marketplace !== "all") {
    params.set("marketplace", query.marketplace);
  }
  const qs = params.toString();
  const res = await fetch(`/api/dashboard${qs ? `?${qs}` : ""}`, { signal });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Ошибка загрузки отчёта" }));
    throw new Error(err.detail || "Ошибка загрузки отчёта");
  }
  return res.json();
}

export async function createPurchaseApi(payload: {
  product_id?: number;
  new_product_name?: string;
  purchase_date: string;
  qty: number;
  unit_cost: number;
  notes: string;
}): Promise<void> {
  const res = await fetch("/api/purchases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Не удалось добавить поступление" }));
    throw new Error(err.detail || "Не удалось добавить поступление");
  }
}

export async function createSaleApi(payload: {
  marketplace_code: "ozon" | "wb";
  product_id: number;
  sale_date: string;
  qty: number;
  unit_price: number;
  commission: number;
  logistics: number;
  ads: number;
  notes: string;
}): Promise<void> {
  const res = await fetch("/api/sales", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Не удалось добавить продажу" }));
    throw new Error(err.detail || "Не удалось добавить продажу");
  }
}

export async function resetDataApi(): Promise<void> {
  const res = await fetch("/api/reset", { method: "POST" });
  if (!res.ok) {
    throw new Error("Не удалось сбросить тестовые данные");
  }
}
