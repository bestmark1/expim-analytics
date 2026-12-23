import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  ArrowRight,
  Database,
  Layers,
  Code2,
  BarChart3,
  Network,
  Compass,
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
import { ArchitectureView } from "./components/ArchitectureView";
import { OperationsView } from "./components/OperationsView";

type PortalSection = "dashboard" | "architecture" | "operations";
type ActiveTab = "sales" | "purchases" | "sql";
type PeriodPreset = "all" | "early" | "late" | "custom";

const EXPENSE_COLORS: Record<string, string> = {
  commission: "#F43F5E",
  ads: "#F59E0B",
  logistics: "#38BDF8",
};

interface ToastState {
  id: number;
  text: string;
}

export default function App() {
  const [section, setSection] = useState<PortalSection>("dashboard");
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

  const [toast, setToast] = useState<ToastState | null>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimersRef = useRef<{ hide?: number; clear?: number }>({});

  const [hoveredKey, setHoveredKey] = useState<HoverHighlightKey>(null);

  function showToast(text: string) {
    if (toastTimersRef.current.hide) window.clearTimeout(toastTimersRef.current.hide);
    if (toastTimersRef.current.clear) window.clearTimeout(toastTimersRef.current.clear);
    setToast({ id: Date.now(), text });
  }

  function dismissToast() {
    if (toastTimersRef.current.hide) window.clearTimeout(toastTimersRef.current.hide);
    if (toastTimersRef.current.clear) window.clearTimeout(toastTimersRef.current.clear);
    setToastVisible(false);
    toastTimersRef.current.clear = window.setTimeout(() => setToast(null), 380);
  }

  useEffect(() => {
    if (!toast) {
      setToastVisible(false);
      return;
    }
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setToastVisible(true));
    });
    toastTimersRef.current.hide = window.setTimeout(() => setToastVisible(false), 4000);
    toastTimersRef.current.clear = window.setTimeout(() => setToast(null), 4400);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [toast]);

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

  async function handleReset() {
    setError(null);
    try {
      await resetDataApi();
      setDateFrom("");
      setDateTo("");
      setMarketplace("all");
      setReloadTick((t) => t + 1);
      showToast("Восстановлены исходные тестовые данные EXPIM.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось сбросить данные");
    }
  }

  function handleOperationSuccess(message: string, meta: OperationMeta) {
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
      showToast(
        `${message} Фильтр (${clearedFilters.join(", ")}) сброшен, чтобы показать новую операцию.`
      );
    } else {
      showToast(message);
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

  const portalOptions = useMemo(
    () =>
      [
        {
          value: "dashboard" as const,
          label: "Дашборд",
          icon: <BarChart3 className="h-3.5 w-3.5" />,
        },
        {
          value: "architecture" as const,
          label: "Архитектура и БД",
          icon: <Network className="h-3.5 w-3.5" />,
        },
        {
          value: "operations" as const,
          label: "Эксплуатация",
          icon: <Compass className="h-3.5 w-3.5" />,
        },
      ] as const,
    []
  );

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

  const ozonShare =
    data?.by_marketplace.find((m) => m.marketplace_code === "ozon")?.revenue_share_pct ?? 0;
  const wbShare =
    data?.by_marketplace.find((m) => m.marketplace_code === "wb")?.revenue_share_pct ?? 0;

  return (
    <div className="min-h-screen bg-[#13161C] text-[#F4F6FA]">
      <div className="canvas-shell" data-receded={anyOverlayOpen}>
        {/* ===================================================================
            2-LEVEL GRAPHITE PORTAL HEADER (ALL 3 EXPIM TASKS IN ONE LINK)
            =================================================================== */}
        <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#13161C]/92 backdrop-blur-md">
          {/* Level 1: Brand | 3-Task Portal Switcher | Contextual Actions */}
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-6 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.12] bg-[#232833] text-xs font-extrabold tracking-tight text-[#F4F6FA]">
                EX
              </div>
              <div>
                <h1 className="text-sm font-bold leading-tight tracking-[-0.02em] text-[#F4F6FA]">
                  EXPIM Analytics
                </h1>
                <p className="text-[11px] text-[#8B94A6]">Тестовое задание · Ozon & WB</p>
              </div>
            </div>

            <SlidingSegmented
              ariaLabel="Разделы тестового задания EXPIM"
              options={portalOptions}
              value={section}
              onChange={setSection}
            />

            <div className="flex flex-wrap items-center gap-2">
              {section === "dashboard" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDrawer("purchase")}
                    className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-white/[0.11] bg-[#1B1F27] px-3 py-1.5 text-xs font-semibold text-[#F4F6FA] hover:border-white/[0.22] hover:bg-[#232833] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#8B94A6]" />
                    Поступление
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawer("sale")}
                    className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-[#F4F6FA] px-3.5 py-1.5 text-xs font-bold text-[#13161C] hover:bg-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Продажа
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    title="Сбросить к исходным тестовым данным EXPIM"
                    className="btn-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#8B94A6] hover:bg-[#F43F5E]/12 hover:text-[#FDA4AF] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Сброс
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setSection("dashboard")}
                  className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1B1F27] px-3.5 py-1.5 text-xs font-semibold text-[#F4F6FA] hover:bg-[#232833]"
                >
                  К дашборду
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Level 2: Dashboard Filter Controls (rendered only on Dashboard view) */}
          {section === "dashboard" && (
            <div className="border-t border-white/[0.06] bg-[#101319]/90">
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
                      className="tnum rounded-md border border-white/[0.08] bg-[#0F1217] px-2.5 py-1 text-[11px] text-[#D1D5DB] [color-scheme:dark] focus:border-white/25 focus:outline-none"
                    />
                    <span className="text-xs text-[#7D8698]">—</span>
                    <input
                      type="date"
                      aria-label="Дата окончания периода"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="tnum rounded-md border border-white/[0.08] bg-[#0F1217] px-2.5 py-1 text-[11px] text-[#D1D5DB] [color-scheme:dark] focus:border-white/25 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {s && (
                    <span
                      className="hidden items-center gap-1.5 text-xs text-[#8B94A6] md:inline-flex"
                      title={`Общая складская сверка по всем площадкам с начала истории: Закупки ${formatRub(
                        s.purchased_value_to_date
                      )} = COGS ${formatRub(s.cogs_to_date)} + Остатки ${formatRub(
                        s.inventory_value
                      )}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.balance_check_ok ? "bg-[#22C55E]" : "bg-[#F43F5E]"
                        }`}
                      />
                      {s.balance_check_ok ? "FIFO-баланс подтверждён" : "Расхождение баланса"}
                    </span>
                  )}

                  <SlidingSegmented
                    ariaLabel="Фильтр по маркетплейсу"
                    size="xs"
                    options={marketplaceOptions}
                    value={marketplace}
                    onChange={setMarketplace}
                  />
                </div>
              </div>
            </div>
          )}
        </header>

        {/* ===================================================================
            MAIN PORTAL CONTENT
            =================================================================== */}
        <main className="mx-auto max-w-[1400px] px-6 py-6">
          {section === "architecture" && (
            <div key="view-architecture" className="portal-view-enter">
              <ArchitectureView />
            </div>
          )}

          {section === "operations" && (
            <div key="view-operations" className="portal-view-enter">
              <OperationsView />
            </div>
          )}

          {section === "dashboard" && (
            <div key="view-dashboard" className="portal-view-enter space-y-5">
              {error && (
                <div className="rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-4 py-3 text-sm text-[#FDA4AF]">
                  {error}
                </div>
              )}

              {loading && !data ? (
                <div className="py-24 text-center text-sm text-[#8B94A6]">
                  Загрузка управленческого отчёта...
                </div>
              ) : null}

              {data && s ? (
                <>
                  {/* TIER 1: HERO NET PROFIT + P&L WATERFALL */}
                  <section className="tier-reveal grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="carbon-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[#8B94A6]">
                            Чистая прибыль за период
                          </span>
                          <button
                            type="button"
                            onClick={() => setDrilldown({ kind: "metric", metric: "net_profit" })}
                            className="group inline-flex items-center gap-1 text-xs font-medium text-[#4ADE80] hover:text-[#86EFAC] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#4ADE80]/50"
                          >
                            Формула
                            <ArrowRight className="row-arrow h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDrilldown({ kind: "metric", metric: "net_profit" })}
                          className="card-press mt-2.5 block rounded-lg text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                        >
                          <div className="flex flex-wrap items-baseline gap-3.5">
                            <AnimatedRub
                              value={s.net_profit}
                              className="text-[3.25rem] font-bold leading-none tracking-[-0.045em] sm:text-[3.5rem]"
                              colorClassName={
                                s.net_profit >= 0 ? "text-[#F4F6FA]" : "text-[#FDA4AF]"
                              }
                            />
                            <span
                              className={`tnum inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${
                                s.net_profit >= 0
                                  ? "bg-[#22C55E]/15 text-[#4ADE80]"
                                  : "bg-[#F43F5E]/15 text-[#FDA4AF]"
                              }`}
                            >
                              {formatPct(s.margin_pct)} маржа
                            </span>
                          </div>
                          <p className="tnum mt-2.5 text-xs text-[#8B94A6]">
                            {formatRub(s.revenue)} − {formatRub(s.cogs)} FIFO −{" "}
                            {formatRub(s.expenses_total)} расх. МП
                          </p>
                        </button>
                      </div>

                      {/* 4-column hairline metric strip */}
                      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                        <button
                          type="button"
                          onClick={() => setDrilldown({ kind: "metric", metric: "revenue" })}
                          onPointerEnter={(e) => {
                            if (e.pointerType === "mouse") setHoveredKey("revenue");
                          }}
                          onPointerLeave={() => setHoveredKey(null)}
                          className="card-press group rounded-md text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                        >
                          <div className="text-[11px] font-medium text-[#8B94A6]">Выручка</div>
                          <div className="mt-1">
                            <AnimatedRub
                              value={s.revenue}
                              className="text-lg font-semibold tracking-[-0.03em]"
                              colorClassName="text-[#F4F6FA] group-hover:text-white"
                            />
                          </div>
                          <div className="tnum mt-0.5 text-[11px] text-[#7D8698]">
                            {s.units_sold} шт.
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDrilldown({ kind: "metric", metric: "cogs" })}
                          onPointerEnter={(e) => {
                            if (e.pointerType === "mouse") setHoveredKey("cogs");
                          }}
                          onPointerLeave={() => setHoveredKey(null)}
                          className="card-press group rounded-md text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 sm:border-l sm:border-white/[0.07] sm:pl-4 lg:border-l-0 lg:pl-0 xl:border-l xl:pl-4"
                        >
                          <div className="text-[11px] font-medium text-[#8B94A6]">FIFO</div>
                          <div className="mt-1">
                            <AnimatedRub
                              value={s.cogs}
                              className="text-lg font-semibold tracking-[-0.03em]"
                              colorClassName="text-[#CBD5E1]"
                            />
                          </div>
                          <div className="tnum mt-0.5 text-[11px] text-[#7D8698]">
                            {s.revenue > 0 ? formatPct((s.cogs / s.revenue) * 100) : "0,0%"}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDrilldown({ kind: "metric", metric: "expenses" })}
                          onPointerEnter={(e) => {
                            if (e.pointerType === "mouse") setHoveredKey("commission");
                          }}
                          onPointerLeave={() => setHoveredKey(null)}
                          className="card-press group rounded-md text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 sm:border-l sm:border-white/[0.07] sm:pl-4 lg:border-l-0 lg:pl-0 xl:border-l xl:pl-4"
                        >
                          <div className="text-[11px] font-medium text-[#8B94A6]">Расходы МП</div>
                          <div className="mt-1">
                            <AnimatedRub
                              value={s.expenses_total}
                              className="text-lg font-semibold tracking-[-0.03em]"
                              colorClassName="text-[#FDA4AF]"
                              currencyClassName="text-[#FDA4AF]/65"
                            />
                          </div>
                          <div className="tnum mt-0.5 text-[11px] text-[#7D8698]">
                            {s.revenue > 0
                              ? formatPct((s.expenses_total / s.revenue) * 100)
                              : "0,0%"}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDrilldown({ kind: "metric", metric: "inventory" })}
                          className="card-press group rounded-md text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 sm:border-l sm:border-white/[0.07] sm:pl-4 lg:border-l-0 lg:pl-0 xl:border-l xl:pl-4"
                        >
                          <div className="text-[11px] font-medium text-[#8B94A6]">В остатках</div>
                          <div className="mt-1">
                            <AnimatedRub
                              value={s.inventory_value}
                              className="text-lg font-semibold tracking-[-0.03em]"
                              colorClassName="text-[#38BDF8]"
                              currencyClassName="text-[#38BDF8]/65"
                            />
                          </div>
                          <div className="tnum mt-0.5 text-[11px] text-[#7D8698]">
                            {s.inventory_qty} шт.
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className="carbon-card rounded-2xl p-6 lg:col-span-7">
                      <PnlWaterfall
                        summary={s}
                        hoveredKey={hoveredKey}
                        onHoverKey={setHoveredKey}
                        onSelectMetric={(metric) => setDrilldown({ kind: "metric", metric })}
                      />
                    </div>
                  </section>

                  {/* TIER 2: ASYMMETRIC BENTO 60% / 40% */}
                  <section className="tier-reveal tier-delay-1 grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Left 7 cols: Products + Channels */}
                    <div className="space-y-5 lg:col-span-7">
                      <div className="carbon-card overflow-hidden rounded-2xl">
                        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
                          <div>
                            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F4F6FA]">
                              Прибыльность по товарам
                            </h2>
                            <p className="mt-0.5 text-xs text-[#8B94A6]">
                              Клик по товару открывает SKU-маппинг и списание партий FIFO
                            </p>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7D8698]">
                                <th className="px-6 py-3">Товар и SKU</th>
                                <th className="px-3 py-3 text-right">Выручка</th>
                                <th className="px-3 py-3 text-right">FIFO</th>
                                <th className="px-3 py-3 text-right">Расходы</th>
                                <th className="px-3 py-3 text-right">Прибыль</th>
                                <th className="px-6 py-3 text-right">Остаток</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06]">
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
                                    className="signal-row group cursor-pointer hover:bg-[#232833]"
                                  >
                                    <td className="px-6 py-3.5">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-[#F4F6FA]">
                                          {p.product_name}
                                        </span>
                                        {isLeader && (
                                          <span className="rounded bg-[#22C55E]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#4ADE80]">
                                            Лидер
                                          </span>
                                        )}
                                        <span className="code-mono text-[11px] text-[#7D8698]">
                                          {p.internal_sku}
                                        </span>
                                      </div>
                                      <div className="code-mono mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-[#8B94A6]">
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
                                      <div className="font-semibold text-[#F4F6FA]">
                                        {formatRub(p.revenue)}
                                      </div>
                                      <div className="text-[11px] text-[#7D8698]">
                                        {p.units_sold} шт
                                      </div>
                                    </td>
                                    <td className="tnum whitespace-nowrap px-3 py-3.5 text-right text-[#B8C0CE]">
                                      {formatRub(p.cogs)}
                                    </td>
                                    <td className="tnum whitespace-nowrap px-3 py-3.5 text-right text-[#FDA4AF]">
                                      {formatRub(p.expenses_total)}
                                    </td>
                                    <td className="tnum whitespace-nowrap px-3 py-3.5 text-right">
                                      <div
                                        className={`font-bold ${
                                          p.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"
                                        }`}
                                      >
                                        {formatRub(p.net_profit)}
                                      </div>
                                      <div className="mt-1 flex items-center justify-end gap-1.5">
                                        <div className="h-1 w-10 overflow-hidden rounded-full bg-[#2A303E]">
                                          <div
                                            className={`bar-scale h-full w-full rounded-full ${
                                              p.net_profit >= 0 ? "bg-[#22C55E]" : "bg-[#F43F5E]"
                                            }`}
                                            style={{ transform: `scaleX(${marginScale})` }}
                                          />
                                        </div>
                                        <span className="text-[11px] text-[#8B94A6]">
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
                                          <div className="text-[11px] text-[#7D8698]">
                                            {p.inventory_qty} шт
                                          </div>
                                        </div>
                                        <ArrowRight className="row-arrow h-3.5 w-3.5 text-[#7D8698]" />
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Channels: Ozon vs Wildberries (GPU clip-path split bar) */}
                      <div className="carbon-card overflow-hidden rounded-2xl">
                        <div className="border-b border-white/[0.07] px-6 py-4">
                          <div className="flex items-center justify-between">
                            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F4F6FA]">
                              Каналы продаж
                            </h2>
                            <span className="tnum text-xs text-[#8B94A6]">
                              Ozon {formatPct(ozonShare)} · Wildberries {formatPct(wbShare)}
                            </span>
                          </div>

                          {/* GPU-composited proportional split bar (scaleX, zero width reflow) */}
                          <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2A303E]">
                            <div
                              className="bar-scale absolute inset-0 rounded-full bg-[#E11D84]"
                              style={{ transform: `scaleX(${(ozonShare + wbShare) / 100})` }}
                            />
                            <div
                              className="bar-scale absolute inset-0 rounded-l-full bg-[#2F7CF6]"
                              style={{ transform: `scaleX(${ozonShare / 100})` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 divide-y divide-white/[0.07] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                          {data.by_marketplace.map((mp) => {
                            const isOzon = mp.marketplace_code === "ozon";
                            const denom = Math.max(
                              mp.revenue,
                              mp.cogs + mp.expenses_total + Math.max(0, mp.net_profit),
                              1
                            );
                            const cogsStop = mp.cogs / denom;
                            const expStop = (mp.cogs + mp.expenses_total) / denom;
                            const totalStop =
                              (mp.cogs + mp.expenses_total + Math.max(0, mp.net_profit)) / denom;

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
                                className="card-press group p-5 text-left hover:bg-[#232833] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/30"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#F4F6FA]">
                                    <span
                                      className={`h-2 w-2 rounded-full ${
                                        isOzon ? "bg-[#2F7CF6]" : "bg-[#E11D84]"
                                      }`}
                                    />
                                    {mp.marketplace_name}
                                  </span>
                                  <span className="tnum inline-flex items-center gap-1 text-xs text-[#8B94A6]">
                                    {formatPct(mp.revenue_share_pct)}
                                    <ArrowRight className="row-arrow h-3.5 w-3.5 text-[#7D8698]" />
                                  </span>
                                </div>

                                <div className="mt-4 flex items-baseline justify-between gap-4">
                                  <div>
                                    <div className="text-[11px] text-[#8B94A6]">Выручка</div>
                                    <div className="tnum mt-0.5 whitespace-nowrap text-xl font-semibold tracking-[-0.02em] text-[#F4F6FA]">
                                      {formatRub(mp.revenue)}
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <div className="text-[11px] text-[#8B94A6]">Чистая прибыль</div>
                                    <div
                                      className={`tnum mt-0.5 whitespace-nowrap text-xl font-semibold tracking-[-0.02em] ${
                                        mp.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"
                                      }`}
                                    >
                                      {formatRub(mp.net_profit)}
                                    </div>
                                  </div>
                                </div>

                                {/* GPU scaleX stacked bar */}
                                <div className="mt-4">
                                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#2A303E]">
                                    <div
                                      className="bar-scale absolute inset-0 rounded-full bg-[#22C55E]"
                                      style={{ transform: `scaleX(${totalStop})` }}
                                    />
                                    <div
                                      className="bar-scale absolute inset-0 bg-[#F43F5E]"
                                      style={{ transform: `scaleX(${expStop})` }}
                                    />
                                    <div
                                      className="bar-scale absolute inset-0 bg-[#64748B]"
                                      style={{ transform: `scaleX(${cogsStop})` }}
                                    />
                                  </div>
                                  <div className="tnum mt-2 flex justify-between text-[11px] text-[#8B94A6]">
                                    <span>Расходы: {formatPct(mp.expense_ratio_pct)}</span>
                                    <span
                                      className={`font-semibold ${
                                        mp.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"
                                      }`}
                                    >
                                      Маржа: {formatPct(mp.margin_pct)}
                                    </span>
                                  </div>
                                </div>

                                <div className="tnum mt-3 flex justify-between border-t border-white/[0.07] pt-2.5 text-[11px] text-[#7D8698]">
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

                    {/* Right 5 cols: Expense Breakdown + FIFO Lots */}
                    <div className="space-y-5 lg:col-span-5">
                      <div className="carbon-card rounded-2xl p-6">
                        <div className="flex items-baseline justify-between">
                          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F4F6FA]">
                            Структура расходов
                          </h2>
                          <AnimatedRub
                            value={s.expenses_total}
                            className="text-base font-semibold"
                            colorClassName="text-[#FDA4AF]"
                            currencyClassName="text-[#FDA4AF]/65"
                          />
                        </div>

                        {/* GPU cumulative stacked bar for expense shares */}
                        <div className="relative mt-4 h-2 w-full overflow-hidden rounded-full bg-[#2A303E]">
                          {(() => {
                            let cum = 0;
                            const layers = data.expense_breakdown.map((item) => {
                              cum += item.share_pct;
                              return { item, stop: Math.min(1, cum / 100) };
                            });
                            return layers.reverse().map(({ item, stop }) => {
                              const active = hoveredKey === item.category;
                              const dimmed =
                                hoveredKey !== null &&
                                ["commission", "ads", "logistics"].includes(hoveredKey) &&
                                !active;
                              return (
                                <div
                                  key={item.category}
                                  className="bar-scale absolute inset-0 rounded-full"
                                  style={{
                                    transform: `scaleX(${stop})`,
                                    backgroundColor: EXPENSE_COLORS[item.category] ?? "#64748B",
                                    opacity: dimmed ? 0.35 : 1,
                                  }}
                                />
                              );
                            });
                          })()}
                        </div>

                        <div className="mt-4 space-y-1.5">
                          {data.expense_breakdown.map((item) => {
                            const isLinked = hoveredKey === item.category;
                            return (
                              <button
                                key={item.category}
                                type="button"
                                onPointerEnter={(e) => {
                                  if (e.pointerType === "mouse") setHoveredKey(item.category);
                                }}
                                onPointerLeave={() => setHoveredKey(null)}
                                onClick={() => setDrilldown({ kind: "metric", metric: "expenses" })}
                                className={`card-press flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                                  isLinked
                                    ? "bg-[#232833] ring-1 ring-white/[0.16]"
                                    : "hover:bg-[#232833]"
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{
                                      backgroundColor: EXPENSE_COLORS[item.category] ?? "#64748B",
                                    }}
                                  />
                                  <div>
                                    <div className="font-medium text-[#F4F6FA]">{item.label}</div>
                                    <div className="tnum text-[11px] text-[#8B94A6]">
                                      {formatPct(item.pct_of_revenue)} от выручки
                                    </div>
                                  </div>
                                </div>
                                <div className="tnum text-right">
                                  <div className="whitespace-nowrap font-semibold text-[#F4F6FA]">
                                    {formatRub(item.amount)}
                                  </div>
                                  <div className="text-[11px] text-[#8B94A6]">
                                    {formatPct(item.share_pct)}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* FIFO Inventory Batches */}
                      <div className="carbon-card overflow-hidden rounded-2xl">
                        <div className="border-b border-white/[0.07] px-6 py-4">
                          <div className="flex items-baseline justify-between">
                            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F4F6FA]">
                              Остатки по партиям FIFO
                            </h2>
                            <AnimatedRub
                              value={s.inventory_value}
                              className="text-base font-semibold"
                              colorClassName="text-[#38BDF8]"
                              currencyClassName="text-[#38BDF8]/65"
                            />
                          </div>
                          <p className="tnum mt-1 text-[11px] text-[#8B94A6]">
                            Сверка склада: {formatRub(s.purchased_value_to_date)} = COGS{" "}
                            {formatRub(s.cogs_to_date)} + остатки {formatRub(s.inventory_value)}
                          </p>
                        </div>

                        <div className="divide-y divide-white/[0.06]">
                          {data.inventory_batches.map((b) => {
                            const remainingRatio =
                              b.initial_qty > 0 ? b.remaining_qty / b.initial_qty : 0;
                            const depleted = b.remaining_qty === 0;
                            return (
                              <div key={b.id} className="px-6 py-3.5 text-xs">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`text-sm font-semibold ${
                                        depleted ? "text-[#8B94A6]" : "text-[#F4F6FA]"
                                      }`}
                                    >
                                      {b.product_name}
                                    </span>
                                    <span className="code-mono text-[11px] text-[#7D8698]">
                                      #{String(b.id).padStart(2, "0")} ·{" "}
                                      {formatShortDate(b.purchase_date)}
                                    </span>
                                    {depleted && (
                                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-[#8B94A6]">
                                        Списана
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`tnum whitespace-nowrap text-sm font-semibold ${
                                      depleted ? "text-[#7D8698]" : "text-[#38BDF8]"
                                    }`}
                                  >
                                    {formatRub(b.remaining_value)}
                                  </span>
                                </div>

                                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2A303E]">
                                  <div
                                    className="bar-scale h-full w-full rounded-full bg-[#38BDF8]"
                                    style={{ transform: `scaleX(${remainingRatio})` }}
                                  />
                                </div>

                                <div className="tnum mt-1.5 flex items-center justify-between text-[11px] text-[#8B94A6]">
                                  <span>
                                    Закупка: {b.initial_qty} шт × {formatRub(b.unit_cost)}
                                  </span>
                                  <span>
                                    {depleted
                                      ? "0 шт в остатке"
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

                  {/* TIER 3: OPERATIONS & SQL AUDIT LEDGER */}
                  <section className="tier-reveal tier-delay-2 carbon-card overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-6 py-3.5">
                      <SlidingSegmented
                        ariaLabel="Разделы реестра операций"
                        options={ledgerTabs}
                        value={activeTab}
                        onChange={setActiveTab}
                      />
                      <span className="text-xs text-[#8B94A6]">
                        {activeTab === "sales" &&
                          "Нажмите на любую продажу для детализации списанных партий"}
                        {activeTab === "purchases" && "Закупочные партии выбранного периода"}
                        {activeTab === "sql" && `Прямой запрос ${data.sql_report.path}`}
                      </span>
                    </div>

                    {activeTab === "sales" && (
                      <div key="tab-sales" className="tab-fade overflow-x-auto">
                        {data.sales.length === 0 ? (
                          <div className="px-6 py-12 text-center text-sm text-[#8B94A6]">
                            За выбранный период продаж нет. Измените фильтр или добавьте продажу.
                          </div>
                        ) : (
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7D8698]">
                                <th className="px-6 py-3">Дата</th>
                                <th className="px-4 py-3">Площадка</th>
                                <th className="px-4 py-3">Товар</th>
                                <th className="px-4 py-3 text-right">Выручка</th>
                                <th className="px-4 py-3">Списание FIFO</th>
                                <th className="px-4 py-3 text-right">Расходы МП</th>
                                <th className="px-6 py-3 text-right">Прибыль</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06]">
                              {data.sales.map((sale) => (
                                <tr
                                  key={sale.id}
                                  onClick={() => setDrilldown({ kind: "sale", saleId: sale.id })}
                                  style={
                                    {
                                      "--row-accent": sale.net_profit >= 0 ? "#22C55E" : "#F43F5E",
                                    } as React.CSSProperties
                                  }
                                  className="signal-row group cursor-pointer hover:bg-[#232833]"
                                >
                                  <td className="tnum whitespace-nowrap px-6 py-3.5 text-xs font-medium text-[#B8C0CE]">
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
                                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#F4F6FA]">
                                    {sale.product_name}
                                    <span className="tnum ml-2 text-xs font-normal text-[#8B94A6]">
                                      {sale.qty} × {formatRub(sale.unit_price)}
                                    </span>
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#F4F6FA]">
                                    {formatRub(sale.revenue)}
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <div className="tnum whitespace-nowrap font-semibold text-[#CBD5E1]">
                                      {formatRub(sale.cogs)}
                                    </div>
                                    <div className="code-mono mt-0.5 text-[11px] text-[#8B94A6]">
                                      {sale.fifo_formula}
                                    </div>
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-right">
                                    <div className="font-semibold text-[#FDA4AF]">
                                      {formatRub(sale.expenses_total)}
                                    </div>
                                    <div className="code-mono text-[10px] text-[#7D8698]">
                                      {sale.commission}/{sale.logistics}/{sale.ads}
                                    </div>
                                  </td>
                                  <td className="tnum whitespace-nowrap px-6 py-3.5 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                      <div>
                                        <div
                                          className={`font-bold ${
                                            sale.net_profit >= 0
                                              ? "text-[#4ADE80]"
                                              : "text-[#FDA4AF]"
                                          }`}
                                        >
                                          {formatRub(sale.net_profit)}
                                        </div>
                                        <div className="text-[11px] text-[#8B94A6]">
                                          {formatPct(sale.margin_pct)}
                                        </div>
                                      </div>
                                      <ArrowRight className="row-arrow h-3.5 w-3.5 text-[#7D8698]" />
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
                      <div key="tab-purchases" className="tab-fade overflow-x-auto">
                        {data.purchases.length === 0 ? (
                          <div className="px-6 py-12 text-center text-sm text-[#8B94A6]">
                            Поступлений за выбранный период нет.
                          </div>
                        ) : (
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7D8698]">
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
                            <tbody className="divide-y divide-white/[0.06]">
                              {data.purchases.map((b) => (
                                <tr key={b.id} className="transition-colors hover:bg-[#232833]">
                                  <td className="code-mono whitespace-nowrap px-6 py-3.5 text-xs text-[#8B94A6]">
                                    #{String(b.id).padStart(2, "0")}
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-xs text-[#B8C0CE]">
                                    {formatShortDate(b.purchase_date)}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#F4F6FA]">
                                    {b.product_name}
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-right text-[#D1D5DB]">
                                    {b.initial_qty} шт
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-right text-[#D1D5DB]">
                                    {formatRub(b.unit_cost)}
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#F4F6FA]">
                                    {formatRub(b.batch_total_cost)}
                                  </td>
                                  <td className="tnum whitespace-nowrap px-4 py-3.5 text-right text-[#8B94A6]">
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
                        className="tab-fade grid grid-cols-1 gap-6 p-6 lg:grid-cols-12"
                      >
                        <div className="lg:col-span-6">
                          <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                            Запрос ({data.sql_report.path})
                          </div>
                          <pre className="code-mono max-h-[420px] overflow-auto rounded-xl border border-white/[0.08] bg-[#0F1217] p-4 text-[11px] leading-relaxed text-[#CBD5E1]">
                            {data.sql_report.sql}
                          </pre>
                        </div>
                        <div className="lg:col-span-6">
                          <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8B94A6]">
                            Результат выполнения ({data.sql_report.rows.length} строк)
                          </div>
                          <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0F1217]">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-white/[0.07] text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7D8698]">
                                  <th className="px-3.5 py-2.5">МП</th>
                                  <th className="px-3.5 py-2.5">Товар</th>
                                  <th className="px-3.5 py-2.5 text-right">Выручка</th>
                                  <th className="px-3.5 py-2.5 text-right">COGS</th>
                                  <th className="px-3.5 py-2.5 text-right">Расходы</th>
                                  <th className="px-3.5 py-2.5 text-right">Прибыль</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.06]">
                                {data.sql_report.rows.map((r) => (
                                  <tr key={`${r.marketplace_code}-${r.product_id}`}>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-[#D1D5DB]">
                                      {r.marketplace_name}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-[#F4F6FA]">
                                      {r.product_name}
                                    </td>
                                    <td className="tnum whitespace-nowrap px-3.5 py-2.5 text-right text-[#F4F6FA]">
                                      {formatRub(r.revenue)}
                                    </td>
                                    <td className="tnum whitespace-nowrap px-3.5 py-2.5 text-right text-[#B8C0CE]">
                                      {formatRub(r.cogs)}
                                    </td>
                                    <td className="tnum whitespace-nowrap px-3.5 py-2.5 text-right text-[#FDA4AF]">
                                      {formatRub(r.expenses_total)}
                                    </td>
                                    <td
                                      className={`tnum whitespace-nowrap px-3.5 py-2.5 text-right font-bold ${
                                        r.net_profit >= 0 ? "text-[#4ADE80]" : "text-[#FDA4AF]"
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
            </div>
          )}
        </main>
      </div>

      {/* Fixed Sonner-style Toast (zero layout shift) */}
      {toast && (
        <div className="pointer-events-none fixed right-5 bottom-5 z-40 max-w-md overflow-hidden">
          <div
            key={toast.id}
            role="status"
            data-visible={toastVisible}
            className="toast-shell pointer-events-auto flex items-center gap-3 rounded-xl border border-white/[0.14] bg-[#232833] px-4 py-3 text-xs font-medium text-[#F4F6FA] shadow-2xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={dismissToast}
              className="ml-1 shrink-0 text-[11px] font-bold text-[#8B94A6] hover:text-white"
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
