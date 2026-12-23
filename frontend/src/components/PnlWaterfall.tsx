import { formatPct, formatRub } from "../format";
import type { DashboardPayload, DrilldownTarget } from "../types";

interface WaterfallStep {
  key: string;
  label: string;
  shortLabel: string;
  value: number;
  startYVal: number;
  endYVal: number;
  color: string;
  labelColor: string;
  metric: Extract<DrilldownTarget, { kind: "metric" }>["metric"];
  isTotal?: boolean;
}

export function PnlWaterfall({
  summary,
  onSelectMetric,
}: {
  summary: DashboardPayload["summary"];
  onSelectMetric: (metric: Extract<DrilldownTarget, { kind: "metric" }>["metric"]) => void;
}) {
  const { revenue, cogs, commission, ads, logistics, net_profit } = summary;

  const afterCogs = revenue - cogs;
  const afterComm = afterCogs - commission;
  const afterAds = afterComm - ads;
  const afterLogi = afterAds - logistics;

  const steps: WaterfallStep[] = [
    {
      key: "revenue",
      label: "Выручка",
      shortLabel: "Выручка",
      value: revenue,
      startYVal: 0,
      endYVal: revenue,
      color: "#EBE7DE",
      labelColor: "#F4F1EA",
      metric: "revenue",
      isTotal: true,
    },
    {
      key: "cogs",
      label: "FIFO",
      shortLabel: "−FIFO",
      value: -cogs,
      startYVal: revenue,
      endYVal: afterCogs,
      color: "#6C7787",
      labelColor: "#B7C0CC",
      metric: "cogs",
    },
    {
      key: "commission",
      label: "Комиссия",
      shortLabel: "−Комиссия",
      value: -commission,
      startYVal: afterCogs,
      endYVal: afterComm,
      color: "#D95D43",
      labelColor: "#F29985",
      metric: "expenses",
    },
    {
      key: "ads",
      label: "Реклама",
      shortLabel: "−Реклама",
      value: -ads,
      startYVal: afterComm,
      endYVal: afterAds,
      color: "#E09132",
      labelColor: "#F2BC79",
      metric: "expenses",
    },
    {
      key: "logistics",
      label: "Логистика",
      shortLabel: "−Логистика",
      value: -logistics,
      startYVal: afterAds,
      endYVal: afterLogi,
      color: "#7089AB",
      labelColor: "#A8BEDB",
      metric: "expenses",
    },
    {
      key: "profit",
      label: "Прибыль",
      shortLabel: "Прибыль",
      value: net_profit,
      startYVal: 0,
      endYVal: net_profit,
      color: net_profit >= 0 ? "#2EB67D" : "#E0523C",
      labelColor: net_profit >= 0 ? "#5EE0A7" : "#F58876",
      metric: "net_profit",
      isTotal: true,
    },
  ];

  // Viewport coordinates for crisp responsive SVG
  const width = 660;
  const height = 228;
  const padTop = 34;
  const padBottom = 38;
  const padLeft = 10;
  const padRight = 10;
  const plotHeight = height - padTop - padBottom;
  const plotWidth = width - padLeft - padRight;

  const allValues = [0, revenue, afterCogs, afterComm, afterAds, afterLogi, net_profit];
  const maxVal = Math.max(...allValues, 100);
  const minVal = Math.min(...allValues, 0);
  const span = Math.max(maxVal - minVal, 1);

  const yOf = (val: number) => padTop + ((maxVal - val) / span) * plotHeight;
  const zeroY = yOf(0);

  const slotW = plotWidth / steps.length;
  const barW = Math.min(72, slotW - 22);

  if (revenue === 0 && cogs === 0 && summary.expenses_total === 0) {
    return (
      <div className="flex h-[228px] items-center justify-center rounded-md border border-[#232830] bg-[#14181D] text-xs text-[#88919E]">
        За выбранный период нет продаж для построения P&L-каскада
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A93A0]">
          Каскад прибыли · Куда уходит выручка
        </span>
        <span className="num text-[11px] text-[#6E7785]">Клик по столбцу → детализация</span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="wf-chart h-auto w-full select-none overflow-visible"
        role="img"
        aria-label="Каскад формирования чистой прибыли из выручки, себестоимости FIFO и расходов маркетплейсов"
      >
        {/* Subtle horizontal reference grid */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={padTop}
          y2={padTop}
          stroke="#1E232B"
          strokeDasharray="2 4"
        />
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={padTop + plotHeight * 0.5}
          y2={padTop + plotHeight * 0.5}
          stroke="#1E232B"
          strokeDasharray="2 4"
        />
        {/* Zero baseline */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={zeroY}
          y2={zeroY}
          stroke="#353D49"
          strokeWidth={1}
        />

        {/* Dashed connectors between running totals */}
        {steps.slice(0, -1).map((step, i) => {
          const x1 = padLeft + i * slotW + (slotW + barW) / 2;
          const x2 = padLeft + (i + 1) * slotW + (slotW - barW) / 2;
          const yConn = yOf(step.endYVal);
          return (
            <line
              key={`conn-${step.key}`}
              x1={x1}
              x2={x2}
              y1={yConn}
              y2={yConn}
              stroke="#3B4350"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Bars */}
        {steps.map((step, i) => {
          const x = padLeft + i * slotW + (slotW - barW) / 2;
          const y1 = yOf(step.startYVal);
          const y2 = yOf(step.endYVal);
          const rectY = Math.min(y1, y2);
          const rectH = Math.max(Math.abs(y2 - y1), step.value === 0 ? 2 : 7);
          const centerX = x + barW / 2;
          const shareOfRev = revenue > 0 ? (Math.abs(step.value) / revenue) * 100 : 0;

          const displayVal =
            step.isTotal || step.value === 0
              ? formatRub(step.value)
              : `−${formatRub(Math.abs(step.value))}`;

          return (
            <g
              key={step.key}
              className="wf-bar-group cursor-pointer"
              onClick={() => onSelectMetric(step.metric)}
            >
              <title>
                {step.label}: {displayVal} ({formatPct(shareOfRev)} от выручки)
              </title>

              {/* Full-column invisible hit target so thin expense bars are effortless to click */}
              <rect
                x={padLeft + i * slotW + 4}
                y={0}
                width={slotW - 8}
                height={height}
                fill="transparent"
              />

              {/* Value label above bar */}
              <text
                x={centerX}
                y={Math.max(13, rectY - 8)}
                textAnchor="middle"
                fill={step.labelColor}
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  fontWeight: 600,
                }}
              >
                {displayVal}
              </text>

              {/* Main bar */}
              <rect
                x={x}
                y={rectY}
                width={barW}
                height={rectH}
                rx={3}
                fill={step.color}
                className="wf-bar"
                style={{ animationDelay: `${i * 35}ms` }}
              />

              {/* Bottom X-axis label */}
              <text
                x={centerX}
                y={height - 16}
                textAnchor="middle"
                fill="#C7CDD6"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "11px",
                  fontWeight: step.isTotal ? 700 : 500,
                }}
              >
                {step.label}
              </text>

              {/* Percentage of revenue micro-label */}
              <text
                x={centerX}
                y={height - 2}
                textAnchor="middle"
                fill="#737D8C"
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "10px",
                }}
              >
                {step.key === "revenue" ? "100%" : formatPct(shareOfRev)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
