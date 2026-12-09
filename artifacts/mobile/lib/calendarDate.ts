/** Date-only helpers avoid timezone conversion when editing stored YYYY-MM-DD values. */
export function validCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function calendarMonthDays(year: number, month: number): (string | null)[] {
  const first = new Date(0); first.setUTCFullYear(year, month, 1); first.setUTCHours(12, 0, 0, 0);
  const last = new Date(first); last.setUTCMonth(month + 1, 0);
  const count = last.getUTCDate();
  return Array.from({ length: 42 }, (_, i) => {
    const day = i - first.getUTCDay() + 1;
    return day < 1 || day > count ? null : `${year.toString().padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  });
}
export function calendarDateAllowed(value: string, min?: string, max?: string) {
  return validCalendarDate(value) && (!min || value >= min) && (!max || value <= max);
}
