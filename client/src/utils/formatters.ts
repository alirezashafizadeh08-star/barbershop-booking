/**
 * Formats a price in Tomans with Persian thousand separators.
 */
export function formatPrice(priceToman: number): string {
  return priceToman.toLocaleString('fa-IR') + ' تومان';
}

/**
 * Formats duration in minutes into a friendly Persian text.
 */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${String(minutes)} دقیقه`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (remainder === 0) return `${String(hours)} ساعت`;
  return `${String(hours)} ساعت و ${String(remainder)} دقیقه`;
}

/**
 * Formats a Gregorian YYYY-MM-DD string into a readable Persian date with weekday.
 */
export function formatPersianDate(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return date.toLocaleDateString('fa-IR-u-ca-persian', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Tehran',
  });
}
