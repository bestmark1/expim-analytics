import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  ChevronRight,
  Database,
  Package,
  TrendingUp,
  Layers,
  Code2,
} from "lucide-react";
import { fetchDashboard, resetDataApi } from "./api";
import { formatPct, formatRub, formatShortDate } from "./format";
import type { DashboardPayload, DrilldownTarget } from "./types";
import {
  AddPurchaseDrawer,
  AddSaleDrawer,
  DrilldownDrawer,
  type OperationMeta,
} from "./components/Drawers";
import { PnlWaterfall } from "./components/PnlWaterfall";

type ActiveTab = "sales" | "purchases" | "sql";

const EXPENSE_COLORS: Record<string, string> = {
  commission: "#C94A32",
  ads: "#D9822B",
  logistics: "#5E7699",
};

export default function App() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [marketplace, setMarketplace] = useState("all");
  const [reloadTick, setReloadTick] = useState(0);

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("sales");
  const [drawer, setDrawer] = useState<"purchase" | "sale" | null>(null);
  const [drilldown, setDrilldown] = useState<DrilldownTarget | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);

  // Emil /animate clip-path tab indicator measurements
  const tabsContainerRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<ActiveTab, HTMLButtonElement | null>>({
    sales: null,
    purchases: null,
    sql: null,
  });
  const [tabClip, setTabClip] = useState("inset(4px 100% 4px 4px round 6px)");

  useLayoutEffect(() => {
    const measure = () => {
      const container = tabsContainerRef.current;
      const activeEl = tabButtonRefs.current[activeTab];
      if (!container || !activeEl) return;
      const totalW = container.offsetWidth;
      if (totalW === 0) return;
      const leftPx = activeEl.offsetLeft;
      const rightPx = Math.max(0, totalW - (activeEl.offsetLeft + activeEl.offsetWidth));
      setTabClip(`inset(4px ${rightPx}px 4px ${leftPx}px round 6px)`);
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (tabsContainerRef.current) ro.observe(tabsContainerRef.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [activeTab, data?.sales.length, data?.purchases.length]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchDashboard({ dateFrom, dateTo, marketplace }, controller.signal)
      .then((payload) => {
        setData(payload);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Ошибка загрузки данных");
        setLoading(false);
      });

    return () => controller.abort();
  }, [dateFrom, dateTo, marketplace, reloadTick]);

  useEffect(() => {
    if (!toast) {
      setToastVisible(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => setToastVisible(true));
    const hideId = window.setTimeout(() => setToastVisible(false), 4100);
    const clearId = window.setTimeout(() => setToast(null), 4500);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(hideId);
      window.clearTimeout(clearId);
    };
  }, [toast]);

  async function handleReset() {
    setError(null);
    try {
      await resetDataApi();
      setDateFrom("");
      setDateTo("");
      setMarketplace("all");
      setReloadTick((t) => t + 1);
      setToast("Восстановлены исходные тестовые данные EXPIM.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось сбросить данные");
    }
  }

  function handleOperationSuccess(message: string, meta: OperationMeta) {
    setDrawer(null);
    const clearedFilters: string[] = [];

    if ((dateFrom && meta.date < dateFrom) || (dateTo && meta.date > dateTo)) {
      setDateFrom("");
      setDateTo("");
      clearedFilters.push("период");
    }
    if (meta.marketplace && marketplace !== "all" && marketplace !== meta.marketplace) {
      setMarketplace("all");
      clearedFilters.push("площадка");
    }

    setReloadTick((t) => t + 1);
    if (clearedFilters.length > 0) {
      setToast(
        `${message} Фильтр (${clearedFilters.join(", ")}) сброшен, чтобы показать новую операцию.`
      );
    } else {
      setToast(message);
    }
  }

  function applyPreset(from: string, to: string) {
    setDateFrom(from);
    setDateTo(to);
  }

  const s = data?.summary;
  const soldProducts = data?.by_product.filter((p) => p.units_sold > 0) ?? [];
  const topProfitProduct = soldProducts[0];
  const topMarginProduct =
    soldProducts.length > 0
      ? [...soldProducts].sort((a, b) => b.margin_pct - a.margin_pct)[0]
      : undefined;
  const topExpense = data?.expense_breakdown[0];

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#101316]">
      {/* =====================================================================
          ZONE A: DEEP GRAPHITE EXECUTIVE COMMAND STAGE
          ===================================================================== */}
      <div className="bg-[#101316] text-[#F4F1EA]">
        {/* Integrated Top Bar */}
        <header className="border-b border-[#1E232A]">
          <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-6 py-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-9 w-9 items-center justify-center rounded bg-[#F4F1EA] text-xs font-extrabold tracking-tight text-[#101316]">
                EX
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-sm font-bold tracking-tight text-[#F7F4ED]">
                    EXPIM · Управленческий учёт
                  </h1>
                  {s && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        s.balance_check_ok
                          ? "bg-[#152820] text-[#5CE0A4]"
                          : "bg-[#2E1917] text-[#F28572]"
                      }`}
                      title={`Общая складская сверка по всем площадкам с начала истории: Закупки ${formatRub(
                        s.purchased_value_to_date
                      )} = COGS ${formatRub(s.cogs_to_date)} + Остатки ${formatRub(
                        s.inventory_value
                      )}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.balance_check_ok ? "bg-[#2EB67D]" : "bg-[#E0523C]"
                        }`}
                      />
                      {s.balance_check_ok ? "FIFO баланс сошёлся" : "Расхождение баланса"}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#838C99]">
                  Ozon & Wildberries · P&L, партии FIFO и капитал в остатках
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawer("purchase")}
                className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[#2E3540] bg-[#171B20] px-3.5 py-2 text-xs font-semibold text-[#F4F1EA] hover:border-[#495261] hover:bg-[#1E232A]"
              >
                <Plus className="h-3.5 w-3.5" />
                Поступление
              </button>
              <button
                type="button"
                onClick={() => setDrawer("sale")}
                className="btn-press inline-flex items-center gap-1.5 rounded-md bg-[#F4F1EA] px-3.5 py-2 text-xs font-bold text-[#101316] hover:bg-[#FFFFFF]"
              >
                <Plus className="h-3.5 w-3.5" />
                Продажа
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Вернуть исходный набор данных из задания EXPIM"
                className="btn-press inline-flex items-center gap-1.5 rounded-md border border-transparent px-2.5 py-2 text-xs font-medium text-[#8B94A1] hover:bg-[#1A1F26] hover:text-[#F4F1EA]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сброс
              </button>
            </div>
          </div>

          {/* Sleek Filter Strip inside dark stage */}
          <div className="border-t border-[#1A1F25] bg-[#14181D]">
            <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#767F8D]">
                  Период
                </span>
                <input
                  type="date"
                  aria-label="Дата начала периода"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="num rounded border border-[#2A303B] bg-[#101316] px-2.5 py-1 text-xs text-[#EBE7DE] [color-scheme:dark] focus:border-[#7C8696] focus:outline-none"
                />
                <span className="text-[#565F6D]">—</span>
                <input
                  type="date"
                  aria-label="Дата окончания периода"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="num rounded border border-[#2A303B] bg-[#101316] px-2.5 py-1 text-xs text-[#EBE7DE] [color-scheme:dark] focus:border-[#7C8696] focus:outline-none"
                />
                <div className="ml-1 flex items-center gap-1 rounded-md bg-[#101316] p-0.5">
                  {[
                    { label: "Весь период", from: "", to: "" },
                    { label: "01.12–05.12", from: "2025-12-01", to: "2025-12-05" },
                    { label: "06.12–07.12", from: "2025-12-06", to: "2025-12-07" },
                  ].map((p) => {
                    const active = dateFrom === p.from && dateTo === p.to;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyPreset(p.from, p.to)}
                        className={`btn-press rounded px-2.5 py-1 text-[11px] font-semibold ${
                          p.from ? "num" : ""
                        } ${
                          active
                            ? "bg-[#262C35] text-[#F7F4ED]"
                            : "text-[#8A93A0] hover:text-[#EBE7DE]"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#767F8D]">
                  Площадка
                </span>
                <div className="flex items-center gap-0.5 rounded-md bg-[#101316] p-0.5">
                  {[
                    { code: "all", label: "Все" },
                    { code: "ozon", label: "Ozon" },
                    { code: "wb", label: "Wildberries" },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setMarketplace(item.code)}
                      className={`btn-press rounded px-2.5 py-1 text-[11px] font-semibold ${
                        marketplace === item.code
                          ? "bg-[#262C35] text-[#F7F4ED]"
                          : "text-[#8A93A0] hover:text-[#EBE7DE]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Executive Hero: Net Profit + Interactive SVG P&L Waterfall */}
        {data && s && (
          <section className="reveal-section mx-auto max-w-[1380px] px-6 py-7">
            <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
              {/* Left 5 cols: Hero Profit & 4 Hairline Metrics */}
              <div className="flex flex-col justify-between lg:col-span-5">
                <button
                  type="button"
                  onClick={() => setDrilldown({ kind: "metric", metric: "net_profit" })}
                  className="group text-left focus-visible:outline-none"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A93A0]">
                      Чистая прибыль за период
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#5CE0A4] opacity-80 group-hover:opacity-100">
                      формула <ChevronRight className="h-3 w-3" />
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline gap-3.5">
                    <span
                      className={`num whitespace-nowrap text-[clamp(2.6rem,4vw,3.5rem)] font-semibold leading-none tracking-tight ${
                        s.net_profit >= 0 ? "text-[#F7F4ED]" : "text-[#F28572]"
                      }`}
                    >
                      {formatRub(s.net_profit)}
                    </span>
                    <span
                      className={`num whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold ${
                        s.net_profit >= 0
                          ? "bg-[#152D23] text-[#5CE0A4]"
                          : "bg-[#311A18] text-[#F28572]"
                      }`}
                    >
                      маржа {formatPct(s.margin_pct)}
                    </span>
                  </div>
                </button>

                {/* 4 Tight Architectural Stat Cells */}
                <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#222831] pt-5 sm:grid-cols-4 lg:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "revenue" })}
                    className="group text-left transition-opacity hover:opacity-100"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8492]">
                      Выручка
                    </div>
                    <div className="num mt-1 whitespace-nowrap text-xl font-semibold text-[#F4F1EA] group-hover:underline">
                      {formatRub(s.revenue)}
                    </div>
                    <div className="num mt-0.5 text-[11px] text-[#7B8492]">
                      {s.units_sold} шт. реализовано
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "cogs" })}
                    className="group text-left"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8492]">
                      Себестоимость FIFO
                    </div>
                    <div className="num mt-1 whitespace-nowrap text-xl font-semibold text-[#C8CFD9] group-hover:underline">
                      {formatRub(s.cogs)}
                    </div>
                    <div className="num mt-0.5 text-[11px] text-[#7B8492]">
                      {s.revenue > 0 ? formatPct((s.cogs / s.revenue) * 100) : "0,0%"} от выручки
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "expenses" })}
                    className="group text-left"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8492]">
                      Расходы МП
                    </div>
                    <div className="num mt-1 whitespace-nowrap text-xl font-semibold text-[#F08873] group-hover:underline">
                      {formatRub(s.expenses_total)}
                    </div>
                    <div className="num mt-0.5 text-[11px] text-[#7B8492]">
                      {s.revenue > 0 ? formatPct((s.expenses_total / s.revenue) * 100) : "0,0%"} от
                      выручки
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "inventory" })}
                    className="group text-left"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8492]">
                      Деньги в остатках
                    </div>
                    <div className="num mt-1 whitespace-nowrap text-xl font-semibold text-[#8BB6E8] group-hover:underline">
                      {formatRub(s.inventory_value)}
                    </div>
                    <div className="num mt-0.5 text-[11px] text-[#7B8492]">
                      {s.inventory_qty} шт. на {dateTo ? formatShortDate(dateTo) : "конец периода"}
                    </div>
                  </button>
                </div>
              </div>

              {/* Right 7 cols: Interactive SVG P&L Waterfall */}
              <div className="rounded-lg border border-[#222831] bg-[#14181D] p-5 lg:col-span-7">
                <PnlWaterfall
                  summary={s}
                  onSelectMetric={(metric) => setDrilldown({ kind: "metric", metric })}
                />
              </div>
            </div>
          </section>
        )}

        {/* Executive Morning Briefing Strip (bottom edge of dark stage) */}
        {data && s && (
          <div className="border-t border-[#1E232A] bg-[#0C0F12]">
            <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-6 py-2.5 text-xs text-[#8D96A3]">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                {topProfitProduct && (
                  <span>
                    Лидер прибыли:{" "}
                    <strong className="font-semibold text-[#F4F1EA]">
                      {topProfitProduct.product_name}
                    </strong>{" "}
                    <span
                      className={`num ${
                        topProfitProduct.net_profit >= 0 ? "text-[#5CE0A4]" : "text-[#F08873]"
                      }`}
                    >
                      ({formatRub(topProfitProduct.net_profit)})
                    </span>
                  </span>
                )}
                {topMarginProduct && (
                  <span>
                    Лучшая маржа:{" "}
                    <strong className="font-semibold text-[#F4F1EA]">
                      {topMarginProduct.product_name}
                    </strong>{" "}
                    <span className="num text-[#5CE0A4]">
                      ({formatPct(topMarginProduct.margin_pct)})
                    </span>
                  </span>
                )}
                {topExpense && topExpense.amount > 0 && (
                  <span>
                    Главная статья расходов:{" "}
                    <strong className="font-semibold text-[#F4F1EA]">{topExpense.label}</strong>{" "}
                    <span className="num text-[#F08873]">
                      ({formatPct(topExpense.share_pct)} · {formatRub(topExpense.amount)})
                    </span>
                  </span>
                )}
              </div>
              <span className="num text-[11px] text-[#68717F]">
                Склад: закуплено {formatRub(s.purchased_value_to_date)} = COGS{" "}
                {formatRub(s.cogs_to_date)} + остатки {formatRub(s.inventory_value)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          ZONE B: WARM PAPER ANALYTICAL LEDGER (Editorial Rules, Zero Box Bloat)
          ===================================================================== */}
      <main className="mx-auto max-w-[1380px] space-y-10 px-6 py-8">
        {error && (
          <div className="rounded-md border border-[#E9BEB6] bg-[#FBECE8] px-4 py-3 text-sm text-[#992F1C]">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="py-20 text-center text-sm text-[#5C636E]">
            Загрузка управленческого отчёта...
          </div>
        ) : null}

        {data && s ? (
          <>
            {/* Analytical 2-Column Editorial Grid */}
            <section className="reveal-section reveal-delay-1 grid grid-cols-1 gap-10 lg:grid-cols-12">
              {/* Left 7 cols: Products + Marketplaces */}
              <div className="space-y-10 lg:col-span-7">
                {/* 1. Product Profitability (Rule-based Editorial Table with Margin Bars) */}
                <div>
                  <div className="flex items-baseline justify-between border-b-2 border-[#101316] pb-2.5">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-[#0E6B47]" />
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#101316]">
                        Прибыльность по товарам
                      </h2>
                    </div>
                    <span className="text-xs text-[#646B75]">
                      Клик по строке → SKU и партии FIFO
                    </span>
                  </div>

                  <div className="overflow-x-auto bg-[#FBF9F5] border-x border-b border-[#DED9CE]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#DED9CE] bg-[#EFECE3]/70 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5C636E]">
                          <th className="px-4 py-2.5">Товар / Маппинг</th>
                          <th className="px-3 py-2.5 text-right">Продано</th>
                          <th className="px-3 py-2.5 text-right">Выручка</th>
                          <th className="px-3 py-2.5 text-right">FIFO</th>
                          <th className="px-3 py-2.5 text-right">Расходы</th>
                          <th className="px-3 py-2.5 text-right">Прибыль / Маржа</th>
                          <th className="px-4 py-2.5 text-right">Остаток</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E3D9]">
                        {data.by_product.map((p) => {
                          const marginScale = Math.min(1, Math.max(0, p.margin_pct / 50));
                          return (
                            <tr
                              key={p.product_id}
                              onClick={() =>
                                setDrilldown({ kind: "product", productId: p.product_id })
                              }
                              className="group cursor-pointer transition-colors duration-150 hover:bg-[#F3EFE6]"
                            >
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-[#101316]">{p.product_name}</span>
                                  <span className="num text-[10px] text-[#7D848F]">
                                    {p.internal_sku}
                                  </span>
                                </div>
                                <div className="num mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[10px] text-[#5C636E]">
                                  {p.sku_mappings.map((m) => (
                                    <span
                                      key={`${m.marketplace_code}-${m.external_sku}`}
                                      className="inline-flex items-center gap-1"
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          m.marketplace_code === "ozon"
                                            ? "bg-[#005BFF]"
                                            : "bg-[#921B7E]"
                                        }`}
                                      />
                                      {m.external_sku}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right">
                                {p.units_sold} шт
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right font-semibold">
                                {formatRub(p.revenue)}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right text-[#5C636E]">
                                {formatRub(p.cogs)}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right text-[#B83E28]">
                                {formatRub(p.expenses_total)}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right">
                                <div
                                  className={`font-bold ${
                                    p.net_profit >= 0 ? "text-[#0E6B47]" : "text-[#B83E28]"
                                  }`}
                                >
                                  {formatRub(p.net_profit)}
                                </div>
                                <div className="mt-1 flex items-center justify-end gap-1.5">
                                  <div className="h-1 w-12 overflow-hidden rounded-full bg-[#E5E1D7]">
                                    <div
                                      className={`bar-scale h-full w-full rounded-full ${
                                        p.net_profit >= 0 ? "bg-[#0E6B47]" : "bg-[#B83E28]"
                                      }`}
                                      style={{ transform: `scaleX(${marginScale})` }}
                                    />
                                  </div>
                                  <span className="text-[10px] text-[#5C636E]">
                                    {formatPct(p.margin_pct)}
                                  </span>
                                </div>
                              </td>
                              <td className="num whitespace-nowrap px-4 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <div>
                                    <div className="font-semibold text-[#234A78]">
                                      {formatRub(p.inventory_value)}
                                    </div>
                                    <div className="text-[10px] text-[#5C636E]">
                                      {p.inventory_qty} шт
                                    </div>
                                  </div>
                                  <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 2. Marketplace Unit-Economics Comparison */}
                <div>
                  <div className="flex items-baseline justify-between border-b-2 border-[#101316] pb-2.5">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#101316]">
                      Площадки: Ozon vs Wildberries
                    </h2>
                    <span className="text-xs text-[#646B75]">
                      Структура каждого рубля выручки по каналу
                    </span>
                  </div>

                  <div className="grid grid-cols-1 divide-y divide-[#DED9CE] border-x border-b border-[#DED9CE] bg-[#FBF9F5] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    {data.by_marketplace.map((mp) => {
                      const isOzon = mp.marketplace_code === "ozon";
                      const denom = Math.max(
                        mp.revenue,
                        mp.cogs + mp.expenses_total + Math.max(0, mp.net_profit),
                        1
                      );
                      const mpCogsW = (mp.cogs / denom) * 100;
                      const mpExpW = (mp.expenses_total / denom) * 100;
                      const mpProfitW = (Math.max(0, mp.net_profit) / denom) * 100;

                      return (
                        <button
                          key={mp.marketplace_code}
                          type="button"
                          onClick={() =>
                            setDrilldown({
                              kind: "marketplace",
                              marketplaceCode: mp.marketplace_code,
                            })
                          }
                          className="group p-5 text-left transition-colors duration-150 hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#101316]"
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex items-center gap-2 text-sm font-extrabold ${
                                isOzon ? "text-[#005BFF]" : "text-[#921B7E]"
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  isOzon ? "bg-[#005BFF]" : "bg-[#921B7E]"
                                }`}
                              />
                              {mp.marketplace_name}
                            </span>
                            <span className="num inline-flex items-center gap-1 text-[11px] font-medium text-[#5C636E]">
                              доля {formatPct(mp.revenue_share_pct)}
                              <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                            </span>
                          </div>

                          <div className="mt-4 flex items-baseline justify-between gap-4">
                            <div>
                              <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#646B75]">
                                Выручка
                              </div>
                              <div className="num mt-0.5 whitespace-nowrap text-xl font-bold text-[#101316]">
                                {formatRub(mp.revenue)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#646B75]">
                                Чистая прибыль
                              </div>
                              <div
                                className={`num mt-0.5 whitespace-nowrap text-xl font-bold ${
                                  mp.net_profit >= 0 ? "text-[#0E6B47]" : "text-[#B83E28]"
                                }`}
                              >
                                {formatRub(mp.net_profit)}
                              </div>
                            </div>
                          </div>

                          {/* Channel Unit-Economics Stack Bar */}
                          <div className="mt-3.5">
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#E5E1D7]">
                              <div
                                style={{ width: `${mpCogsW}%` }}
                                className="bg-[#646E7D]"
                                title={`FIFO: ${formatRub(mp.cogs)}`}
                              />
                              <div
                                style={{ width: `${mpExpW}%` }}
                                className="bg-[#C94A32]"
                                title={`Расходы МП: ${formatRub(mp.expenses_total)}`}
                              />
                              <div
                                style={{ width: `${mpProfitW}%` }}
                                className="bg-[#0E6B47]"
                                title={`Прибыль: ${formatRub(mp.net_profit)}`}
                              />
                            </div>
                            <div className="num mt-1.5 flex justify-between text-[10px] text-[#5C636E]">
                              <span>Расходы: {formatPct(mp.expense_ratio_pct)}</span>
                              <span
                                className={`font-semibold ${
                                  mp.net_profit >= 0 ? "text-[#0E6B47]" : "text-[#B83E28]"
                                }`}
                              >
                                Маржа: {formatPct(mp.margin_pct)}
                              </span>
                            </div>
                          </div>

                          <div className="num mt-3 flex justify-between border-t border-[#E7E3D9] pt-2.5 text-[10px] text-[#5C636E]">
                            <span>Ком: {formatRub(mp.commission)}</span>
                            <span>Лог: {formatRub(mp.logistics)}</span>
                            <span>Рекл: {formatRub(mp.ads)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 5 cols: Expense Pressure & FIFO Stock Batches */}
              <div className="space-y-10 lg:col-span-5">
                {/* 3. Where Expenses Hurt Most */}
                <div>
                  <div className="flex items-baseline justify-between border-b-2 border-[#101316] pb-2.5">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#101316]">
                      Где самые высокие расходы
                    </h2>
                    <span className="num whitespace-nowrap text-sm font-bold text-[#B83E28]">
                      {formatRub(s.expenses_total)}
                    </span>
                  </div>

                  <div className="border-x border-b border-[#DED9CE] bg-[#FBF9F5] p-5">
                    {/* Proportional Stacked Bar */}
                    <div className="flex h-3 w-full overflow-hidden rounded-sm bg-[#E5E1D7]">
                      {data.expense_breakdown.map((item) => (
                        <div
                          key={item.category}
                          style={{
                            width: `${item.share_pct}%`,
                            backgroundColor: EXPENSE_COLORS[item.category] ?? "#5C636E",
                          }}
                          title={`${item.label}: ${formatRub(item.amount)} (${formatPct(
                            item.share_pct
                          )})`}
                        />
                      ))}
                    </div>

                    <div className="mt-4 divide-y divide-[#EBE7DE]">
                      {data.expense_breakdown.map((item) => (
                        <div
                          key={item.category}
                          className="flex items-center justify-between py-2.5 text-xs first:pt-0 last:pb-0"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-2.5 w-2.5 rounded-[2px]"
                              style={{
                                backgroundColor: EXPENSE_COLORS[item.category] ?? "#5C636E",
                              }}
                            />
                            <div>
                              <div className="font-semibold text-[#101316]">{item.label}</div>
                              <div className="num text-[10px] text-[#646B75]">
                                {formatPct(item.pct_of_revenue)} от выручки
                              </div>
                            </div>
                          </div>
                          <div className="num text-right">
                            <div className="whitespace-nowrap font-bold text-[#101316]">
                              {formatRub(item.amount)}
                            </div>
                            <div className="text-[10px] text-[#646B75]">
                              {formatPct(item.share_pct)} расходов
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4. FIFO Inventory Lots */}
                <div>
                  <div className="flex items-baseline justify-between border-b-2 border-[#101316] pb-2.5">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-[#234A78]" />
                      <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#101316]">
                        Остатки по партиям FIFO
                      </h2>
                    </div>
                    <span className="num whitespace-nowrap text-sm font-bold text-[#234A78]">
                      {formatRub(s.inventory_value)}
                    </span>
                  </div>

                  <div className="divide-y divide-[#E7E3D9] border-x border-b border-[#DED9CE] bg-[#FBF9F5]">
                    {data.inventory_batches.map((b) => {
                      const remainingRatio =
                        b.initial_qty > 0 ? b.remaining_qty / b.initial_qty : 0;
                      const depleted = b.remaining_qty === 0;
                      return (
                        <div
                          key={b.id}
                          className={`px-5 py-3.5 text-xs ${depleted ? "opacity-60" : ""}`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="font-bold text-[#101316]">{b.product_name}</span>
                              <span className="num ml-2 text-[11px] text-[#646B75]">
                                #{b.id} · {formatShortDate(b.purchase_date)}
                              </span>
                            </div>
                            <span
                              className={`num whitespace-nowrap font-bold ${
                                depleted ? "text-[#646B75]" : "text-[#234A78]"
                              }`}
                            >
                              {formatRub(b.remaining_value)}
                            </span>
                          </div>

                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E1D7]">
                            <div
                              className="bar-scale h-full w-full rounded-full bg-[#234A78]"
                              style={{ transform: `scaleX(${remainingRatio})` }}
                            />
                          </div>

                          <div className="num mt-1.5 flex items-center justify-between text-[11px] text-[#646B75]">
                            <span>
                              Закупка: {b.initial_qty} шт × {formatRub(b.unit_cost)}
                            </span>
                            <span>
                              {depleted
                                ? "Полностью списана"
                                : `Остаток: ${b.remaining_qty} из ${b.initial_qty} шт`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Operations & SQL Audit Ledger */}
            <section className="reveal-section reveal-delay-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#101316] pb-3">
                {/* Recipe: Tab indicator with clip-path color transition */}
                <div className="inline-flex rounded-md border border-[#DED9CE] bg-[#EFECE3]">
                  <div
                    ref={tabsContainerRef}
                    className="relative inline-flex items-center p-1"
                  >
                    {(
                      [
                        {
                          id: "sales",
                          label: `Продажи и FIFO (${data.sales.length})`,
                          Icon: Layers,
                        },
                        {
                          id: "purchases",
                          label: `Поступления (${data.purchases.length})`,
                          Icon: Database,
                        },
                        { id: "sql", label: "SQL-отчёт", Icon: Code2 },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        ref={(el) => {
                          tabButtonRefs.current[id] = el;
                        }}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className="btn-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-bold text-[#5C636E] hover:text-[#101316]"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}

                    {/* Clipped active-state duplicate synced in one compositor pass */}
                    <div
                      aria-hidden="true"
                      style={{ clipPath: tabClip }}
                      className="tab-clip-overlay pointer-events-none absolute inset-0 inline-flex items-center bg-[#101316] p-1 text-[#F4F1EA]"
                    >
                      {(
                        [
                          {
                            id: "sales",
                            label: `Продажи и FIFO (${data.sales.length})`,
                            Icon: Layers,
                          },
                          {
                            id: "purchases",
                            label: `Поступления (${data.purchases.length})`,
                            Icon: Database,
                          },
                          { id: "sql", label: "SQL-отчёт", Icon: Code2 },
                        ] as const
                      ).map(({ id, label, Icon }) => (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-bold text-[#F4F1EA]"
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <span className="text-xs text-[#646B75]">
                  {activeTab === "sales" && "Нажмите на продажу для расшифровки партий и формулы"}
                  {activeTab === "purchases" && "Закупочные партии за выбранный период"}
                  {activeTab === "sql" && `Прямой результат запроса ${data.sql_report.path}`}
                </span>
              </div>

              <div className="border-x border-b border-[#DED9CE] bg-[#FBF9F5]">
                {activeTab === "sales" && (
                  <div key="tab-sales" className="tab-panel-enter overflow-x-auto">
                    {data.sales.length === 0 ? (
                      <div className="px-6 py-10 text-center text-sm text-[#5C636E]">
                        За выбранный период продаж нет. Измените фильтр или добавьте новую продажу.
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#DED9CE] bg-[#EFECE3]/70 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5C636E]">
                            <th className="px-5 py-2.5">Дата</th>
                            <th className="px-3 py-2.5">Площадка</th>
                            <th className="px-3 py-2.5">Товар</th>
                            <th className="px-3 py-2.5 text-right">Кол-во × Цена</th>
                            <th className="px-3 py-2.5 text-right">Выручка</th>
                            <th className="px-3 py-2.5">Списание FIFO</th>
                            <th className="px-3 py-2.5 text-right">Расходы МП</th>
                            <th className="px-5 py-2.5 text-right">Прибыль</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E3D9]">
                          {data.sales.map((sale) => (
                            <tr
                              key={sale.id}
                              onClick={() => setDrilldown({ kind: "sale", saleId: sale.id })}
                              className="group cursor-pointer transition-colors duration-150 hover:bg-[#F3EFE6]"
                            >
                              <td className="num whitespace-nowrap px-5 py-3.5 font-medium">
                                {formatShortDate(sale.sale_date)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3.5">
                                <span
                                  className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                                    sale.marketplace_code === "ozon"
                                      ? "bg-[#005BFF]/10 text-[#005BFF]"
                                      : "bg-[#921B7E]/10 text-[#921B7E]"
                                  }`}
                                >
                                  {sale.marketplace_name}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-[#101316]">
                                {sale.product_name}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right text-[#5C636E]">
                                {sale.qty} × {formatRub(sale.unit_price)}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right font-semibold">
                                {formatRub(sale.revenue)}
                              </td>
                              <td className="px-3 py-3.5">
                                <div className="num whitespace-nowrap font-semibold text-[#101316]">
                                  {formatRub(sale.cogs)}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#5C636E]">
                                  {sale.fifo_formula}
                                </div>
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3.5 text-right">
                                <div className="font-semibold text-[#B83E28]">
                                  {formatRub(sale.expenses_total)}
                                </div>
                                <div className="text-[10px] text-[#5C636E]">
                                  {sale.commission}/{sale.logistics}/{sale.ads}
                                </div>
                              </td>
                              <td className="num whitespace-nowrap px-5 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <div>
                                    <div
                                      className={`font-bold ${
                                        sale.net_profit >= 0 ? "text-[#0E6B47]" : "text-[#B83E28]"
                                      }`}
                                    >
                                      {formatRub(sale.net_profit)}
                                    </div>
                                    <div className="text-[11px] text-[#5C636E]">
                                      {formatPct(sale.margin_pct)}
                                    </div>
                                  </div>
                                  <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {activeTab === "purchases" && (
                  <div key="tab-purchases" className="tab-panel-enter overflow-x-auto">
                    {data.purchases.length === 0 ? (
                      <div className="px-6 py-10 text-center text-sm text-[#5C636E]">
                        Поступлений за выбранный период нет.
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#DED9CE] bg-[#EFECE3]/70 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5C636E]">
                            <th className="px-5 py-2.5">Партия</th>
                            <th className="px-3 py-2.5">Дата</th>
                            <th className="px-3 py-2.5">Товар</th>
                            <th className="px-3 py-2.5 text-right">Поступило</th>
                            <th className="px-3 py-2.5 text-right">Цена закупки</th>
                            <th className="px-3 py-2.5 text-right">Сумма партии</th>
                            <th className="px-3 py-2.5 text-right">Списано FIFO</th>
                            <th className="px-5 py-2.5 text-right">Остаток</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E3D9]">
                          {data.purchases.map((b) => (
                            <tr key={b.id} className="hover:bg-[#F3EFE6]">
                              <td className="num whitespace-nowrap px-5 py-3 font-semibold text-[#5C636E]">
                                #{b.id}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3">
                                {formatShortDate(b.purchase_date)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 font-semibold text-[#101316]">
                                {b.product_name}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3 text-right">
                                {b.initial_qty} шт
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3 text-right">
                                {formatRub(b.unit_cost)}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3 text-right font-semibold">
                                {formatRub(b.batch_total_cost)}
                              </td>
                              <td className="num whitespace-nowrap px-3 py-3 text-right text-[#5C636E]">
                                {b.allocated_qty} шт
                              </td>
                              <td className="num whitespace-nowrap px-5 py-3 text-right font-semibold text-[#234A78]">
                                {b.remaining_qty} шт ({formatRub(b.remaining_value)})
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {activeTab === "sql" && (
                  <div
                    key="tab-sql"
                    className="tab-panel-enter grid grid-cols-1 gap-6 p-5 lg:grid-cols-12"
                  >
                    <div className="lg:col-span-6">
                      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C636E]">
                        Запрос ({data.sql_report.path})
                      </div>
                      <pre className="num max-h-[420px] overflow-auto rounded-md border border-[#222831] bg-[#101316] p-4 text-[11px] leading-relaxed text-[#EBE7DE]">
                        {data.sql_report.sql}
                      </pre>
                    </div>
                    <div className="lg:col-span-6">
                      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C636E]">
                        Результат выполнения ({data.sql_report.rows.length} строк)
                      </div>
                      <div className="overflow-x-auto rounded-md border border-[#DED9CE] bg-white">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#DED9CE] bg-[#EFECE3]/70 text-[10px] font-bold uppercase tracking-[0.08em] text-[#5C636E]">
                              <th className="px-3 py-2">МП</th>
                              <th className="px-3 py-2">Товар</th>
                              <th className="px-3 py-2 text-right">Выручка</th>
                              <th className="px-3 py-2 text-right">COGS</th>
                              <th className="px-3 py-2 text-right">Расходы</th>
                              <th className="px-3 py-2 text-right">Прибыль</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E7E3D9]">
                            {data.sql_report.rows.map((r) => (
                              <tr key={`${r.marketplace_code}-${r.product_id}`}>
                                <td className="whitespace-nowrap px-3 py-2 font-semibold">
                                  {r.marketplace_name}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2">{r.product_name}</td>
                                <td className="num whitespace-nowrap px-3 py-2 text-right">
                                  {formatRub(r.revenue)}
                                </td>
                                <td className="num whitespace-nowrap px-3 py-2 text-right">
                                  {formatRub(r.cogs)}
                                </td>
                                <td className="num whitespace-nowrap px-3 py-2 text-right text-[#B83E28]">
                                  {formatRub(r.expenses_total)}
                                </td>
                                <td
                                  className={`num whitespace-nowrap px-3 py-2 text-right font-bold ${
                                    r.net_profit >= 0 ? "text-[#0E6B47]" : "text-[#B83E28]"
                                  }`}
                                >
                                  {formatRub(r.net_profit)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </>
        ) : null}
      </main>

      {/* Fixed Sonner-style Toast (zero layout shift) */}
      {toast && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-40 max-w-md">
          <div
            role="status"
            data-visible={toastVisible}
            className="toast-shell pointer-events-auto flex items-center gap-3 rounded-lg border border-[#2B323D] bg-[#101316] px-4 py-3 text-xs font-medium text-[#F4F1EA] shadow-2xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5CE0A4]" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToastVisible(false)}
              className="ml-1 shrink-0 text-[11px] font-bold text-[#8A93A0] hover:text-white"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Drawers */}
      {drawer === "purchase" && data && (
        <AddPurchaseDrawer
          data={data}
          onClose={() => setDrawer(null)}
          onSuccess={handleOperationSuccess}
        />
      )}

      {drawer === "sale" && data && (
        <AddSaleDrawer
          data={data}
          onClose={() => setDrawer(null)}
          onSuccess={handleOperationSuccess}
        />
      )}

      {drilldown && data && (
        <DrilldownDrawer target={drilldown} data={data} onClose={() => setDrilldown(null)} />
      )}
    </div>
  );
}
