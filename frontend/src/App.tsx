import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  ArrowRight,
  Database,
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
import { PnlWaterfall, type HoverHighlightKey } from "./components/PnlWaterfall";
import { AnimatedRub } from "./components/AnimatedNumber";
import { SlidingSegmented } from "./components/SlidingSegmented";

type ActiveTab = "sales" | "purchases" | "sql";
type PeriodPreset = "all" | "early" | "late" | "custom";

const EXPENSE_COLORS: Record<string, string> = {
  commission: "#F43F5E",
  ads: "#F59E0B",
  logistics: "#38BDF8",
};

export default function App() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [marketplace, setMarketplace] = useState<"all" | "ozon" | "wb">("all");
  const [reloadTick, setReloadTick] = useState(0);

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("sales");
  const [drawer, setDrawer] = useState<"purchase" | "sale" | null>(null);
  const [drilldown, setDrilldown] = useState<DrilldownTarget | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);

  // Cross-highlighting state shared between P&L Waterfall and Expense Breakdown
  const [hoveredKey, setHoveredKey] = useState<HoverHighlightKey>(null);

  const periodPreset: PeriodPreset = useMemo(() => {
    if (!dateFrom && !dateTo) return "all";
    if (dateFrom === "2025-12-01" && dateTo === "2025-12-05") return "early";
    if (dateFrom === "2025-12-06" && dateTo === "2025-12-07") return "late";
    return "custom";
  }, [dateFrom, dateTo]);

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

  function handlePresetChange(preset: PeriodPreset) {
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (preset === "early") {
      setDateFrom("2025-12-01");
      setDateTo("2025-12-05");
    } else if (preset === "late") {
      setDateFrom("2025-12-06");
      setDateTo("2025-12-07");
    }
  }

  const s = data?.summary;
  const anyOverlayOpen = Boolean(drawer || drilldown);
  const topProfitId = data?.by_product.find((p) => p.units_sold > 0)?.product_id;

  const periodOptions = useMemo(() => {
    const base: { value: PeriodPreset; label: string; mono?: boolean }[] = [
      { value: "all", label: "Весь период" },
      { value: "early", label: "01.12–05.12", mono: true },
      { value: "late", label: "06.12–07.12", mono: true },
    ];
    if (periodPreset === "custom") {
      base.push({ value: "custom", label: "Свой период" });
    }
    return base;
  }, [periodPreset]);

  const marketplaceOptions = useMemo(
    () =>
      [
        { value: "all", label: "Все" },
        { value: "ozon", label: "Ozon" },
        { value: "wb", label: "Wildberries" },
      ] as const,
    []
  );

  const ledgerTabs = useMemo(
    () =>
      [
        {
          value: "sales" as const,
          label: `Продажи и FIFO (${data?.sales.length ?? 0})`,
          icon: <Layers className="h-3.5 w-3.5" />,
        },
        {
          value: "purchases" as const,
          label: `Поступления (${data?.purchases.length ?? 0})`,
          icon: <Database className="h-3.5 w-3.5" />,
        },
        {
          value: "sql" as const,
          label: "SQL-отчёт",
          icon: <Code2 className="h-3.5 w-3.5" />,
        },
      ] as const,
    [data?.sales.length, data?.purchases.length]
  );

  // Compute Ozon / WB channel split percentages for the live split bar
  const ozonShare =
    data?.by_marketplace.find((m) => m.marketplace_code === "ozon")?.revenue_share_pct ?? 0;
  const wbShare =
    data?.by_marketplace.find((m) => m.marketplace_code === "wb")?.revenue_share_pct ?? 0;

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F7FA]">
      <div className="canvas-shell" data-receded={anyOverlayOpen}>
        {/* ===================================================================
            COMPACT 2-LEVEL CARBON HEADER (ZERO BLOAT)
            =================================================================== */}
        <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#08090C]/90 backdrop-blur-md">
          {/* Level 1: Brand + Live Balance Status + Primary Actions */}
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-3.5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.12] bg-[#161921] text-xs font-extrabold tracking-tight text-[#F5F7FA]">
                EX
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <h1 className="text-[15px] font-bold tracking-[-0.02em] text-[#F5F7FA]">
                  EXPIM Analytics
                </h1>
                <span className="hidden h-3.5 w-px bg-white/[0.1] sm:inline-block" />
                {s && (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs text-[#9CA3AF]"
                    title={`Общая складская сверка по всем площадкам с начала истории: Закупки ${formatRub(
                      s.purchased_value_to_date
                    )} = COGS ${formatRub(s.cogs_to_date)} + Остатки ${formatRub(
                      s.inventory_value
                    )}`}
                  >
                    <span
                      className={`live-dot h-1.5 w-1.5 rounded-full ${
                        s.balance_check_ok ? "bg-[#22C55E]" : "bg-[#F43F5E]"
                      }`}
                    />
                    {s.balance_check_ok ? "FIFO-баланс подтверждён" : "Расхождение баланса"}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawer("purchase")}
                className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101217] px-3.5 py-1.5 text-xs font-semibold text-[#F5F7FA] hover:border-white/[0.2] hover:bg-[#161921]"
              >
                <Plus className="h-3.5 w-3.5 text-[#9CA3AF]" />
                Поступление
              </button>
              <button
                type="button"
                onClick={() => setDrawer("sale")}
                className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-[#F5F7FA] px-3.5 py-1.5 text-xs font-bold text-[#08090C] hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Продажа
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Вернуть исходный набор данных EXPIM"
                className="btn-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#7A8291] hover:bg-white/[0.05] hover:text-[#F5F7FA]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Сброс
              </button>
            </div>
          </div>

          {/* Level 2: Sliding Period & Marketplace Controls */}
          <div className="border-t border-white/[0.05] bg-[#0B0D11]/80">
            <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-6 py-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <SlidingSegmented
                  ariaLabel="Пресет периода"
                  size="xs"
                  options={periodOptions}
                  value={periodPreset}
                  onChange={handlePresetChange}
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    aria-label="Дата начала периода"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="tnum rounded-md border border-white/[0.08] bg-[#101217] px-2.5 py-1 text-[11px] text-[#D1D5DB] [color-scheme:dark] focus:border-white/25 focus:outline-none"
                  />
                  <span className="text-xs text-[#4B5563]">—</span>
                  <input
                    type="date"
                    aria-label="Дата окончания периода"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="tnum rounded-md border border-white/[0.08] bg-[#101217] px-2.5 py-1 text-[11px] text-[#D1D5DB] [color-scheme:dark] focus:border-white/25 focus:outline-none"
                  />
                </div>
              </div>

              <SlidingSegmented
                ariaLabel="Фильтр по маркетплейсу"
                size="xs"
                options={marketplaceOptions}
                value={marketplace}
                onChange={setMarketplace}
              />
            </div>
          </div>
        </header>

        {/* ===================================================================
            MAIN UNIFIED CARBON CANVAS
            =================================================================== */}
        <main className="mx-auto max-w-[1400px] space-y-6 px-6 py-6">
          {error && (
            <div className="rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-4 py-3 text-sm text-[#FDA4AF]">
              {error}
            </div>
          )}

          {loading && !data ? (
            <div className="py-24 text-center text-sm text-[#7A8291]">
              Загрузка управленческого отчёта...
            </div>
          ) : null}

          {data && s ? (
            <>
              {/* =============================================================
                  TIER 1: HERO NET PROFIT + LIVE MORPHING P&L WATERFALL
                  ============================================================= */}
              <section className="tier-reveal grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left 5 cols: Hero Capital Verdict */}
                <div className="carbon-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#9CA3AF]">
                        Чистая прибыль за период
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrilldown({ kind: "metric", metric: "net_profit" })}
                        className="group inline-flex items-center gap-1 text-xs font-medium text-[#4ADE80] hover:text-[#86EFAC]"
                      >
                        Формула
                        <ArrowRight className="row-arrow h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDrilldown({ kind: "metric", metric: "net_profit" })}
                      className="hero-focus mt-3 block text-left focus-visible:outline-none"
                    >
                      <div className="flex flex-wrap items-baseline gap-3.5">
                        <AnimatedRub
                          value={s.net_profit}
                          className={`text-[3.5rem] font-bold leading-none tracking-[-0.045em] sm:text-[3.75rem] ${
                            s.net_profit >= 0 ? "text-[#F5F7FA]" : "text-[#FB7185]"
                          }`}
                        />
                        <span
                          className={`tnum inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${
                            s.net_profit >= 0
                              ? "bg-[#22C55E]/12 text-[#4ADE80]"
                              : "bg-[#F43F5E]/12 text-[#FB7185]"
                          }`}
                        >
                          {formatPct(s.margin_pct)} маржа
                        </span>
                      </div>
                    </button>
                  </div>

                  {/* Single 4-column hairline metric strip */}
                  <div className="mt-7 grid grid-cols-2 gap-4 border-t border-white/[0.07] pt-5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setDrilldown({ kind: "metric", metric: "revenue" })}
                      onMouseEnter={() => setHoveredKey("revenue")}
                      onMouseLeave={() => setHoveredKey(null)}
                      className="group text-left"
                    >
                      <div className="text-[11px] font-medium text-[#7A8291]">Выручка</div>
                      <div className="mt-1">
                        <AnimatedRub
                          value={s.revenue}
                          className="text-lg font-semibold tracking-[-0.03em] text-[#F5F7FA] group-hover:text-white"
                        />
                      </div>
                      <div className="tnum mt-0.5 text-[11px] text-[#5E6676]">
                        {s.units_sold} шт.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrilldown({ kind: "metric", metric: "cogs" })}
                      onMouseEnter={() => setHoveredKey("cogs")}
                      onMouseLeave={() => setHoveredKey(null)}
                      className="group text-left sm:border-l sm:border-white/[0.06] sm:pl-4 lg:border-l-0 lg:pl-0 xl:border-l xl:pl-4"
                    >
                      <div className="text-[11px] font-medium text-[#7A8291]">FIFO</div>
                      <div className="mt-1">
                        <AnimatedRub
                          value={s.cogs}
                          className="text-lg font-semibold tracking-[-0.03em] text-[#D1D5DB]"
                        />
                      </div>
                      <div className="tnum mt-0.5 text-[11px] text-[#5E6676]">
                        {s.revenue > 0 ? formatPct((s.cogs / s.revenue) * 100) : "0,0%"}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrilldown({ kind: "metric", metric: "expenses" })}
                      onMouseEnter={() => setHoveredKey("commission")}
                      onMouseLeave={() => setHoveredKey(null)}
                      className="group text-left sm:border-l sm:border-white/[0.06] sm:pl-4 lg:border-l-0 lg:pl-0 xl:border-l xl:pl-4"
                    >
                      <div className="text-[11px] font-medium text-[#7A8291]">Расходы МП</div>
                      <div className="mt-1">
                        <AnimatedRub
                          value={s.expenses_total}
                          className="text-lg font-semibold tracking-[-0.03em] text-[#FB7185]"
                          currencyClassName="text-[#FB7185]/60"
                        />
                      </div>
                      <div className="tnum mt-0.5 text-[11px] text-[#5E6676]">
                        {s.revenue > 0 ? formatPct((s.expenses_total / s.revenue) * 100) : "0,0%"}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrilldown({ kind: "metric", metric: "inventory" })}
                      className="group text-left sm:border-l sm:border-white/[0.06] sm:pl-4 lg:border-l-0 lg:pl-0 xl:border-l xl:pl-4"
                    >
                      <div className="text-[11px] font-medium text-[#7A8291]">В остатках</div>
                      <div className="mt-1">
                        <AnimatedRub
                          value={s.inventory_value}
                          className="text-lg font-semibold tracking-[-0.03em] text-[#38BDF8]"
                          currencyClassName="text-[#38BDF8]/60"
                        />
                      </div>
                      <div className="tnum mt-0.5 text-[11px] text-[#5E6676]">
                        {s.inventory_qty} шт.
                      </div>
                    </button>
                  </div>
                </div>

                {/* Right 7 cols: Interactive Morphing P&L Waterfall */}
                <div className="carbon-card rounded-2xl p-6 lg:col-span-7">
                  <PnlWaterfall
                    summary={s}
                    hoveredKey={hoveredKey}
                    onHoverKey={setHoveredKey}
                    onSelectMetric={(metric) => setDrilldown({ kind: "metric", metric })}
                  />
                </div>
              </section>

              {/* =============================================================
                  TIER 2: ASYMMETRIC BENTO 62% / 38% (7 cols / 5 cols)
                  ============================================================= */}
              <section className="tier-reveal tier-delay-1 grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left 7 cols (~60%): Products + Channels */}
                <div className="space-y-5 lg:col-span-7">
                  {/* Product Profitability */}
                  <div className="carbon-card overflow-hidden rounded-2xl">
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
                      <div>
                        <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                          Прибыльность по товарам
                        </h2>
                        <p className="mt-0.5 text-xs text-[#6B7280]">
                          Клик по товару открывает SKU-маппинг и списание партий FIFO
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-white/[0.05] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5E6676]">
                            <th className="px-6 py-3">Товар и SKU</th>
                            <th className="px-3 py-3 text-right">Выручка</th>
                            <th className="px-3 py-3 text-right">FIFO</th>
                            <th className="px-3 py-3 text-right">Расходы</th>
                            <th className="px-3 py-3 text-right">Прибыль</th>
                            <th className="px-6 py-3 text-right">Остаток</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {data.by_product.map((p) => {
                            const marginScale = Math.min(1, Math.max(0, p.margin_pct / 50));
                            const isLeader = p.product_id === topProfitId && p.net_profit > 0;
                            return (
                              <tr
                                key={p.product_id}
                                onClick={() =>
                                  setDrilldown({ kind: "product", productId: p.product_id })
                                }
                                style={
                                  {
                                    "--row-accent": p.net_profit >= 0 ? "#22C55E" : "#F43F5E",
                                  } as React.CSSProperties
                                }
                                className="signal-row group cursor-pointer hover:bg-[#161921]"
                              >
                                <td className="px-6 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-[#F5F7FA]">
                                      {p.product_name}
                                    </span>
                                    {isLeader && (
                                      <span className="rounded bg-[#22C55E]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#4ADE80]">
                                        Лидер
                                      </span>
                                    )}
                                    <span className="code-mono text-[11px] text-[#5E6676]">
                                      {p.internal_sku}
                                    </span>
                                  </div>
                                  <div className="code-mono mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-[#7A8291]">
                                    {p.sku_mappings.map((m) => (
                                      <span
                                        key={`${m.marketplace_code}-${m.external_sku}`}
                                        className="inline-flex items-center gap-1.5"
                                      >
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full ${
                                            m.marketplace_code === "ozon"
                                              ? "bg-[#2F7CF6]"
                                              : "bg-[#E11D84]"
                                          }`}
                                        />
                                        {m.external_sku}
                                      </span>
                                    ))}
                                  </div>
                                </td>
                                <td className="tnum whitespace-nowrap px-3 py-3.5 text-right">
                                  <div className="font-semibold text-[#F5F7FA]">
                                    {formatRub(p.revenue)}
                                  </div>
                                  <div className="text-[11px] text-[#5E6676]">
                                    {p.units_sold} шт
                                  </div>
                                </td>
                                <td className="tnum whitespace-nowrap px-3 py-3.5 text-right text-[#9CA3AF]">
                                  {formatRub(p.cogs)}
                                </td>
                                <td className="tnum whitespace-nowrap px-3 py-3.5 text-right text-[#FB7185]">
                                  {formatRub(p.expenses_total)}
                                </td>
                                <td className="tnum whitespace-nowrap px-3 py-3.5 text-right">
                                  <div
                                    className={`font-bold ${
                                      p.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FB7185]"
                                    }`}
                                  >
                                    {formatRub(p.net_profit)}
                                  </div>
                                  <div className="mt-1 flex items-center justify-end gap-1.5">
                                    <div className="h-1 w-10 overflow-hidden rounded-full bg-[#1D212B]">
                                      <div
                                        className={`bar-scale h-full w-full rounded-full ${
                                          p.net_profit >= 0 ? "bg-[#22C55E]" : "bg-[#F43F5E]"
                                        }`}
                                        style={{ transform: `scaleX(${marginScale})` }}
                                      />
                                    </div>
                                    <span className="text-[11px] text-[#7A8291]">
                                      {formatPct(p.margin_pct)}
                                    </span>
                                  </div>
                                </td>
                                <td className="tnum whitespace-nowrap px-6 py-3.5 text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    <div>
                                      <div className="font-semibold text-[#38BDF8]">
                                        {formatRub(p.inventory_value)}
                                      </div>
                                      <div className="text-[11px] text-[#5E6676]">
                                        {p.inventory_qty} шт
                                      </div>
                                    </div>
                                    <ArrowRight className="row-arrow h-3.5 w-3.5 text-[#4B5563]" />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Channels: Ozon vs Wildberries with Animated Proportional Split Bar */}
                  <div className="carbon-card overflow-hidden rounded-2xl">
                    <div className="border-b border-white/[0.06] px-6 py-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                          Каналы продаж
                        </h2>
                        <span className="tnum text-xs text-[#7A8291]">
                          Ozon {formatPct(ozonShare)} · Wildberries {formatPct(wbShare)}
                        </span>
                      </div>

                      {/* Animated proportional channel share bar */}
                      <div className="mt-3 flex h-2 w-full gap-1 overflow-hidden rounded-full bg-[#1D212B]">
                        <div
                          className="split-morph h-full rounded-l-full bg-[#2F7CF6]"
                          style={{ width: `${ozonShare}%` }}
                          title={`Ozon: ${formatPct(ozonShare)}`}
                        />
                        <div
                          className="split-morph h-full rounded-r-full bg-[#E11D84]"
                          style={{ width: `${wbShare}%` }}
                          title={`Wildberries: ${formatPct(wbShare)}`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 divide-y divide-white/[0.06] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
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
                            className="group p-5 text-left transition-colors duration-150 hover:bg-[#161921] focus-visible:outline-none"
                          >
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    isOzon ? "bg-[#2F7CF6]" : "bg-[#E11D84]"
                                  }`}
                                />
                                {mp.marketplace_name}
                              </span>
                              <span className="tnum inline-flex items-center gap-1 text-xs text-[#7A8291]">
                                {formatPct(mp.revenue_share_pct)}
                                <ArrowRight className="row-arrow h-3.5 w-3.5 text-[#4B5563]" />
                              </span>
                            </div>

                            <div className="mt-4 flex items-baseline justify-between gap-4">
                              <div>
                                <div className="text-[11px] text-[#7A8291]">Выручка</div>
                                <div className="tnum mt-0.5 whitespace-nowrap text-xl font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                                  {formatRub(mp.revenue)}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-[11px] text-[#7A8291]">Чистая прибыль</div>
                                <div
                                  className={`tnum mt-0.5 whitespace-nowrap text-xl font-semibold tracking-[-0.02em] ${
                                    mp.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FB7185]"
                                  }`}
                                >
                                  {formatRub(mp.net_profit)}
                                </div>
                              </div>
                            </div>

                            {/* Channel Unit-Economics Stack Bar */}
                            <div className="mt-4">
                              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#1D212B]">
                                <div
                                  style={{ width: `${mpCogsW}%` }}
                                  className="split-morph bg-[#475161]"
                                />
                                <div
                                  style={{ width: `${mpExpW}%` }}
                                  className="split-morph bg-[#F43F5E]"
                                />
                                <div
                                  style={{ width: `${mpProfitW}%` }}
                                  className="split-morph bg-[#22C55E]"
                                />
                              </div>
                              <div className="tnum mt-2 flex justify-between text-[11px] text-[#7A8291]">
                                <span>Расходы: {formatPct(mp.expense_ratio_pct)}</span>
                                <span
                                  className={`font-semibold ${
                                    mp.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FB7185]"
                                  }`}
                                >
                                  Маржа: {formatPct(mp.margin_pct)}
                                </span>
                              </div>
                            </div>

                            <div className="tnum mt-3 flex justify-between border-t border-white/[0.06] pt-2.5 text-[11px] text-[#5E6676]">
                              <span>Ком {formatRub(mp.commission)}</span>
                              <span>Лог {formatRub(mp.logistics)}</span>
                              <span>Рекл {formatRub(mp.ads)}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right 5 cols (~40%): Expense Breakdown (Cross-Linked!) + FIFO Lots */}
                <div className="space-y-5 lg:col-span-5">
                  {/* Expense Structure — Synchronously Highlights with Waterfall Hover */}
                  <div className="carbon-card rounded-2xl p-6">
                    <div className="flex items-baseline justify-between">
                      <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                        Структура расходов
                      </h2>
                      <AnimatedRub
                        value={s.expenses_total}
                        className="text-base font-semibold text-[#FB7185]"
                        currencyClassName="text-[#FB7185]/60"
                      />
                    </div>

                    <div className="mt-4 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[#1D212B]">
                      {data.expense_breakdown.map((item) => {
                        const active = hoveredKey === item.category;
                        const dimmed =
                          hoveredKey !== null &&
                          ["commission", "ads", "logistics"].includes(hoveredKey) &&
                          !active;
                        return (
                          <div
                            key={item.category}
                            className="split-morph h-full first:rounded-l-full last:rounded-r-full"
                            style={{
                              width: `${item.share_pct}%`,
                              backgroundColor: EXPENSE_COLORS[item.category] ?? "#6B7280",
                              opacity: dimmed ? 0.3 : 1,
                            }}
                          />
                        );
                      })}
                    </div>

                    <div className="mt-4 space-y-1.5">
                      {data.expense_breakdown.map((item) => {
                        const isLinked = hoveredKey === item.category;
                        return (
                          <div
                            key={item.category}
                            onMouseEnter={() => setHoveredKey(item.category)}
                            onMouseLeave={() => setHoveredKey(null)}
                            onClick={() => setDrilldown({ kind: "metric", metric: "expenses" })}
                            className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-sm transition-colors duration-150 ${
                              isLinked
                                ? "bg-[#1C2029] ring-1 ring-white/[0.15]"
                                : "hover:bg-[#161921]"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{
                                  backgroundColor: EXPENSE_COLORS[item.category] ?? "#6B7280",
                                }}
                              />
                              <div>
                                <div className="font-medium text-[#F5F7FA]">{item.label}</div>
                                <div className="tnum text-[11px] text-[#6B7280]">
                                  {formatPct(item.pct_of_revenue)} от выручки
                                </div>
                              </div>
                            </div>
                            <div className="tnum text-right">
                              <div className="whitespace-nowrap font-semibold text-[#F5F7FA]">
                                {formatRub(item.amount)}
                              </div>
                              <div className="text-[11px] text-[#7A8291]">
                                {formatPct(item.share_pct)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* FIFO Inventory Batches */}
                  <div className="carbon-card overflow-hidden rounded-2xl">
                    <div className="border-b border-white/[0.06] px-6 py-4">
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                          Остатки по партиям FIFO
                        </h2>
                        <AnimatedRub
                          value={s.inventory_value}
                          className="text-base font-semibold text-[#38BDF8]"
                          currencyClassName="text-[#38BDF8]/60"
                        />
                      </div>
                      <p className="tnum mt-1 text-[11px] text-[#6B7280]">
                        Сверка склада: {formatRub(s.purchased_value_to_date)} = COGS{" "}
                        {formatRub(s.cogs_to_date)} + остатки {formatRub(s.inventory_value)}
                      </p>
                    </div>

                    <div className="divide-y divide-white/[0.05]">
                      {data.inventory_batches.map((b) => {
                        const remainingRatio =
                          b.initial_qty > 0 ? b.remaining_qty / b.initial_qty : 0;
                        const depleted = b.remaining_qty === 0;
                        return (
                          <div
                            key={b.id}
                            className={`px-6 py-3.5 text-xs ${depleted ? "opacity-50" : ""}`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-[#F5F7FA]">
                                  {b.product_name}
                                </span>
                                <span className="code-mono text-[11px] text-[#6B7280]">
                                  #{String(b.id).padStart(2, "0")} ·{" "}
                                  {formatShortDate(b.purchase_date)}
                                </span>
                              </div>
                              <span
                                className={`tnum whitespace-nowrap text-sm font-semibold ${
                                  depleted ? "text-[#5E6676]" : "text-[#38BDF8]"
                                }`}
                              >
                                {formatRub(b.remaining_value)}
                              </span>
                            </div>

                            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1D212B]">
                              <div
                                className="bar-scale h-full w-full rounded-full bg-[#38BDF8]"
                                style={{ transform: `scaleX(${remainingRatio})` }}
                              />
                            </div>

                            <div className="tnum mt-1.5 flex items-center justify-between text-[11px] text-[#7A8291]">
                              <span>
                                Закупка: {b.initial_qty} шт × {formatRub(b.unit_cost)}
                              </span>
                              <span>
                                {depleted
                                  ? "Списана полностью"
                                  : `Осталось ${b.remaining_qty} из ${b.initial_qty} шт`}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* =============================================================
                  TIER 3: OPERATIONS & SQL AUDIT LEDGER
                  ============================================================= */}
              <section className="tier-reveal tier-delay-2 carbon-card overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-6 py-3.5">
                  <SlidingSegmented
                    ariaLabel="Разделы реестра операций"
                    options={ledgerTabs}
                    value={activeTab}
                    onChange={setActiveTab}
                  />
                  <span className="text-xs text-[#6B7280]">
                    {activeTab === "sales" &&
                      "Нажмите на любую продажу для детализации списанных партий"}
                    {activeTab === "purchases" && "Закупочные партии выбранного периода"}
                    {activeTab === "sql" && `Прямой запрос ${data.sql_report.path}`}
                  </span>
                </div>

                {activeTab === "sales" && (
                  <div key="tab-sales" className="tab-panel-enter overflow-x-auto">
                    {data.sales.length === 0 ? (
                      <div className="px-6 py-12 text-center text-sm text-[#6B7280]">
                        За выбранный период продаж нет. Измените фильтр или добавьте продажу.
                      </div>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-white/[0.05] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5E6676]">
                            <th className="px-6 py-3">Дата</th>
                            <th className="px-4 py-3">Площадка</th>
                            <th className="px-4 py-3">Товар</th>
                            <th className="px-4 py-3 text-right">Выручка</th>
                            <th className="px-4 py-3">Списание FIFO</th>
                            <th className="px-4 py-3 text-right">Расходы МП</th>
                            <th className="px-6 py-3 text-right">Прибыль</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {data.sales.map((sale) => (
                            <tr
                              key={sale.id}
                              onClick={() => setDrilldown({ kind: "sale", saleId: sale.id })}
                              style={
                                {
                                  "--row-accent": sale.net_profit >= 0 ? "#22C55E" : "#F43F5E",
                                } as React.CSSProperties
                              }
                              className="signal-row group cursor-pointer hover:bg-[#161921]"
                            >
                              <td className="tnum whitespace-nowrap px-6 py-3.5 text-xs font-medium text-[#9CA3AF]">
                                {formatShortDate(sale.sale_date)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5">
                                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#D1D5DB]">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      sale.marketplace_code === "ozon"
                                        ? "bg-[#2F7CF6]"
                                        : "bg-[#E11D84]"
                                    }`}
                                  />
                                  {sale.marketplace_name}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#F5F7FA]">
                                {sale.product_name}
                                <span className="tnum ml-2 text-xs font-normal text-[#6B7280]">
                                  {sale.qty} × {formatRub(sale.unit_price)}
                                </span>
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#F5F7FA]">
                                {formatRub(sale.revenue)}
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="tnum whitespace-nowrap font-semibold text-[#D1D5DB]">
                                  {formatRub(sale.cogs)}
                                </div>
                                <div className="code-mono mt-0.5 text-[11px] text-[#6B7280]">
                                  {sale.fifo_formula}
                                </div>
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-right">
                                <div className="font-semibold text-[#FB7185]">
                                  {formatRub(sale.expenses_total)}
                                </div>
                                <div className="code-mono text-[10px] text-[#5E6676]">
                                  {sale.commission}/{sale.logistics}/{sale.ads}
                                </div>
                              </td>
                              <td className="tnum whitespace-nowrap px-6 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <div>
                                    <div
                                      className={`font-bold ${
                                        sale.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FB7185]"
                                      }`}
                                    >
                                      {formatRub(sale.net_profit)}
                                    </div>
                                    <div className="text-[11px] text-[#6B7280]">
                                      {formatPct(sale.margin_pct)}
                                    </div>
                                  </div>
                                  <ArrowRight className="row-arrow h-3.5 w-3.5 text-[#4B5563]" />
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
                      <div className="px-6 py-12 text-center text-sm text-[#6B7280]">
                        Поступлений за выбранный период нет.
                      </div>
                    ) : (
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-white/[0.05] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5E6676]">
                            <th className="px-6 py-3">Партия</th>
                            <th className="px-4 py-3">Дата</th>
                            <th className="px-4 py-3">Товар</th>
                            <th className="px-4 py-3 text-right">Поступило</th>
                            <th className="px-4 py-3 text-right">Цена закупки</th>
                            <th className="px-4 py-3 text-right">Сумма партии</th>
                            <th className="px-4 py-3 text-right">Списано FIFO</th>
                            <th className="px-6 py-3 text-right">Остаток</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {data.purchases.map((b) => (
                            <tr key={b.id} className="transition-colors hover:bg-[#161921]">
                              <td className="code-mono whitespace-nowrap px-6 py-3.5 text-xs text-[#7A8291]">
                                #{String(b.id).padStart(2, "0")}
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-xs text-[#9CA3AF]">
                                {formatShortDate(b.purchase_date)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#F5F7FA]">
                                {b.product_name}
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-right text-[#D1D5DB]">
                                {b.initial_qty} шт
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-right text-[#D1D5DB]">
                                {formatRub(b.unit_cost)}
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#F5F7FA]">
                                {formatRub(b.batch_total_cost)}
                              </td>
                              <td className="tnum whitespace-nowrap px-4 py-3.5 text-right text-[#7A8291]">
                                {b.allocated_qty} шт
                              </td>
                              <td className="tnum whitespace-nowrap px-6 py-3.5 text-right font-semibold text-[#38BDF8]">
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
                    className="tab-panel-enter grid grid-cols-1 gap-6 p-6 lg:grid-cols-12"
                  >
                    <div className="lg:col-span-6">
                      <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A8291]">
                        Запрос ({data.sql_report.path})
                      </div>
                      <pre className="code-mono max-h-[420px] overflow-auto rounded-xl border border-white/[0.08] bg-[#08090C] p-4 text-[11px] leading-relaxed text-[#CBD5E1]">
                        {data.sql_report.sql}
                      </pre>
                    </div>
                    <div className="lg:col-span-6">
                      <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A8291]">
                        Результат выполнения ({data.sql_report.rows.length} строк)
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0B0D11]">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/[0.06] text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5E6676]">
                              <th className="px-3.5 py-2.5">МП</th>
                              <th className="px-3.5 py-2.5">Товар</th>
                              <th className="px-3.5 py-2.5 text-right">Выручка</th>
                              <th className="px-3.5 py-2.5 text-right">COGS</th>
                              <th className="px-3.5 py-2.5 text-right">Расходы</th>
                              <th className="px-3.5 py-2.5 text-right">Прибыль</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {data.sql_report.rows.map((r) => (
                              <tr key={`${r.marketplace_code}-${r.product_id}`}>
                                <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-[#D1D5DB]">
                                  {r.marketplace_name}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-[#F5F7FA]">
                                  {r.product_name}
                                </td>
                                <td className="tnum whitespace-nowrap px-3.5 py-2.5 text-right text-[#F5F7FA]">
                                  {formatRub(r.revenue)}
                                </td>
                                <td className="tnum whitespace-nowrap px-3.5 py-2.5 text-right text-[#9CA3AF]">
                                  {formatRub(r.cogs)}
                                </td>
                                <td className="tnum whitespace-nowrap px-3.5 py-2.5 text-right text-[#FB7185]">
                                  {formatRub(r.expenses_total)}
                                </td>
                                <td
                                  className={`tnum whitespace-nowrap px-3.5 py-2.5 text-right font-bold ${
                                    r.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FB7185]"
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
      </div>

      {/* Fixed Sonner-style Toast (zero layout shift) */}
      {toast && (
        <div className="pointer-events-none fixed right-5 bottom-5 z-40 max-w-md">
          <div
            role="status"
            data-visible={toastVisible}
            className="toast-shell pointer-events-auto flex items-center gap-3 rounded-xl border border-white/[0.12] bg-[#161921] px-4 py-3 text-xs font-medium text-[#F5F7FA] shadow-2xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToastVisible(false)}
              className="ml-1 shrink-0 text-[11px] font-bold text-[#7A8291] hover:text-white"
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
