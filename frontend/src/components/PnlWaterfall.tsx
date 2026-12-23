import { formatPct, formatRub } from "../format";
import type { DashboardPayload, DrilldownTarget } from "../types";

export type HoverHighlightKey = "revenue" | "cogs" | "commission" | "ads" | "logistics" | "profit" | null;

interface WaterfallStep {
  key: Exclude<HoverHighlightKey, null>;
  label: string;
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
  hoveredKey,
  onHoverKey,
  onSelectMetric,
}: {
  summary: DashboardPayload["summary"];
  hoveredKey: HoverHighlightKey;
  onHoverKey: (key: HoverHighlightKey) => void;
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
      value: revenue,
      startYVal: 0,
      endYVal: revenue,
      color: "#E5E9F0",
      labelColor: "#F5F7FA",
      metric: "revenue",
      isTotal: true,
    },
    {
      key: "cogs",
      label: "FIFO",
      value: -cogs,
      startYVal: revenue,
      endYVal: afterCogs,
      color: "#475161",
      labelColor: "#B3BCCB",
      metric: "cogs",
    },
    {
      key: "commission",
      label: "Комиссия",
      value: -commission,
      startYVal: afterCogs,
      endYVal: afterComm,
      color: "#F43F5E",
      labelColor: "#FB7185",
      metric: "expenses",
    },
    {
      key: "ads",
      label: "Реклама",
      value: -ads,
      startYVal: afterComm,
      endYVal: afterAds,
      color: "#F59E0B",
      labelColor: "#FBBF24",
      metric: "expenses",
    },
    {
      key: "logistics",
      label: "Логистика",
      value: -logistics,
      startYVal: afterAds,
      endYVal: afterLogi,
      color: "#38BDF8",
      labelColor: "#7DD3FC",
      metric: "expenses",
    },
    {
      key: "profit",
      label: "Прибыль",
      value: net_profit,
      startYVal: 0,
      endYVal: net_profit,
      color: net_profit >= 0 ? "#22C55E" : "#F43F5E",
      labelColor: net_profit >= 0 ? "#4ADE80" : "#FB7185",
      metric: "net_profit",
      isTotal: true,
    },
  ];

  const width = 680;
  const height = 242;
  const padTop = 36;
  const padBottom = 42;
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
  const barW = Math.min(72, slotW - 24);

  if (revenue === 0 && cogs === 0 && summary.expenses_total === 0) {
    return (
      <div className="flex h-[242px] items-center justify-center text-xs text-[#6B7280]">
        За выбранный период нет продаж для построения P&L-каскада
      </div>
    );
  }

  const hoveredStep = steps.find((st) => st.key === hoveredKey);

  return (
    <div className="w-full" onMouseLeave={() => onHoverKey(null)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#F5F7FA]">
            Каскад прибыли
          </span>
          <span className="text-xs text-[#6B7280]">от выручки к чистой прибыли</span>
        </div>
        <div className="tnum text-xs text-[#9CA3AF]">
          {hoveredStep ? (
            <span>
              <strong className="font-semibold text-[#F5F7FA]">{hoveredStep.label}:</strong>{" "}
              {hoveredStep.isTotal || hoveredStep.value === 0
                ? formatRub(hoveredStep.value)
                : `−${formatRub(Math.abs(hoveredStep.value))}`}{" "}
              <span className="text-[#6B7280]">
                ({formatPct(revenue > 0 ? (Math.abs(hoveredStep.value) / revenue) * 100 : 0)})
              </span>
            </span>
          ) : (
            <span className="text-[11px] text-[#5E6676]">Наведите или кликните по столбцу</span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="wf-chart h-auto w-full select-none overflow-visible"
        role="img"
        aria-label="Интерактивный каскад формирования чистой прибыли"
      >
        {/* Subtle horizontal reference lines */}
        {[0, 0.5].map((ratio) => (
          <line
            key={ratio}
            x1={padLeft}
            x2={width - padRight}
            y1={padTop + plotHeight * ratio}
            y2={padTop + plotHeight * ratio}
            stroke="rgba(255,255,255,0.04)"
            strokeDasharray="2 4"
          />
        ))}
        {/* Zero baseline */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={zeroY}
          y2={zeroY}
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={1}
        />

        {/* Smoothly morphing dashed connectors */}
        {steps.slice(0, -1).map((step, i) => {
          const x1 = padLeft + i * slotW + (slotW + barW) / 2;
          const x2 = padLeft + (i + 1) * slotW + (slotW - barW) / 2;
          const yConn = yOf(step.endYVal);
          const dimmed = hoveredKey !== null && hoveredKey !== step.key;
          return (
            <line
              key={`conn-${step.key}`}
              x1={x1}
              x2={x2}
              y1={yConn}
              y2={yConn}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={1}
              strokeDasharray="3 3"
              className="wf-connector"
              style={{ opacity: dimmed ? 0.25 : 1 }}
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
          const isHovered = hoveredKey === step.key;
          const isDimmed = hoveredKey !== null && !isHovered;

          const displayVal =
            step.isTotal || step.value === 0
              ? formatRub(step.value)
              : `−${formatRub(Math.abs(step.value))}`;

          return (
            <g
              key={step.key}
              className="cursor-pointer"
              onMouseEnter={() => onHoverKey(step.key)}
              onClick={() => onSelectMetric(step.metric)}
            >
              {/* Value label above bar (morphs vertically with bar) */}
              <text
                x={centerX}
                y={Math.max(14, rectY - 10)}
                textAnchor="middle"
                fill={step.labelColor}
                className="wf-text"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "12px",
                  fontWeight: 600,
                  opacity: isDimmed ? 0.32 : 1,
                }}
              >
                {displayVal}
              </text>

              {/* Main bar — sharp 4px architectural radius, morphs y/height smoothly */}
              <g className="wf-mount" style={{ animationDelay: `${i * 55}ms` }}>
                <rect
                  x={x}
                  y={rectY}
                  width={barW}
                  height={rectH}
                  rx={4}
                  fill={step.color}
                  stroke={isHovered ? "rgba(255,255,255,0.65)" : "transparent"}
                  strokeWidth={1}
                  className="wf-rect"
                  style={{ opacity: isDimmed ? 0.32 : 1 }}
                />
              </g>

              {/* Bottom category label */}
              <text
                x={centerX}
                y={height - 18}
                textAnchor="middle"
                fill={isHovered ? "#F5F7FA" : "#9CA3AF"}
                className="wf-text"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "12px",
                  fontWeight: step.isTotal || isHovered ? 600 : 500,
                  opacity: isDimmed ? 0.45 : 1,
                }}
              >
                {step.label}
              </text>

              {/* Share of revenue micro-label */}
              <text
                x={centerX}
                y={height - 3}
                textAnchor="middle"
                fill="#5E6676"
                className="wf-text"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "11px",
                  opacity: isDimmed ? 0.35 : 1,
                }}
              >
                {step.key === "revenue" ? "100%" : formatPct(shareOfRev)}
              </text>

              {/* Full-column click/hover zone positioned cleanly below visible hit check */}
              <rect
                x={padLeft + i * slotW + 2}
                y={0}
                width={slotW - 4}
                height={height}
                fill="transparent"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
