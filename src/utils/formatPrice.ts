export function formatPrice(amount: number | string | undefined | null): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPeso(amount: number | string | undefined | null): string {
  return `₱${formatPrice(amount)}`;
}

export function formatPesoText(text: string): string {
  return text.replace(/₱(\d+(?:\.\d+)?)/g, (_, num) => `₱${formatPrice(num)}`);
}
