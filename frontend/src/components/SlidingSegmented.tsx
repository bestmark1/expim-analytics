import { useLayoutEffect, useRef, useState } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  mono?: boolean;
}

/**
 * 100% GPU clip-path переключатель по рецепту Эмиля Ковальского:
 * дублирует активный слой и анимирует только clip-path (ноль layout-пересчётов width).
 */
export function SlidingSegmented<T extends string>({
  options,
  value,
  onChange,
  size = "sm",
  ariaLabel,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (val: T) => void;
  size?: "xs" | "sm";
  ariaLabel: string;
}) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [clipPath, setClipPath] = useState("inset(4px 100% 4px 4px round 6px)");

  useLayoutEffect(() => {
    const measure = () => {
      const container = innerRef.current;
      const active = btnRefs.current[value];
      if (!container || !active) return;
      const totalW = container.offsetWidth;
      if (totalW === 0) return;
      const leftPx = active.offsetLeft;
      const rightPx = Math.max(0, totalW - (active.offsetLeft + active.offsetWidth));
      setClipPath(`inset(4px ${rightPx}px 4px ${leftPx}px round 6px)`);
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (innerRef.current) ro.observe(innerRef.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [value, options]);

  const padClass = size === "xs" ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs";

  return (
    <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0F1217]">
      <div
        ref={innerRef}
        role="tablist"
        aria-label={ariaLabel}
        className="relative inline-flex items-center p-1"
      >
        {options.map((opt) => {
          const isActive = opt.value === value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                btnRefs.current[opt.value] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(opt.value)}
              className={`btn-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-semibold text-[#8B94A6] hover:text-[#D1D5DB] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${padClass} ${
                opt.mono ? "tnum" : ""
              }`}
            >
              {opt.icon}
              {opt.label}
            </button>
          );
        })}

        {/* GPU-clipped active copy: background + crisp text transition in one pass */}
        <div
          aria-hidden="true"
          style={{ clipPath }}
          className="clip-pill-layer pointer-events-none absolute inset-0 inline-flex items-center bg-[#232833] p-1 text-[#F4F6FA]"
        >
          {options.map((opt) => (
            <span
              key={opt.value}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-semibold text-[#F4F6FA] ${padClass} ${
                opt.mono ? "tnum" : ""
              }`}
            >
              {opt.icon}
              {opt.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
