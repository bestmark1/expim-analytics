const rubFormatter = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 2,
});

export function formatRub(value: number): string {
  return `${rubFormatter.format(value)} ₽`;
}

export function formatSignedRub(value: number): string {
  if (value > 0) return `+${formatRub(value)}`;
  if (value < 0) return `−${formatRub(Math.abs(value))}`;
  return formatRub(0);
}

export function formatPct(value: number): string {
  return `${value.toFixed(1).replace(".", ",")}%`;
}

export function formatShortDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}`;
}

export function formatFullDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}
