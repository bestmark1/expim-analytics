import { useLayoutEffect, useRef, useState } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  mono?: boolean;
}

/**
 * Spring-скользящий переключатель (Shared Layout Indicator):
 * активная пилюля физически перелетает между кнопками по transform + width.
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [slider, setSlider] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const measure = () => {
      const active = btnRefs.current[value];
      if (!active) return;
      setSlider({ left: active.offsetLeft, width: active.offsetWidth, ready: true });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [value, options]);

  const padClass = size === "xs" ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs";

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative inline-flex items-center rounded-lg border border-white/[0.07] bg-[#0B0D11] p-1"
    >
      {/* Sliding anodized pill */}
      <div
        aria-hidden="true"
        className="pill-slider pointer-events-none absolute top-1 bottom-1 left-0 rounded-md bg-[#1C2029]"
        style={{
          width: `${slider.width}px`,
          transform: `translateX(${slider.left}px)`,
          opacity: slider.ready ? 1 : 0,
        }}
      />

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
            className={`btn-press relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-semibold ${padClass} ${
              opt.mono ? "tnum" : ""
            } ${isActive ? "text-[#F5F7FA]" : "text-[#7A8291] hover:text-[#D1D5DB]"}`}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
