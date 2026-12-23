import { formatPct, formatRub } from "../format";
import type { DashboardPayload, DrilldownTarget } from "../types";

export type HoverHighlightKey =
  | "revenue"
  | "cogs"
  | "commission"
  | "ads"
  | "logistics"
  | "profit"
  | null;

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

  // Tuned contrast specifically for #1B1F27 graphite surface (profit emerald is visual hero)
  const steps: WaterfallStep[] = [
    {
      key: "revenue",
      label: "Выручка",
      value: revenue,
      startYVal: 0,
      endYVal: revenue,
      color: "#CBD5E1",
      labelColor: "#F4F6FA",
      metric: "revenue",
      isTotal: true,
    },
    {
      key: "cogs",
      label: "FIFO",
      value: -cogs,
      startYVal: revenue,
      endYVal: afterCogs,
      color: "#64748B",
      labelColor: "#CBD5E1",
      metric: "cogs",
    },
    {
      key: "commission",
      label: "Комиссия",
      value: -commission,
      startYVal: afterCogs,
      endYVal: afterComm,
      color: "#F43F5E",
      labelColor: "#FDA4AF",
      metric: "expenses",
    },
    {
      key: "ads",
      label: "Реклама",
      value: -ads,
      startYVal: afterComm,
      endYVal: afterAds,
      color: "#F59E0B",
      labelColor: "#FCD34D",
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
      labelColor: net_profit >= 0 ? "#4ADE80" : "#FDA4AF",
      metric: "net_profit",
      isTotal: true,
    },
  ];

  // Compact vertical rhythm (212px) eliminates empty vertical void in Hero card
  const width = 680;
  const height = 212;
  const padTop = 30;
  const padBottom = 38;
  const padLeft = 8;
  const padRight = 8;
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
      <div className="flex h-[212px] items-center justify-center text-xs text-[#8B94A6]">
        За выбранный период нет продаж для построения P&L-каскада
      </div>
    );
  }

  const hoveredStep = steps.find((st) => st.key === hoveredKey);

  return (
    <div className="w-full" onPointerLeave={() => onHoverKey(null)}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold tracking-[-0.015em] text-[#F4F6FA]">
            Каскад прибыли
          </span>
          <span className="text-xs text-[#8B94A6]">от выручки к чистой прибыли</span>
        </div>
        <div className="tnum text-xs text-[#B8C0CE]">
          {hoveredStep ? (
            <span>
              <strong className="font-semibold text-[#F4F6FA]">{hoveredStep.label}:</strong>{" "}
              {hoveredStep.isTotal || hoveredStep.value === 0
                ? formatRub(hoveredStep.value)
                : `−${formatRub(Math.abs(hoveredStep.value))}`}{" "}
              <span className="text-[#8B94A6]">
                ({formatPct(revenue > 0 ? (Math.abs(hoveredStep.value) / revenue) * 100 : 0)})
              </span>
            </span>
          ) : (
            <span className="text-[11px] text-[#7D8698]">Клик по столбцу → расшифровка</span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="wf-chart h-auto w-full select-none overflow-visible"
        role="img"
        aria-label="Интерактивный каскад формирования чистой прибыли"
      >
        {[0, 0.5].map((ratio) => (
          <line
            key={ratio}
            x1={padLeft}
            x2={width - padRight}
            y1={padTop + plotHeight * ratio}
            y2={padTop + plotHeight * ratio}
            stroke="rgba(255,255,255,0.05)"
            strokeDasharray="2 4"
          />
        ))}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={zeroY}
          y2={zeroY}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth={1}
        />

        {/* Bridge connectors */}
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
              className="wf-label"
              style={{ opacity: dimmed ? 0.25 : 1 }}
            />
          );
        })}

        {/* Bars (GPU-animated transform via CSS) */}
        {steps.map((step, i) => {
          const x = padLeft + i * slotW + (slotW - barW) / 2;
          const y1 = yOf(step.startYVal);
          const y2 = yOf(step.endYVal);
          const rectY = Math.min(y1, y2);
          const rectH = Math.max(Math.abs(y2 - y1), step.value === 0 ? 2 : 6);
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
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") onHoverKey(step.key);
              }}
              onClick={() => onSelectMetric(step.metric)}
            >
              <text
                x={centerX}
                y={Math.max(13, rectY - 8)}
                textAnchor="middle"
                fill={step.labelColor}
                className="wf-label"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "12px",
                  fontWeight: 600,
                  opacity: isDimmed ? 0.35 : 1,
                }}
              >
                {displayVal}
              </text>

              <rect
                x={x}
                y={rectY}
                width={barW}
                height={rectH}
                rx={3}
                fill={step.color}
                stroke={isHovered ? "rgba(255,255,255,0.7)" : "transparent"}
                strokeWidth={1}
                className="wf-bar-shape"
                style={{ opacity: isDimmed ? 0.35 : 1 }}
              />

              <text
                x={centerX}
                y={height - 17}
                textAnchor="middle"
                fill={isHovered ? "#F4F6FA" : "#B8C0CE"}
                className="wf-label"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "12px",
                  fontWeight: step.isTotal || isHovered ? 600 : 500,
                  opacity: isDimmed ? 0.45 : 1,
                }}
              >
                {step.label}
              </text>

              <text
                x={centerX}
                y={height - 2}
                textAnchor="middle"
                fill="#7D8698"
                className="wf-label"
                style={{
                  fontFamily: "var(--font-sans)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "11px",
                  opacity: isDimmed ? 0.4 : 1,
                }}
              >
                {step.key === "revenue" ? "100%" : formatPct(shareOfRev)}
              </text>

              {/* Full-column pointer target */}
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
