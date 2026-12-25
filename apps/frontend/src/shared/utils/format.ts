const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const rupeesExact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
const amount = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹48,200, or ₹48,200.50 when there are paise. */
export function formatRupees(value: number): string {
  return Number.isInteger(value) ? rupees.format(value) : rupeesExact.format(value);
}

/** 48,200.00, without a symbol, for columns that name it in their heading. */
export function formatAmount(value: number): string {
  return amount.format(value);
}

/** Short form for chart axes: ₹4.8L, ₹1.2Cr. */
export function formatRupeesShort(value: number): string {
  const short = (divisor: number, unit: string) => `₹${Number((value / divisor).toFixed(2))}${unit}`;
  if (Math.abs(value) >= 1_00_00_000) return short(1_00_00_000, "Cr");
  if (Math.abs(value) >= 1_00_000) return short(1_00_000, "L");
  if (Math.abs(value) >= 1_000) return short(1_000, "K");
  return `₹${Math.round(value)}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  // Plain dates are read as local dates, so they never shift by a day.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

/** "Monday", or "Mon" in the short form, for a YYYY-MM-DD date. */
export function weekdayName(date: string, length: "long" | "short" = "long"): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: length });
}

/** "9:05 am" for "09:05". */
export function formatTime(time: string | null): string {
  if (!time) return "—";
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "am" : "pm"}`;
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** Today as YYYY-MM-DD in local time (toISOString would give yesterday before 5:30 am in India). */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
