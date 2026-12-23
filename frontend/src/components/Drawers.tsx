import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
  children: (requestClose: () => void) => React.ReactNode;
}

/**
 * Управляемый Drawer с безопасным жизненным циклом:
 * - двойной rAF гарантирует плавный вход 300ms (--ease-drawer) в Chrome/Safari/Firefox
 * - единый requestClose с closeTimerRef + cleanup обеспечивает плавный выход 180ms (--ease-out)
 *   для крестика, backdrop, Escape, кнопки «Отмена» и успешного сабмита формы
 */
function DrawerShell({ title, subtitle, onClose, children }: DrawerShellProps) {
  const [open, setOpen] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setOpen(false);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 185);
  }, [onClose]);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setOpen(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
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
      className="drawer-backdrop fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={requestClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-open={open}
        className="drawer-panel flex h-full w-full max-w-lg flex-col border-l border-white/[0.1] bg-[#1B1F27] text-[#F4F6FA] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-white/[0.08] px-6 py-5">
          <div>
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#F4F6FA]">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-[#8B94A6]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Закрыть панель"
            className="btn-press rounded-md p-1.5 text-[#8B94A6] hover:bg-white/[0.07] hover:text-[#F4F6FA] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children(requestClose)}</div>
      </div>
    </div>
  );
}

export interface OperationMeta {
  date: string;
  marketplace?: "ozon" | "wb";
}

const inputCls =
  "w-full rounded-lg border border-white/[0.1] bg-[#0F1217] px-3 py-2 text-sm text-[#F4F6FA] placeholder:text-[#7D8698] focus:border-white/30 focus:outline-none [color-scheme:dark]";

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

  return (
    <DrawerShell
      title="Новое поступление товара"
      subtitle="Создаст новую FIFO-партию. При вводе задним числом автоматически пересчитает себестоимость последующих продаж."
      onClose={onClose}
    >
      {(requestClose) => {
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
            onSuccess("Поступление добавлено, FIFO и остатки пересчитаны.", {
              date: purchaseDate,
            });
            requestClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Ошибка сохранения");
          } finally {
            setSubmitting(false);
          }
        }

        return (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3.5 py-2.5 text-sm text-[#FDA4AF]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Товар
                </label>
                <button
                  type="button"
                  onClick={() => setIsNewProduct((v) => !v)}
                  className="text-xs font-semibold text-[#4ADE80] hover:underline"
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
                  className={inputCls}
                />
              ) : (
                <select
                  value={productId}
                  onChange={(e) => setProductId(Number(e.target.value))}
                  className={inputCls}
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
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Дата
                </label>
                <input
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className={`${inputCls} tnum px-2.5`}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Кол-во, шт.
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className={`${inputCls} tnum`}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Цена, ₽
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className={`${inputCls} tnum`}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Комментарий (опционально)
              </label>
              <input
                type="text"
                placeholder="Поставщик / накладная"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#232833] px-4 py-3">
              <div className="flex items-center justify-between text-xs text-[#B8C0CE]">
                <span>Стоимость партии</span>
                <span className="tnum text-base font-semibold text-[#F4F6FA]">
                  {formatRub(totalPreview)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={requestClose}
                className="btn-press rounded-lg border border-white/[0.12] px-4 py-2 text-sm font-medium text-[#B8C0CE] hover:bg-white/[0.06] hover:text-[#F4F6FA]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-press rounded-lg bg-[#F4F6FA] px-4 py-2 text-sm font-semibold text-[#13161C] hover:bg-white disabled:opacity-50"
              >
                {submitting ? "Пересчёт FIFO..." : "Добавить поступление"}
              </button>
            </div>
          </form>
        );
      }}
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

  const selectedCatalogProduct = data.catalog.products.find((p) => p.id === productId);
  const revenuePreview = (Number(qty) || 0) * (Number(unitPrice) || 0);
  const expensesPreview = (Number(commission) || 0) + (Number(logistics) || 0) + (Number(ads) || 0);

  return (
    <DrawerShell
      title="Новая продажа на маркетплейсе"
      subtitle="Спишет единицы из самых ранних доступных партий по FIFO и обновит управленческий отчёт."
      onClose={onClose}
    >
      {(requestClose) => {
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
            requestClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Ошибка сохранения продажи");
          } finally {
            setSubmitting(false);
          }
        }

        return (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3.5 py-2.5 text-sm text-[#FDA4AF]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Площадка
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["ozon", "wb"] as const).map((code) => {
                    const active = marketplaceCode === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setMarketplaceCode(code)}
                        className={`btn-press inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                          active
                            ? "border-white/25 bg-[#232833] text-[#F4F6FA]"
                            : "border-white/[0.08] bg-[#0F1217] text-[#8B94A6] hover:text-[#F4F6FA]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            code === "ozon" ? "bg-[#2F7CF6]" : "bg-[#E11D84]"
                          }`}
                        />
                        {code === "ozon" ? "Ozon" : "Wildberries"}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Дата продажи
                </label>
                <input
                  type="date"
                  required
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className={`${inputCls} tnum px-2.5`}
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Товар
                </label>
                {selectedCatalogProduct && (
                  <span className="tnum text-xs text-[#38BDF8]">
                    Текущий остаток на складе: {selectedCatalogProduct.current_inventory_qty} шт.
                  </span>
                )}
              </div>
              <select
                value={productId}
                onChange={(e) => setProductId(Number(e.target.value))}
                className={inputCls}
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
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Количество, шт.
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className={`${inputCls} tnum`}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                  Цена за ед., ₽
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className={`${inputCls} tnum`}
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Расходы маркетплейса по продаже, ₽
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[#8B94A6]">Комиссия</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={commission}
                    onChange={(e) => setCommission(e.target.value)}
                    className={`${inputCls} tnum py-1.5`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8B94A6]">Логистика</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={logistics}
                    onChange={(e) => setLogistics(e.target.value)}
                    className={`${inputCls} tnum py-1.5`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8B94A6]">Реклама</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={ads}
                    onChange={(e) => setAds(e.target.value)}
                    className={`${inputCls} tnum py-1.5`}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Комментарий (опционально)
              </label>
              <input
                type="text"
                placeholder="Номер заказа или заметка"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#232833] px-4 py-3 text-xs">
              <div className="flex justify-between text-[#B8C0CE]">
                <span>Выручка</span>
                <span className="tnum font-semibold text-[#F4F6FA]">
                  {formatRub(revenuePreview)}
                </span>
              </div>
              <div className="flex justify-between text-[#B8C0CE]">
                <span>Расходы МП</span>
                <span className="tnum font-semibold text-[#FDA4AF]">
                  −{formatRub(expensesPreview)}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/[0.08] pt-1.5 text-[#8B94A6]">
                <span>Себестоимость (FIFO)</span>
                <span className="font-medium text-[#D1D5DB]">
                  Рассчитается из партий автоматически
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={requestClose}
                className="btn-press rounded-lg border border-white/[0.12] px-4 py-2 text-sm font-medium text-[#B8C0CE] hover:bg-white/[0.06] hover:text-[#F4F6FA]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-press rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#051B0E] hover:bg-[#4ADE80] disabled:opacity-50"
              >
                {submitting ? "Проведение..." : "Провести продажу"}
              </button>
            </div>
          </form>
        );
      }}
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
        {() => (
          <div className="space-y-5">
            <div className="rounded-lg border border-white/[0.08] bg-[#232833] p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                <Calculator className="h-3.5 w-3.5" />
                Формула финансового результата
              </div>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#B8C0CE]">
                    Выручка ({sale.qty} шт × {formatRub(sale.unit_price)})
                  </span>
                  <span className="tnum font-semibold text-[#F4F6FA]">
                    {formatRub(sale.revenue)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#B8C0CE]">Себестоимость (FIFO)</span>
                  <span className="tnum font-semibold text-[#D1D5DB]">−{formatRub(sale.cogs)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#B8C0CE]">Расходы маркетплейса</span>
                  <span className="tnum font-semibold text-[#FDA4AF]">
                    −{formatRub(sale.expenses_total)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/[0.08] pt-2.5 text-base font-bold">
                  <span>Чистая прибыль</span>
                  <span
                    className={`tnum ${sale.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"}`}
                  >
                    {formatRub(sale.net_profit)} ({formatPct(sale.margin_pct)})
                  </span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                <Layers className="h-3.5 w-3.5" />
                Списание по партиям FIFO
              </h3>
              <div className="space-y-2.5">
                {sale.fifo_allocations.map((a) => {
                  const share = sale.cogs > 0 ? a.line_cost / sale.cogs : 1;
                  return (
                    <div
                      key={`${a.sale_id}-${a.batch_id}`}
                      className="rounded-lg border border-white/[0.08] bg-[#232833] px-4 py-3 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#F4F6FA]">
                            Партия{" "}
                            <span className="code-mono text-xs text-[#8B94A6]">#{a.batch_id}</span>{" "}
                            от {formatFullDate(a.purchase_date)}
                          </div>
                          <div className="code-mono mt-0.5 text-xs text-[#8B94A6]">
                            {a.qty} шт × {formatRub(a.unit_cost)}
                          </div>
                        </div>
                        <div className="tnum font-semibold text-[#F4F6FA]">
                          {formatRub(a.line_cost)}
                        </div>
                      </div>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2A303E]">
                        <div
                          className="bar-scale h-full w-full rounded-full bg-[#38BDF8]"
                          style={{ transform: `scaleX(${Math.max(0.08, share)})` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Структура расходов площадки
              </h3>
              <div className="divide-y divide-white/[0.07] rounded-lg border border-white/[0.08] bg-[#232833] text-sm">
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-[#B8C0CE]">Комиссия</span>
                  <span className="tnum text-[#F4F6FA]">{formatRub(sale.commission)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-[#B8C0CE]">Логистика</span>
                  <span className="tnum text-[#F4F6FA]">{formatRub(sale.logistics)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-[#B8C0CE]">Реклама</span>
                  <span className="tnum text-[#F4F6FA]">{formatRub(sale.ads)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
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
        title={product.product_name}
        subtitle={`Внутренний код ${product.internal_sku} · маппинг SKU, продажи по FIFO и партии остатков`}
        onClose={onClose}
      >
        {() => (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-white/[0.08] bg-[#232833] p-3.5">
                <div className="text-xs text-[#8B94A6]">Прибыль / Маржа</div>
                <div
                  className={`tnum mt-1 text-xl font-bold ${
                    product.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"
                  }`}
                >
                  {formatRub(product.net_profit)}
                </div>
                <div className="tnum text-xs text-[#8B94A6]">{formatPct(product.margin_pct)}</div>
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#232833] p-3.5">
                <div className="text-xs text-[#8B94A6]">В остатках на складе</div>
                <div className="tnum mt-1 text-xl font-bold text-[#38BDF8]">
                  {formatRub(product.inventory_value)}
                </div>
                <div className="tnum text-xs text-[#8B94A6]">{product.inventory_qty} шт.</div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Внешние идентификаторы на маркетплейсах
              </h3>
              <div className="flex flex-wrap gap-2">
                {product.sku_mappings.map((m) => (
                  <div
                    key={`${m.marketplace_code}-${m.external_sku}`}
                    className="inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#232833] px-3 py-1.5 text-xs"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        m.marketplace_code === "ozon" ? "bg-[#2F7CF6]" : "bg-[#E11D84]"
                      }`}
                    />
                    <span className="text-[#B8C0CE]">{m.marketplace_name}:</span>
                    <span className="code-mono text-[#F4F6FA]">{m.external_sku}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Продажи за период ({prodSales.length})
              </h3>
              {prodSales.length === 0 ? (
                <p className="text-sm text-[#8B94A6]">Продаж за выбранный период нет.</p>
              ) : (
                <div className="space-y-2">
                  {prodSales.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg border border-white/[0.08] bg-[#232833] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-[#F4F6FA]">
                        <span>
                          {formatShortDate(s.sale_date)} · {s.marketplace_name} · {s.qty} шт.
                        </span>
                        <span
                          className={`tnum ${
                            s.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"
                          }`}
                        >
                          {formatSignedRub(s.net_profit)}
                        </span>
                      </div>
                      <div className="code-mono mt-1 text-[11px] text-[#8B94A6]">
                        FIFO: {s.fifo_formula}
                      </div>
                      <div className="tnum mt-1 text-[#B8C0CE]">
                        Выручка {formatRub(s.revenue)} − COGS {formatRub(s.cogs)} − Расходы{" "}
                        {formatRub(s.expenses_total)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Партии поступлений (FIFO)
              </h3>
              <div className="space-y-2">
                {prodBatches.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#232833] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#F4F6FA]">
                        Партия <span className="code-mono">#{b.id}</span> ·{" "}
                        {formatShortDate(b.purchase_date)}
                      </span>
                      <div className="tnum text-[#8B94A6]">
                        Куплено {b.initial_qty} шт × {formatRub(b.unit_cost)} · списано{" "}
                        {b.allocated_qty} шт
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="tnum font-semibold text-[#38BDF8]">{b.remaining_qty} шт</div>
                      <div className="tnum text-[#8B94A6]">{formatRub(b.remaining_value)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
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
        {() => (
          <div className="space-y-5">
            <div className="rounded-lg border border-white/[0.08] bg-[#232833] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-[#B8C0CE]">Выручка</span>
                <span className="tnum font-semibold">{formatRub(mp.revenue)}</span>
              </div>
              <div className="mt-1.5 flex justify-between">
                <span className="text-[#B8C0CE]">Себестоимость (FIFO)</span>
                <span className="tnum">−{formatRub(mp.cogs)}</span>
              </div>
              <div className="mt-1.5 flex justify-between">
                <span className="text-[#B8C0CE]">
                  Расходы МП ({formatPct(mp.expense_ratio_pct)} от выручки)
                </span>
                <span className="tnum text-[#FDA4AF]">−{formatRub(mp.expenses_total)}</span>
              </div>
              <div className="mt-2.5 flex justify-between border-t border-white/[0.08] pt-2.5 font-bold">
                <span>Чистая прибыль</span>
                <span className={`tnum ${mp.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"}`}>
                  {formatRub(mp.net_profit)} ({formatPct(mp.margin_pct)})
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Операции площадки ({mpSales.length})
              </h3>
              {mpSales.map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-white/[0.08] bg-[#232833] p-3.5 text-xs"
                >
                  <div className="flex justify-between font-semibold text-[#F4F6FA]">
                    <span>
                      {formatShortDate(s.sale_date)} · {s.product_name} ({s.qty} шт)
                    </span>
                    <span
                      className={`tnum ${s.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"}`}
                    >
                      {formatSignedRub(s.net_profit)}
                    </span>
                  </div>
                  <div className="tnum mt-1 text-[#8B94A6]">
                    Комиссия {formatRub(s.commission)} · Логистика {formatRub(s.logistics)} ·
                    Реклама {formatRub(s.ads)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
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
      {() => (
        <div className="space-y-5">
          <div className="rounded-lg border border-white/[0.08] bg-[#232833] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
              Формула расчёта
            </div>
            <p className="tnum mt-2 text-sm font-medium text-[#F4F6FA]">{meta.formula}</p>
          </div>

          {target.metric === "inventory" ? (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-3.5 py-2.5 text-xs text-[#BAE6FD]">
                Общая складская сверка (по всем площадкам с начала истории по дату среза):{" "}
                <span className="tnum font-semibold text-[#F4F6FA]">
                  Закуплено {formatRub(s.purchased_value_to_date)} = Списано COGS{" "}
                  {formatRub(s.cogs_to_date)} + Остатки {formatRub(s.inventory_value)}
                </span>
              </div>
              {data.inventory_batches.map((b) => {
                const remainRatio = b.initial_qty > 0 ? b.remaining_qty / b.initial_qty : 0;
                return (
                  <div
                    key={b.id}
                    className="rounded-lg border border-white/[0.08] bg-[#232833] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#F4F6FA]">
                          Партия <span className="code-mono">#{b.id}</span> · {b.product_name} (
                          {formatShortDate(b.purchase_date)})
                        </div>
                        <div className="tnum mt-0.5 text-[#8B94A6]">
                          Поступило {b.initial_qty} шт <ArrowRight className="inline h-3 w-3" />{" "}
                          списано {b.allocated_qty} шт <ArrowRight className="inline h-3 w-3" />{" "}
                          остаток {b.remaining_qty} шт × {formatRub(b.unit_cost)}
                        </div>
                      </div>
                      <div className="tnum text-sm font-bold text-[#38BDF8]">
                        {formatRub(b.remaining_value)}
                      </div>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2A303E]">
                      <div
                        className="bar-scale h-full w-full rounded-full bg-[#38BDF8]"
                        style={{ transform: `scaleX(${remainRatio})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                Операции, вошедшие в показатель ({data.sales.length})
              </h3>
              {data.sales.map((sale) => (
                <div
                  key={sale.id}
                  className="rounded-lg border border-white/[0.08] bg-[#232833] p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-[#F4F6FA]">
                    <span>
                      {formatShortDate(sale.sale_date)} · {sale.marketplace_name} ·{" "}
                      {sale.product_name} ({sale.qty} шт)
                    </span>
                    <span
                      className={`tnum ${
                        target.metric === "net_profit"
                          ? sale.net_profit >= 0
                            ? "text-[#4ADE80]"
                            : "text-[#FDA4AF]"
                          : "text-[#F4F6FA]"
                      }`}
                    >
                      {target.metric === "revenue" && formatRub(sale.revenue)}
                      {target.metric === "cogs" && formatRub(sale.cogs)}
                      {target.metric === "expenses" && formatRub(sale.expenses_total)}
                      {target.metric === "net_profit" && formatRub(sale.net_profit)}
                    </span>
                  </div>
                  {target.metric === "cogs" || target.metric === "net_profit" ? (
                    <div className="code-mono mt-1 text-[11px] text-[#8B94A6]">
                      FIFO: {sale.fifo_formula}
                    </div>
                  ) : null}
                  {target.metric === "expenses" ? (
                    <div className="tnum mt-1 text-[#8B94A6]">
                      Комиссия {formatRub(sale.commission)} · Логистика {formatRub(sale.logistics)}{" "}
                      · Реклама {formatRub(sale.ads)}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DrawerShell>
  );
}
