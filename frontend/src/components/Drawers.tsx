import { useCallback, useEffect, useState, type FormEvent } from "react";
import { X, AlertCircle, Layers, Calculator, ArrowRight } from "lucide-react";
import type { DashboardPayload, DrilldownTarget } from "../types";
import { createPurchaseApi, createSaleApi } from "../api";
import {
  formatFullDate,
  formatPct,
  formatRub,
  formatShortDate,
  formatSignedRub,
} from "../format";

interface DrawerShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function DrawerShell({ title, subtitle, onClose, children }: DrawerShellProps) {
  const [open, setOpen] = useState(false);

  const requestClose = useCallback(() => {
    setOpen(false);
    window.setTimeout(onClose, 240);
  }, [onClose]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [requestClose]);

  return (
    <div
      data-open={open}
      className="drawer-backdrop fixed inset-0 z-50 flex justify-end bg-[#14181D]/30 backdrop-blur-[1px]"
      onClick={requestClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-open={open}
        className="drawer-panel flex h-full w-full max-w-lg flex-col border-l border-[#E3DFD5] bg-[#FFFFFF] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#E3DFD5] px-6 py-5">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#14181D]">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-[#5C636E]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Закрыть панель"
            className="btn-press rounded-md p-1.5 text-[#5C636E] hover:bg-[#F6F5F0] hover:text-[#14181D]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export interface OperationMeta {
  date: string;
  marketplace?: "ozon" | "wb";
}

export function AddPurchaseDrawer({
  data,
  onClose,
  onSuccess,
}: {
  data: DashboardPayload;
  onClose: () => void;
  onSuccess: (message: string, meta: OperationMeta) => void;
}) {
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [productId, setProductId] = useState<number>(data.catalog.products[0]?.id ?? 1);
  const [newProductName, setNewProductName] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("2025-12-08");
  const [qty, setQty] = useState("2");
  const [unitCost, setUnitCost] = useState("900");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const qtyNum = Number(qty) || 0;
  const costNum = Number(unitCost) || 0;
  const totalPreview = qtyNum * costNum;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await createPurchaseApi({
        ...(isNewProduct ? { new_product_name: newProductName } : { product_id: productId }),
        purchase_date: purchaseDate,
        qty: Number(qty),
        unit_cost: Number(unitCost),
        notes,
      });
      onSuccess("Поступление добавлено, FIFO и остатки пересчитаны.", { date: purchaseDate });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DrawerShell
      title="Новое поступление товара"
      subtitle="Создаст новую FIFO-партию. При вводе задним числом автоматически пересчитает себестоимость последующих продаж."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-[#F0C6BE] bg-[#FBECE8] px-3.5 py-2.5 text-sm text-[#992F1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Товар
            </label>
            <button
              type="button"
              onClick={() => setIsNewProduct((v) => !v)}
              className="text-xs font-semibold text-[#0F6B4A] hover:underline"
            >
              {isNewProduct ? "Выбрать существующий" : "+ Создать новый товар"}
            </button>
          </div>
          {isNewProduct ? (
            <input
              type="text"
              required
              placeholder="Например: Товар В"
              value={newProductName}
              onChange={(e) => setNewProductName(e.target.value)}
              className="w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          ) : (
            <select
              value={productId}
              onChange={(e) => setProductId(Number(e.target.value))}
              className="w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            >
              {data.catalog.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.internal_sku})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Дата
            </label>
            <input
              type="date"
              required
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="num w-full rounded-md border border-[#D8D3C7] bg-white px-2.5 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Кол-во, шт.
            </label>
            <input
              type="number"
              min={1}
              step={1}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="num w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Цена, ₽
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              className="num w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
            Комментарий (опционально)
          </label>
          <input
            type="text"
            placeholder="Поставщик / накладная"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
          />
        </div>

        <div className="rounded-md border border-[#E3DFD5] bg-[#F6F5F0] px-4 py-3">
          <div className="flex items-center justify-between text-xs text-[#5C636E]">
            <span>Стоимость партии</span>
            <span className="num text-base font-semibold text-[#14181D]">
              {formatRub(totalPreview)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-press rounded-md border border-[#D8D3C7] px-4 py-2 text-sm font-medium text-[#5C636E] hover:bg-[#F6F5F0]"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-press rounded-md bg-[#14181D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2A313A] disabled:opacity-50"
          >
            {submitting ? "Пересчёт FIFO..." : "Добавить поступление"}
          </button>
        </div>
      </form>
    </DrawerShell>
  );
}

export function AddSaleDrawer({
  data,
  onClose,
  onSuccess,
}: {
  data: DashboardPayload;
  onClose: () => void;
  onSuccess: (message: string, meta: OperationMeta) => void;
}) {
  const [marketplaceCode, setMarketplaceCode] = useState<"ozon" | "wb">("ozon");
  const [productId, setProductId] = useState<number>(data.catalog.products[0]?.id ?? 1);
  const [saleDate, setSaleDate] = useState("2025-12-08");
  const [qty, setQty] = useState("1");
  const [unitPrice, setUnitPrice] = useState("1500");
  const [commission, setCommission] = useState("150");
  const [logistics, setLogistics] = useState("60");
  const [ads, setAds] = useState("50");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Всегда показываем фактический текущий остаток по полной истории, без искажения фильтром дат
  const selectedCatalogProduct = data.catalog.products.find((p) => p.id === productId);
  const revenuePreview = (Number(qty) || 0) * (Number(unitPrice) || 0);
  const expensesPreview = (Number(commission) || 0) + (Number(logistics) || 0) + (Number(ads) || 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await createSaleApi({
        marketplace_code: marketplaceCode,
        product_id: productId,
        sale_date: saleDate,
        qty: Number(qty),
        unit_price: Number(unitPrice),
        commission: Number(commission) || 0,
        logistics: Number(logistics) || 0,
        ads: Number(ads) || 0,
        notes,
      });
      onSuccess("Продажа проведена, себестоимость FIFO и P&L обновлены.", {
        date: saleDate,
        marketplace: marketplaceCode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения продажи");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DrawerShell
      title="Новая продажа на маркетплейсе"
      subtitle="Спишет единицы из самых ранних доступных партий по FIFO и обновит управленческий отчёт."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-[#F0C6BE] bg-[#FBECE8] px-3.5 py-2.5 text-sm text-[#992F1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Площадка
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["ozon", "wb"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setMarketplaceCode(code)}
                  className={`btn-press rounded-md border px-3 py-2 text-sm font-semibold ${
                    marketplaceCode === code
                      ? code === "ozon"
                        ? "border-[#005BFF] bg-[#005BFF]/10 text-[#005BFF]"
                        : "border-[#921B7E] bg-[#921B7E]/10 text-[#921B7E]"
                      : "border-[#D8D3C7] text-[#5C636E] hover:bg-[#F6F5F0]"
                  }`}
                >
                  {code === "ozon" ? "Ozon" : "Wildberries"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Дата продажи
            </label>
            <input
              type="date"
              required
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className="num w-full rounded-md border border-[#D8D3C7] bg-white px-2.5 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Товар
            </label>
            {selectedCatalogProduct && (
              <span className="num text-xs text-[#2C4D75]">
                Текущий остаток на складе: {selectedCatalogProduct.current_inventory_qty} шт.
              </span>
            )}
          </div>
          <select
            value={productId}
            onChange={(e) => setProductId(Number(e.target.value))}
            className="w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
          >
            {data.catalog.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.internal_sku})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Количество, шт.
            </label>
            <input
              type="number"
              min={1}
              step={1}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="num w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Цена за ед., ₽
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="num w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
            Расходы маркетплейса по продаже, ₽
          </p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs text-[#5C636E]">Комиссия</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                className="num w-full rounded-md border border-[#D8D3C7] bg-white px-2.5 py-1.5 text-sm focus:border-[#14181D] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#5C636E]">Логистика</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={logistics}
                onChange={(e) => setLogistics(e.target.value)}
                className="num w-full rounded-md border border-[#D8D3C7] bg-white px-2.5 py-1.5 text-sm focus:border-[#14181D] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#5C636E]">Реклама</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={ads}
                onChange={(e) => setAds(e.target.value)}
                className="num w-full rounded-md border border-[#D8D3C7] bg-white px-2.5 py-1.5 text-sm focus:border-[#14181D] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
            Комментарий (опционально)
          </label>
          <input
            type="text"
            placeholder="Номер заказа или заметка"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-md border border-[#D8D3C7] bg-white px-3 py-2 text-sm focus:border-[#14181D] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5 rounded-md border border-[#E3DFD5] bg-[#F6F5F0] px-4 py-3 text-xs">
          <div className="flex justify-between text-[#5C636E]">
            <span>Выручка</span>
            <span className="num font-semibold text-[#14181D]">{formatRub(revenuePreview)}</span>
          </div>
          <div className="flex justify-between text-[#5C636E]">
            <span>Расходы МП</span>
            <span className="num font-semibold text-[#B5402B]">−{formatRub(expensesPreview)}</span>
          </div>
          <div className="flex justify-between border-t border-[#E3DFD5] pt-1.5 text-[#5C636E]">
            <span>Себестоимость (FIFO)</span>
            <span className="font-medium text-[#14181D]">Рассчитается автоматически из партий</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-press rounded-md border border-[#D8D3C7] px-4 py-2 text-sm font-medium text-[#5C636E] hover:bg-[#F6F5F0]"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-press rounded-md bg-[#0F6B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5339] disabled:opacity-50"
          >
            {submitting ? "Проведение..." : "Провести продажу"}
          </button>
        </div>
      </form>
    </DrawerShell>
  );
}

export function DrilldownDrawer({
  target,
  data,
  onClose,
}: {
  target: DrilldownTarget;
  data: DashboardPayload;
  onClose: () => void;
}) {
  if (target.kind === "sale") {
    const sale = data.sales.find((s) => s.id === target.saleId);
    if (!sale) return null;

    return (
      <DrawerShell
        title={`Детализация продажи #${sale.id}`}
        subtitle={`${formatFullDate(sale.sale_date)} · ${sale.marketplace_name} · ${sale.product_name}`}
        onClose={onClose}
      >
        <div className="space-y-5">
          <div className="rounded-md border border-[#E3DFD5] bg-[#F6F5F0] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              <Calculator className="h-3.5 w-3.5" />
              Формула финансового результата
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5C636E]">
                  Выручка ({sale.qty} шт × {formatRub(sale.unit_price)})
                </span>
                <span className="num font-semibold text-[#14181D]">{formatRub(sale.revenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C636E]">Себестоимость (FIFO)</span>
                <span className="num font-semibold text-[#14181D]">−{formatRub(sale.cogs)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C636E]">Расходы маркетплейса</span>
                <span className="num font-semibold text-[#B5402B]">
                  −{formatRub(sale.expenses_total)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#D8D3C7] pt-2 text-base font-bold">
                <span>Чистая прибыль</span>
                <span className={`num ${sale.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"}`}>
                  {formatRub(sale.net_profit)} ({formatPct(sale.margin_pct)})
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              <Layers className="h-3.5 w-3.5" />
              Из каких партий списано по FIFO
            </h3>
            <div className="space-y-2">
              {sale.fifo_allocations.map((a) => (
                <div
                  key={`${a.sale_id}-${a.batch_id}`}
                  className="flex items-center justify-between rounded-md border border-[#E3DFD5] px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-semibold text-[#14181D]">
                      Партия #{a.batch_id} от {formatFullDate(a.purchase_date)}
                    </div>
                    <div className="num text-xs text-[#5C636E]">
                      {a.qty} шт × {formatRub(a.unit_cost)}
                    </div>
                  </div>
                  <div className="num font-semibold text-[#14181D]">{formatRub(a.line_cost)}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Структура расходов площадки
            </h3>
            <div className="divide-y divide-[#EFECE4] rounded-md border border-[#E3DFD5] text-sm">
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-[#5C636E]">Комиссия</span>
                <span className="num">{formatRub(sale.commission)}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-[#5C636E]">Логистика</span>
                <span className="num">{formatRub(sale.logistics)}</span>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <span className="text-[#5C636E]">Реклама</span>
                <span className="num">{formatRub(sale.ads)}</span>
              </div>
            </div>
          </div>
        </div>
      </DrawerShell>
    );
  }

  if (target.kind === "product") {
    const product = data.by_product.find((p) => p.product_id === target.productId);
    if (!product) return null;
    const prodSales = data.sales.filter((s) => s.product_id === product.product_id);
    const prodBatches = data.inventory_batches.filter((b) => b.product_id === product.product_id);

    return (
      <DrawerShell
        title={`${product.product_name} (${product.internal_sku})`}
        subtitle="Сквозная детализация товара: маппинг SKU, продажи по FIFO и партии остатков"
        onClose={onClose}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-md border border-[#E3DFD5] bg-[#F6F5F0] p-3">
              <div className="text-xs text-[#5C636E]">Прибыль / Маржа</div>
              <div
                className={`num mt-1 text-lg font-bold ${
                  product.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
                }`}
              >
                {formatRub(product.net_profit)}
              </div>
              <div className="num text-xs text-[#5C636E]">{formatPct(product.margin_pct)}</div>
            </div>
            <div className="rounded-md border border-[#E3DFD5] bg-[#F6F5F0] p-3">
              <div className="text-xs text-[#5C636E]">В остатках на складе</div>
              <div className="num mt-1 text-lg font-bold text-[#2C4D75]">
                {formatRub(product.inventory_value)}
              </div>
              <div className="num text-xs text-[#5C636E]">{product.inventory_qty} шт.</div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Внешние идентификаторы на маркетплейсах
            </h3>
            <div className="flex flex-wrap gap-2">
              {product.sku_mappings.map((m) => (
                <div
                  key={`${m.marketplace_code}-${m.external_sku}`}
                  className="rounded border border-[#E3DFD5] bg-white px-2.5 py-1.5 text-xs"
                >
                  <span
                    className={`font-bold ${
                      m.marketplace_code === "ozon" ? "text-[#005BFF]" : "text-[#921B7E]"
                    }`}
                  >
                    {m.marketplace_name}:
                  </span>{" "}
                  <span className="num text-[#14181D]">{m.external_sku}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Продажи за период ({prodSales.length})
            </h3>
            {prodSales.length === 0 ? (
              <p className="text-sm text-[#5C636E]">Продаж за выбранный период нет.</p>
            ) : (
              <div className="space-y-2">
                {prodSales.map((s) => (
                  <div key={s.id} className="rounded-md border border-[#E3DFD5] p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#14181D]">
                      <span>
                        {formatShortDate(s.sale_date)} · {s.marketplace_name} · {s.qty} шт.
                      </span>
                      <span
                        className={`num ${s.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"}`}
                      >
                        {formatSignedRub(s.net_profit)}
                      </span>
                    </div>
                    <div className="mt-1 text-[#5C636E]">FIFO: {s.fifo_formula}</div>
                    <div className="num mt-1 text-[#5C636E]">
                      Выручка {formatRub(s.revenue)} − COGS {formatRub(s.cogs)} − Расходы{" "}
                      {formatRub(s.expenses_total)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Партии поступлений (FIFO)
            </h3>
            <div className="space-y-2">
              {prodBatches.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-md border border-[#E3DFD5] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#14181D]">
                      Партия #{b.id} · {formatShortDate(b.purchase_date)}
                    </span>
                    <div className="num text-[#5C636E]">
                      Куплено {b.initial_qty} шт × {formatRub(b.unit_cost)} · списано{" "}
                      {b.allocated_qty} шт
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num font-semibold text-[#2C4D75]">{b.remaining_qty} шт</div>
                    <div className="num text-[#5C636E]">{formatRub(b.remaining_value)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DrawerShell>
    );
  }

  if (target.kind === "marketplace") {
    const mp = data.by_marketplace.find((m) => m.marketplace_code === target.marketplaceCode);
    if (!mp) return null;
    const mpSales = data.sales.filter((s) => s.marketplace_code === mp.marketplace_code);
    return (
      <DrawerShell
        title={`Площадка: ${mp.marketplace_name}`}
        subtitle="Детализация выручки, расходов и операций по маркетплейсу"
        onClose={onClose}
      >
        <div className="space-y-5">
          <div className="rounded-md border border-[#E3DFD5] bg-[#F6F5F0] p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5C636E]">Выручка</span>
              <span className="num font-semibold">{formatRub(mp.revenue)}</span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-[#5C636E]">Себестоимость (FIFO)</span>
              <span className="num">−{formatRub(mp.cogs)}</span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-[#5C636E]">
                Расходы МП ({formatPct(mp.expense_ratio_pct)} от выручки)
              </span>
              <span className="num text-[#B5402B]">−{formatRub(mp.expenses_total)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-[#D8D3C7] pt-2 font-bold">
              <span>Чистая прибыль</span>
              <span className={`num ${mp.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"}`}>
                {formatRub(mp.net_profit)} ({formatPct(mp.margin_pct)})
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Операции площадки ({mpSales.length})
            </h3>
            {mpSales.map((s) => (
              <div key={s.id} className="rounded-md border border-[#E3DFD5] p-3 text-xs">
                <div className="flex justify-between font-semibold text-[#14181D]">
                  <span>
                    {formatShortDate(s.sale_date)} · {s.product_name} ({s.qty} шт)
                  </span>
                  <span className={`num ${s.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"}`}>
                    {formatSignedRub(s.net_profit)}
                  </span>
                </div>
                <div className="num mt-1 text-[#5C636E]">
                  Комиссия {formatRub(s.commission)} · Логистика {formatRub(s.logistics)} · Реклама{" "}
                  {formatRub(s.ads)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </DrawerShell>
    );
  }

  // target.kind === "metric"
  const s = data.summary;
  const titles: Record<typeof target.metric, { title: string; formula: string }> = {
    net_profit: {
      title: "Как сформирована чистая прибыль",
      formula: `Выручка (${formatRub(s.revenue)}) − FIFO COGS (${formatRub(s.cogs)}) − Расходы МП (${formatRub(s.expenses_total)}) = ${formatRub(s.net_profit)}`,
    },
    revenue: {
      title: "Детализация выручки",
      formula: `Сумма (кол-во × цена продажи) по ${data.sales.length} продажам за период = ${formatRub(s.revenue)}`,
    },
    cogs: {
      title: "Детализация себестоимости (FIFO)",
      formula: `Списание из самых ранних доступных партий закупки = ${formatRub(s.cogs)}`,
    },
    expenses: {
      title: "Детализация расходов маркетплейсов",
      formula: `Комиссия (${formatRub(s.commission)}) + Логистика (${formatRub(s.logistics)}) + Реклама (${formatRub(s.ads)}) = ${formatRub(s.expenses_total)}`,
    },
    inventory: {
      title: "Из чего состоит стоимость остатков",
      formula: `Остаток по партиям на конец периода: ${s.inventory_qty} шт. на сумму ${formatRub(s.inventory_value)}`,
    },
  };

  const meta = titles[target.metric];

  return (
    <DrawerShell
      title={meta.title}
      subtitle="Прозрачная трассировка показателя до исходных операций"
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="rounded-md border border-[#E3DFD5] bg-[#F6F5F0] p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
            Формула расчёта
          </div>
          <p className="num mt-2 text-sm font-medium text-[#14181D]">{meta.formula}</p>
        </div>

        {target.metric === "inventory" ? (
          <div className="space-y-2.5">
            <div className="rounded-md border border-[#DCE6F2] bg-[#EAF0F8] px-3.5 py-2.5 text-xs text-[#2C4D75]">
              Общая складская сверка (по всем площадкам с начала истории по дату среза):{" "}
              <span className="num font-semibold">
                Закуплено {formatRub(s.purchased_value_to_date)} = Списано COGS{" "}
                {formatRub(s.cogs_to_date)} + Остатки {formatRub(s.inventory_value)}
              </span>
            </div>
            {data.inventory_batches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-md border border-[#E3DFD5] p-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#14181D]">
                    Партия #{b.id} · {b.product_name} ({formatShortDate(b.purchase_date)})
                  </div>
                  <div className="num mt-0.5 text-[#5C636E]">
                    Поступило {b.initial_qty} шт <ArrowRight className="inline h-3 w-3" /> списано{" "}
                    {b.allocated_qty} шт <ArrowRight className="inline h-3 w-3" /> остаток{" "}
                    {b.remaining_qty} шт × {formatRub(b.unit_cost)}
                  </div>
                </div>
                <div className="num text-sm font-bold text-[#2C4D75]">
                  {formatRub(b.remaining_value)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
              Операции, вошедшие в показатель ({data.sales.length})
            </h3>
            {data.sales.map((sale) => (
              <div key={sale.id} className="rounded-md border border-[#E3DFD5] p-3 text-xs">
                <div className="flex items-center justify-between font-semibold text-[#14181D]">
                  <span>
                    {formatShortDate(sale.sale_date)} · {sale.marketplace_name} · {sale.product_name}{" "}
                    ({sale.qty} шт)
                  </span>
                  <span
                    className={`num ${
                      target.metric === "net_profit" && sale.net_profit < 0
                        ? "text-[#B5402B]"
                        : "text-[#14181D]"
                    }`}
                  >
                    {target.metric === "revenue" && formatRub(sale.revenue)}
                    {target.metric === "cogs" && formatRub(sale.cogs)}
                    {target.metric === "expenses" && formatRub(sale.expenses_total)}
                    {target.metric === "net_profit" && formatRub(sale.net_profit)}
                  </span>
                </div>
                {target.metric === "cogs" || target.metric === "net_profit" ? (
                  <div className="mt-1 text-[#5C636E]">FIFO: {sale.fifo_formula}</div>
                ) : null}
                {target.metric === "expenses" ? (
                  <div className="num mt-1 text-[#5C636E]">
                    Комиссия {formatRub(sale.commission)} · Логистика {formatRub(sale.logistics)} ·
                    Реклама {formatRub(sale.ads)}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </DrawerShell>
  );
}
