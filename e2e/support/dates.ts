/**
 * Working-day dates relative to today in the organisation's zone (Asia/Colombo), so the suite
 * stays deterministic without pinning a calendar date. Each caller asks for a different week so
 * requests in one run never overlap; every run starts from the reset snapshot anyway.
 */
export function mondayInWeeks(weeks: number): Date {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7 * weeks);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to that week's Monday
  return d;
}

export const iso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}
