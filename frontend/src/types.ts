export interface SkuMapping {
  product_id: number;
  marketplace_code: "ozon" | "wb";
  marketplace_name: string;
  external_sku: string;
  external_offer_id: string;
}

export interface ProductCatalogItem {
  id: number;
  internal_sku: string;
  name: string;
  current_inventory_qty: number;
  sku_mappings: SkuMapping[];
}

export interface MarketplaceItem {
  id: number;
  code: "ozon" | "wb";
  name: string;
}

export interface FifoAllocation {
  sale_id: number;
  batch_id: number;
  purchase_date: string;
  qty: number;
  unit_cost: number;
  line_cost: number;
}

export interface SaleRow {
  id: number;
  sale_date: string;
  marketplace_code: "ozon" | "wb";
  marketplace_name: string;
  product_id: number;
  internal_sku: string;
  product_name: string;
  qty: number;
  unit_price: number;
  revenue: number;
  cogs: number;
  commission: number;
  logistics: number;
  ads: number;
  expenses_total: number;
  net_profit: number;
  margin_pct: number;
  notes: string;
  fifo_allocations: FifoAllocation[];
  fifo_formula: string;
}

export interface InventoryBatch {
  id: number;
  product_id: number;
  internal_sku: string;
  product_name: string;
  purchase_date: string;
  initial_qty: number;
  unit_cost: number;
  batch_total_cost: number;
  allocated_qty: number;
  remaining_qty: number;
  remaining_value: number;
  notes: string;
  in_selected_period: boolean;
}

export interface ProductPerformance {
  product_id: number;
  internal_sku: string;
  product_name: string;
  sku_mappings: SkuMapping[];
  units_sold: number;
  revenue: number;
  cogs: number;
  commission: number;
  logistics: number;
  ads: number;
  expenses_total: number;
  net_profit: number;
  margin_pct: number;
  inventory_qty: number;
  inventory_value: number;
}

export interface MarketplacePerformance {
  marketplace_code: "ozon" | "wb";
  marketplace_name: string;
  orders_count: number;
  units_sold: number;
  revenue: number;
  cogs: number;
  commission: number;
  logistics: number;
  ads: number;
  expenses_total: number;
  net_profit: number;
  margin_pct: number;
  revenue_share_pct: number;
  expenses_share_pct: number;
  expense_ratio_pct: number;
}

export interface ExpenseCategoryRow {
  category: "commission" | "logistics" | "ads";
  label: string;
  amount: number;
  share_pct: number;
  pct_of_revenue: number;
}

export interface SqlReportRow {
  marketplace_code: string;
  marketplace_name: string;
  product_id: number;
  internal_sku: string;
  product_name: string;
  orders_count: number;
  units_sold: number;
  revenue: number;
  cogs: number;
  commission: number;
  logistics: number;
  ads: number;
  expenses_total: number;
  net_profit: number;
  margin_pct: number;
}

export interface DashboardPayload {
  filters: {
    date_from: string | null;
    date_to: string | null;
    marketplace: string;
    product_id: number | null;
    min_date: string | null;
    max_date: string | null;
  };
  summary: {
    revenue: number;
    cogs: number;
    commission: number;
    logistics: number;
    ads: number;
    expenses_total: number;
    net_profit: number;
    margin_pct: number;
    units_sold: number;
    inventory_qty: number;
    inventory_value: number;
    purchased_value_to_date: number;
    cogs_to_date: number;
    balance_check_ok: boolean;
  };
  by_product: ProductPerformance[];
  by_marketplace: MarketplacePerformance[];
  expense_breakdown: ExpenseCategoryRow[];
  inventory_batches: InventoryBatch[];
  sales: SaleRow[];
  purchases: InventoryBatch[];
  catalog: {
    products: ProductCatalogItem[];
    marketplaces: MarketplaceItem[];
  };
  sql_report: {
    path: string;
    sql: string;
    rows: SqlReportRow[];
  };
}

export type DrilldownTarget =
  | { kind: "metric"; metric: "net_profit" | "revenue" | "cogs" | "expenses" | "inventory" }
  | { kind: "sale"; saleId: number }
  | { kind: "product"; productId: number }
  | { kind: "marketplace"; marketplaceCode: "ozon" | "wb" };
