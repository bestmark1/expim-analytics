import { useEffect, useRef, useState } from "react";

const numFmt = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 2,
});

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Цифровой одометр для денежных KPI:
 * - плавно интерполирует значение через requestAnimationFrame (ease-out quart)
 * - даёт короткую 240ms дельта-вспышку при изменении числа
 * - оформляет знак ₽ на 0.56em тише и приглушённым цветом
 */
export function AnimatedRub({
  value,
  className = "",
  currencyClassName = "text-[#5E6676]",
  flashOnChange = true,
  duration = 420,
}: {
  value: number;
  className?: string;
  currencyClassName?: string;
  flashOnChange?: boolean;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const prevRef = useRef(value);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const from = hasMountedRef.current ? prevRef.current : 0;
    const to = value;
    const isInitial = !hasMountedRef.current;
    hasMountedRef.current = true;
    prevRef.current = to;

    if (prefersReducedMotion()) {
      setDisplay(to);
      return;
    }

    if (!isInitial && flashOnChange && Math.abs(to - from) > 0.001) {
      setFlash(to > from ? "up" : "down");
      const flashTimer = window.setTimeout(() => setFlash(null), 260);
      let rafId = 0;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        // ease-out quart
        const eased = 1 - Math.pow(1 - t, 4);
        const current = from + (to - from) * eased;
        setDisplay(t < 1 ? Math.round(current) : to);
        if (t < 1) rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
      return () => {
        window.clearTimeout(flashTimer);
        window.cancelAnimationFrame(rafId);
      };
    }

    // Initial mount smooth roll-up (540ms)
    let rafId = 0;
    const start = performance.now();
    const mountDur = isInitial ? 540 : duration;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / mountDur);
      const eased = 1 - Math.pow(1 - t, 4);
      const current = from + (to - from) * eased;
      setDisplay(t < 1 ? Math.round(current) : to);
      if (t < 1) rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, duration, flashOnChange]);

  const flashClass =
    flash === "up" ? "delta-up" : flash === "down" ? "delta-down" : "";

  return (
    <span className={`tnum inline-flex items-baseline whitespace-nowrap ${className} ${flashClass}`}>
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
