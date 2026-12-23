import { useEffect, useRef, useState } from "react";

const numFmt = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 2,
});

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Прерываемый цифровой счётчик для денежных KPI:
 * - при первой загрузке показывает реальную цифру сразу (без задержки чтения)
 * - при изменении фильтра/данных плавно ретаргетится от liveValueRef.current за 240ms
 * - сохраняет копейки при дробных суммах и даёт мягкую цветовую вспышку дельты
 */
export function AnimatedRub({
  value,
  className = "",
  colorClassName = "text-[#F4F6FA]",
  currencyClassName = "text-[#7D8698]",
  flashOnChange = true,
  duration = 240,
}: {
  value: number;
  className?: string;
  colorClassName?: string;
  currencyClassName?: string;
  flashOnChange?: boolean;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const liveValueRef = useRef(value);
  const targetRef = useRef(value);

  useEffect(() => {
    const from = liveValueRef.current;
    const to = value;
    targetRef.current = to;

    if (Math.abs(to - from) < 0.0001) {
      setDisplay(to);
      return;
    }

    if (prefersReducedMotion()) {
      liveValueRef.current = to;
      setDisplay(to);
      return;
    }

    let flashTimer: number | undefined;
    if (flashOnChange) {
      setFlash(to > from ? "up" : "down");
      flashTimer = window.setTimeout(() => setFlash(null), 260);
    }

    const keepDecimals = !Number.isInteger(from) || !Number.isInteger(to);
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // ease-out cubic-quart deceleration
      const eased = 1 - Math.pow(1 - t, 3);
      const raw = from + (to - from) * eased;
      const next =
        t < 1 ? (keepDecimals ? Math.round(raw * 100) / 100 : Math.round(raw)) : to;
      liveValueRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (flashTimer !== undefined) window.clearTimeout(flashTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, [value, duration, flashOnChange]);

  const activeColor =
    flash === "up"
      ? "text-[#4ADE80]"
      : flash === "down"
        ? "text-[#FB7185]"
        : colorClassName;

  return (
    <span
      className={`tnum kpi-value inline-flex items-baseline whitespace-nowrap ${className} ${activeColor}`}
    >
      <span>{numFmt.format(display)}</span>
      <span
        className={`ml-[0.14em] text-[0.58em] font-medium ${currencyClassName}`}
        aria-hidden="true"
      >
        ₽
      </span>
    </span>
  );
}
