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

type ActiveTab = "sales" | "purchases" | "sql";

const EXPENSE_COLORS: Record<string, string> = {
  commission: "#B5402B",
  ads: "#D97724",
  logistics: "#5B6E8A",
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
  const topProduct = data?.by_product.find((p) => p.units_sold > 0);
  const topExpense = data?.expense_breakdown[0];

  // Нормализация полосы структуры выручки (корректно даже при убыточном периоде)
  const bridgeTotal = s
    ? Math.max(s.revenue, s.cogs + s.expenses_total + Math.max(0, s.net_profit))
    : 0;
  const cogsPct = s && bridgeTotal > 0 ? (s.cogs / bridgeTotal) * 100 : 0;
  const expPct = s && bridgeTotal > 0 ? (s.expenses_total / bridgeTotal) * 100 : 0;
  const profitPct = s && bridgeTotal > 0 ? (Math.max(0, s.net_profit) / bridgeTotal) * 100 : 0;

  return (
    <div className="min-h-screen bg-[#F6F5F0] text-[#14181D]">
      {/* Top Executive Header */}
      <header className="sticky top-0 z-30 border-b border-[#E3DFD5] bg-[#F6F5F0]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#14181D] text-sm font-extrabold tracking-tight text-[#F6F5F0]">
              EX
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-extrabold tracking-tight text-[#14181D]">
                  EXPIM · Управленческий учёт
                </h1>
                {s && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      s.balance_check_ok
                        ? "bg-[#E8F5EF] text-[#0F6B4A]"
                        : "bg-[#FBECE8] text-[#B5402B]"
                    }`}
                    title={`Общая складская сверка по всем площадкам с начала истории: Закупки ${formatRub(
                      s.purchased_value_to_date
                    )} = COGS ${formatRub(s.cogs_to_date)} + Остатки ${formatRub(
                      s.inventory_value
                    )}`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {s.balance_check_ok ? "Баланс FIFO сошёлся" : "Расхождение баланса"}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5C636E]">
                Ozon & Wildberries · P&L, себестоимость FIFO и капитал в остатках
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawer("purchase")}
              className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[#14181D] bg-white px-3.5 py-2 text-xs font-bold text-[#14181D] hover:bg-[#EFECE4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Поступление
            </button>
            <button
              type="button"
              onClick={() => setDrawer("sale")}
              className="btn-press inline-flex items-center gap-1.5 rounded-md bg-[#0F6B4A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B5339]"
            >
              <Plus className="h-3.5 w-3.5" />
              Продажа
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Вернуть исходный набор данных из задания EXPIM"
              className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[#D8D3C7] bg-transparent px-3 py-2 text-xs font-semibold text-[#5C636E] hover:bg-white hover:text-[#14181D]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сброс
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="border-t border-[#E8E4DA] bg-[#EFECE4]/60">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold uppercase tracking-wider text-[#5C636E]">Период:</span>
              <input
                type="date"
                aria-label="Дата начала периода"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="num rounded border border-[#D8D3C7] bg-white px-2.5 py-1 text-xs focus:border-[#14181D] focus:outline-none"
              />
              <span className="text-[#5C636E]">—</span>
              <input
                type="date"
                aria-label="Дата окончания периода"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="num rounded border border-[#D8D3C7] bg-white px-2.5 py-1 text-xs focus:border-[#14181D] focus:outline-none"
              />
              <div className="ml-1 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyPreset("", "")}
                  className={`btn-press rounded px-2 py-1 font-semibold ${
                    !dateFrom && !dateTo
                      ? "bg-[#14181D] text-white"
                      : "text-[#5C636E] hover:bg-white"
                  }`}
                >
                  Весь период
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("2025-12-01", "2025-12-05")}
                  className={`btn-press num rounded px-2 py-1 font-semibold ${
                    dateFrom === "2025-12-01" && dateTo === "2025-12-05"
                      ? "bg-[#14181D] text-white"
                      : "text-[#5C636E] hover:bg-white"
                  }`}
                >
                  01.12–05.12
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("2025-12-06", "2025-12-07")}
                  className={`btn-press num rounded px-2 py-1 font-semibold ${
                    dateFrom === "2025-12-06" && dateTo === "2025-12-07"
                      ? "bg-[#14181D] text-white"
                      : "text-[#5C636E] hover:bg-white"
                  }`}
                >
                  06.12–07.12
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold uppercase tracking-wider text-[#5C636E]">
                Площадка:
              </span>
              {[
                { code: "all", label: "Все" },
                { code: "ozon", label: "Ozon" },
                { code: "wb", label: "Wildberries" },
              ].map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setMarketplace(item.code)}
                  className={`btn-press rounded px-2.5 py-1 font-semibold ${
                    marketplace === item.code
                      ? "bg-[#14181D] text-white"
                      : "text-[#5C636E] hover:bg-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1360px] space-y-6 px-6 py-6">
        {error && (
          <div className="rounded-md border border-[#F0C6BE] bg-[#FBECE8] px-4 py-3 text-sm text-[#992F1C]">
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
            {/* 1. Asymmetric Executive P&L Strip */}
            <section className="reveal-section overflow-hidden rounded-lg border border-[#E3DFD5] bg-white">
              <div className="grid grid-cols-1 divide-y divide-[#E3DFD5] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Hero Net Profit */}
                <button
                  type="button"
                  onClick={() => setDrilldown({ kind: "metric", metric: "net_profit" })}
                  className="group flex flex-col justify-between bg-[#FAF9F5] p-6 text-left transition-colors duration-150 hover:bg-[#F3F1E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#14181D] lg:col-span-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5C636E]">
                      Чистая прибыль
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#0F6B4A] opacity-80 group-hover:opacity-100">
                      Детализация <ChevronRight className="row-hover-chevron h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-3">
                    <span
                      className={`num whitespace-nowrap text-4xl font-semibold tracking-tight ${
                        s.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
                      }`}
                    >
                      {formatRub(s.net_profit)}
                    </span>
                    <span
                      className={`num whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${
                        s.net_profit >= 0
                          ? "bg-[#E8F5EF] text-[#0F6B4A]"
                          : "bg-[#FBECE8] text-[#B5402B]"
                      }`}
                    >
                      маржа {formatPct(s.margin_pct)}
                    </span>
                  </div>
                  {/* Proportional Revenue-to-Profit Bridge */}
                  <div className="mt-4 space-y-2 border-t border-[#E8E4DA] pt-3">
                    <div
                      className="flex h-2 w-full overflow-hidden rounded-full bg-[#E8E4DA]"
                      title={`Структура выручки: FIFO ${formatPct(cogsPct)} · Расходы МП ${formatPct(
                        expPct
                      )} · Прибыль ${formatPct(profitPct)}`}
                    >
                      <div style={{ width: `${cogsPct}%` }} className="bg-[#4B5563]" />
                      <div style={{ width: `${expPct}%` }} className="bg-[#B5402B]" />
                      <div style={{ width: `${profitPct}%` }} className="bg-[#0F6B4A]" />
                    </div>
                    <div className="num flex flex-wrap items-center justify-between gap-x-2 text-[11px] text-[#5C636E]">
                      <span>
                        {formatRub(s.revenue)} − {formatRub(s.cogs)} − {formatRub(s.expenses_total)}
                      </span>
                      <span className="text-[10px] text-[#7A818C]">FIFO · МП · Прибыль</span>
                    </div>
                  </div>
                </button>

                {/* Supporting 4 KPI columns */}
                <div className="grid grid-cols-2 divide-x divide-y divide-[#E3DFD5] sm:grid-cols-4 sm:divide-y-0 lg:col-span-8">
                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "revenue" })}
                    className="group flex flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#14181D]"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
                      Выручка
                    </span>
                    <div className="num mt-3 whitespace-nowrap text-2xl font-semibold text-[#14181D]">
                      {formatRub(s.revenue)}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#5C636E]">
                      <span className="num">{s.units_sold} шт. продано</span>
                      <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "cogs" })}
                    className="group flex flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#14181D]"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
                      Себестоимость FIFO
                    </span>
                    <div className="num mt-3 whitespace-nowrap text-2xl font-semibold text-[#14181D]">
                      {formatRub(s.cogs)}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#5C636E]">
                      <span className="num">
                        {s.revenue > 0 ? formatPct((s.cogs / s.revenue) * 100) : "0,0%"} от выручки
                      </span>
                      <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "expenses" })}
                    className="group flex flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#14181D]"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
                      Расходы МП
                    </span>
                    <div className="num mt-3 whitespace-nowrap text-2xl font-semibold text-[#B5402B]">
                      {formatRub(s.expenses_total)}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#5C636E]">
                      <span className="num">
                        {s.revenue > 0 ? formatPct((s.expenses_total / s.revenue) * 100) : "0,0%"}{" "}
                        от выручки
                      </span>
                      <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrilldown({ kind: "metric", metric: "inventory" })}
                    className="group flex flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#14181D]"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#5C636E]">
                      Деньги в остатках
                    </span>
                    <div className="num mt-3 whitespace-nowrap text-2xl font-semibold text-[#2C4D75]">
                      {formatRub(s.inventory_value)}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#5C636E]">
                      <span className="num">
                        {s.inventory_qty} шт. на{" "}
                        {dateTo ? formatShortDate(dateTo) : "конец периода"}
                      </span>
                      <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                    </div>
                  </button>
                </div>
              </div>

              {/* Executive Morning Briefing Strip */}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-[#E3DFD5] bg-[#FAF9F5] px-6 py-2.5 text-xs text-[#5C636E]">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  {topProduct && (
                    <span>
                      Лидер прибыли:{" "}
                      <strong className="font-bold text-[#14181D]">
                        {topProduct.product_name}
                      </strong>{" "}
                      <span
                        className={`num ${
                          topProduct.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
                        }`}
                      >
                        ({formatRub(topProduct.net_profit)} · {formatPct(topProduct.margin_pct)})
                      </span>
                    </span>
                  )}
                  {topExpense && topExpense.amount > 0 && (
                    <span>
                      Главная статья расходов:{" "}
                      <strong className="font-bold text-[#14181D]">{topExpense.label}</strong>{" "}
                      <span className="num text-[#B5402B]">
                        ({formatPct(topExpense.share_pct)} · {formatRub(topExpense.amount)})
                      </span>
                    </span>
                  )}
                </div>
                <span className="num text-[11px] text-[#5C636E]">
                  Нажмите на любую цифру или строку для расшифровки
                </span>
              </div>
            </section>

            {/* 2. Analytical 2-Column Grid */}
            <section className="reveal-section reveal-delay-1 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column (7 cols): Products & Marketplaces */}
              <div className="space-y-6 lg:col-span-7">
                {/* Product Profitability */}
                <div className="rounded-lg border border-[#E3DFD5] bg-white">
                  <div className="flex items-center justify-between border-b border-[#EFECE4] px-5 py-4">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-[#0F6B4A]" />
                      <h2 className="text-sm font-bold text-[#14181D]">
                        Прибыльность по товарам
                      </h2>
                    </div>
                    <span className="text-xs text-[#5C636E]">
                      Клик по строке → SKU и партии FIFO
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#EFECE4] bg-[#FAF9F5] text-[11px] font-semibold uppercase tracking-wider text-[#5C636E]">
                          <th className="px-5 py-2.5">Товар / Маппинг</th>
                          <th className="px-3 py-2.5 text-right">Продано</th>
                          <th className="px-3 py-2.5 text-right">Выручка</th>
                          <th className="px-3 py-2.5 text-right">FIFO</th>
                          <th className="px-3 py-2.5 text-right">Расходы</th>
                          <th className="px-3 py-2.5 text-right">Прибыль</th>
                          <th className="px-5 py-2.5 text-right">В остатке</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4]">
                        {data.by_product.map((p) => (
                          <tr
                            key={p.product_id}
                            onClick={() =>
                              setDrilldown({ kind: "product", productId: p.product_id })
                            }
                            className="group cursor-pointer transition-colors duration-150 hover:bg-[#FAF9F5]"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#14181D]">{p.product_name}</span>
                                <span className="num text-[10px] text-[#7A818C]">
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
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right font-medium">
                              {formatRub(p.revenue)}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right text-[#5C636E]">
                              {formatRub(p.cogs)}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right text-[#B5402B]">
                              {formatRub(p.expenses_total)}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right">
                              <div
                                className={`font-bold ${
                                  p.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
                                }`}
                              >
                                {formatRub(p.net_profit)}
                              </div>
                              <div className="text-[11px] text-[#5C636E]">
                                {formatPct(p.margin_pct)}
                              </div>
                            </td>
                            <td className="num whitespace-nowrap px-5 py-3.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <div>
                                  <div className="font-semibold text-[#2C4D75]">
                                    {formatRub(p.inventory_value)}
                                  </div>
                                  <div className="text-[11px] text-[#5C636E]">
                                    {p.inventory_qty} шт
                                  </div>
                                </div>
                                <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Marketplaces Comparison */}
                <div className="rounded-lg border border-[#E3DFD5] bg-white">
                  <div className="flex items-center justify-between border-b border-[#EFECE4] px-5 py-4">
                    <h2 className="text-sm font-bold text-[#14181D]">
                      Сравнение маркетплейсов (Ozon vs Wildberries)
                    </h2>
                    <span className="text-xs text-[#5C636E]">
                      Выручка, нагрузка расходов и маржа
                    </span>
                  </div>
                  <div className="grid grid-cols-1 divide-y divide-[#EFECE4] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    {data.by_marketplace.map((mp) => {
                      const isOzon = mp.marketplace_code === "ozon";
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
                          className="group p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#14181D]"
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex items-center gap-1.5 text-sm font-extrabold ${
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
                            <span className="num inline-flex items-center gap-1 text-xs text-[#5C636E]">
                              доля выручки {formatPct(mp.revenue_share_pct)}
                              <ChevronRight className="row-hover-chevron h-3.5 w-3.5 text-[#9AA0A8]" />
                            </span>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <div className="text-[#5C636E]">Выручка</div>
                              <div className="num mt-0.5 whitespace-nowrap text-base font-bold text-[#14181D]">
                                {formatRub(mp.revenue)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[#5C636E]">Чистая прибыль</div>
                              <div
                                className={`num mt-0.5 whitespace-nowrap text-base font-bold ${
                                  mp.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
                                }`}
                              >
                                {formatRub(mp.net_profit)}{" "}
                                <span className="text-xs font-medium">
                                  ({formatPct(mp.margin_pct)})
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3.5 border-t border-[#EFECE4] pt-3 text-[11px] text-[#5C636E]">
                            <div className="flex justify-between">
                              <span>Расходы МП ({formatPct(mp.expense_ratio_pct)} от выручки)</span>
                              <span className="num whitespace-nowrap font-semibold text-[#B5402B]">
                                {formatRub(mp.expenses_total)}
                              </span>
                            </div>
                            <div className="num mt-1 flex gap-3 text-[10px]">
                              <span>Ком: {formatRub(mp.commission)}</span>
                              <span>Лог: {formatRub(mp.logistics)}</span>
                              <span>Рекл: {formatRub(mp.ads)}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column (5 cols): Expenses Breakdown & FIFO Lots */}
              <div className="space-y-6 lg:col-span-5">
                {/* Expense Structure */}
                <div className="rounded-lg border border-[#E3DFD5] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#14181D]">Где самые высокие расходы</h2>
                    <span className="num whitespace-nowrap text-xs font-bold text-[#B5402B]">
                      {formatRub(s.expenses_total)}
                    </span>
                  </div>

                  {/* Proportional Stacked Bar */}
                  <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#EFECE4]">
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

                  <div className="mt-4 space-y-3">
                    {data.expense_breakdown.map((item) => (
                      <div key={item.category} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm"
                            style={{
                              backgroundColor: EXPENSE_COLORS[item.category] ?? "#5C636E",
                            }}
                          />
                          <span className="font-medium text-[#14181D]">{item.label}</span>
                        </div>
                        <div className="num flex items-center gap-3">
                          <span className="text-[#5C636E]">{formatPct(item.share_pct)}</span>
                          <span className="w-20 whitespace-nowrap text-right font-semibold text-[#14181D]">
                            {formatRub(item.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* FIFO Inventory Batches */}
                <div className="rounded-lg border border-[#E3DFD5] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-[#2C4D75]" />
                      <h2 className="text-sm font-bold text-[#14181D]">
                        Товарные остатки по партиям FIFO
                      </h2>
                    </div>
                    <span className="num whitespace-nowrap text-xs font-bold text-[#2C4D75]">
                      {formatRub(s.inventory_value)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#5C636E]">
                    Показывает, какие закупочные партии списаны, а какие заморожены на складе.
                  </p>

                  <div className="mt-4 space-y-3">
                    {data.inventory_batches.map((b) => {
                      const remainingRatio =
                        b.initial_qty > 0 ? b.remaining_qty / b.initial_qty : 0;
                      const depleted = b.remaining_qty === 0;
                      return (
                        <div
                          key={b.id}
                          className={`rounded-md border px-3.5 py-3 text-xs ${
                            depleted
                              ? "border-[#EFECE4] bg-[#FAF9F5] opacity-70"
                              : "border-[#E3DFD5] bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="font-bold text-[#14181D]">{b.product_name}</span>
                              <span className="num ml-2 text-[#5C636E]">
                                Партия #{b.id} от {formatShortDate(b.purchase_date)}
                              </span>
                            </div>
                            <span
                              className={`num whitespace-nowrap font-bold ${
                                depleted ? "text-[#5C636E]" : "text-[#2C4D75]"
                              }`}
                            >
                              {formatRub(b.remaining_value)}
                            </span>
                          </div>

                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                            <div
                              className="bar-scale h-full w-full rounded-full bg-[#2C4D75]"
                              style={{ transform: `scaleX(${remainingRatio})` }}
                            />
                          </div>

                          <div className="num mt-1.5 flex items-center justify-between text-[11px] text-[#5C636E]">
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

            {/* 3. Operations & Audit Ledger */}
            <section className="reveal-section reveal-delay-2 rounded-lg border border-[#E3DFD5] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3DFD5] px-5 py-3">
                {/* Recipe: Tab indicator with clip-path color transition */}
                <div
                  ref={tabsContainerRef}
                  className="relative inline-flex items-center rounded-md bg-[#F6F5F0] p-1"
                >
                  {(
                    [
                      { id: "sales", label: `Продажи и FIFO (${data.sales.length})`, Icon: Layers },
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
                      className="btn-press inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold text-[#5C636E] hover:text-[#14181D]"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}

                  {/* Clipped active-state duplicate synced in one compositor pass */}
                  <div
                    aria-hidden="true"
                    style={{ clipPath: tabClip }}
                    className="tab-clip-overlay pointer-events-none absolute inset-0 inline-flex items-center bg-[#14181D] p-1 text-white"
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
                        className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="text-xs text-[#5C636E]">
                  {activeTab === "sales" && "Нажмите на продажу для расшифровки партий и формулы"}
                  {activeTab === "purchases" && "Закупочные партии за выбранный период"}
                  {activeTab === "sql" && `Прямой результат запроса ${data.sql_report.path}`}
                </span>
              </div>

              {activeTab === "sales" && (
                <div key="tab-sales" className="tab-panel-enter overflow-x-auto">
                  {data.sales.length === 0 ? (
                    <div className="px-6 py-10 text-center text-sm text-[#5C636E]">
                      За выбранный период продаж нет. Измените фильтр или добавьте новую продажу.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#EFECE4] bg-[#FAF9F5] text-[11px] font-semibold uppercase tracking-wider text-[#5C636E]">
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
                      <tbody className="divide-y divide-[#EFECE4]">
                        {data.sales.map((sale) => (
                          <tr
                            key={sale.id}
                            onClick={() => setDrilldown({ kind: "sale", saleId: sale.id })}
                            className="group cursor-pointer transition-colors duration-150 hover:bg-[#FAF9F5]"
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
                            <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-[#14181D]">
                              {sale.product_name}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right text-[#5C636E]">
                              {sale.qty} × {formatRub(sale.unit_price)}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right font-semibold">
                              {formatRub(sale.revenue)}
                            </td>
                            <td className="px-3 py-3.5">
                              <div className="num whitespace-nowrap font-semibold text-[#14181D]">
                                {formatRub(sale.cogs)}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#5C636E]">
                                {sale.fifo_formula}
                              </div>
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3.5 text-right">
                              <div className="font-semibold text-[#B5402B]">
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
                                      sale.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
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
                        <tr className="border-b border-[#EFECE4] bg-[#FAF9F5] text-[11px] font-semibold uppercase tracking-wider text-[#5C636E]">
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
                      <tbody className="divide-y divide-[#EFECE4]">
                        {data.purchases.map((b) => (
                          <tr key={b.id} className="hover:bg-[#FAF9F5]">
                            <td className="num whitespace-nowrap px-5 py-3 font-semibold text-[#5C636E]">
                              #{b.id}
                            </td>
                            <td className="num whitespace-nowrap px-3 py-3">
                              {formatShortDate(b.purchase_date)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 font-semibold text-[#14181D]">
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
                            <td className="num whitespace-nowrap px-5 py-3 text-right font-semibold text-[#2C4D75]">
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
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#5C636E]">
                      Запрос ({data.sql_report.path})
                    </div>
                    <pre className="num max-h-[420px] overflow-auto rounded-md border border-[#E3DFD5] bg-[#14181D] p-4 text-[11px] leading-relaxed text-[#E9E6DD]">
                      {data.sql_report.sql}
                    </pre>
                  </div>
                  <div className="lg:col-span-6">
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#5C636E]">
                      Результат выполнения ({data.sql_report.rows.length} строк)
                    </div>
                    <div className="overflow-x-auto rounded-md border border-[#E3DFD5]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#EFECE4] bg-[#FAF9F5] text-[11px] font-semibold text-[#5C636E]">
                            <th className="px-3 py-2">МП</th>
                            <th className="px-3 py-2">Товар</th>
                            <th className="px-3 py-2 text-right">Выручка</th>
                            <th className="px-3 py-2 text-right">COGS</th>
                            <th className="px-3 py-2 text-right">Расходы</th>
                            <th className="px-3 py-2 text-right">Прибыль</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFECE4]">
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
                              <td className="num whitespace-nowrap px-3 py-2 text-right text-[#B5402B]">
                                {formatRub(r.expenses_total)}
                              </td>
                              <td
                                className={`num whitespace-nowrap px-3 py-2 text-right font-bold ${
                                  r.net_profit >= 0 ? "text-[#0F6B4A]" : "text-[#B5402B]"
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
            className="toast-shell pointer-events-auto flex items-center gap-3 rounded-lg border border-[#B7DEC9] bg-[#14181D] px-4 py-3 text-xs font-medium text-[#F6F5F0] shadow-xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToastVisible(false)}
              className="ml-1 shrink-0 text-[11px] font-bold text-[#9AA0A8] hover:text-white"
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
