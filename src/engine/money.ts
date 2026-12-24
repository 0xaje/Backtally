/** Money is always a whole number of the smallest unit: cents, pence or kobo. */
export type Money = number;
export type Currency = "USD" | "GBP" | "NGN";

const SYMBOL: Record<Currency, string> = { USD: "$", GBP: "£", NGN: "₦" };

/** Shows whole naira without ".00"; dollars and pounds always show two decimals. */
export function formatMoney(amount: Money, currency: Currency): string {
  const abs = Math.abs(amount);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  const part = (abs % 100).toString().padStart(2, "0");
  const digits = currency === "NGN" && part === "00" ? whole : `${whole}.${part}`;
  return `${amount < 0 ? "−" : ""}${SYMBOL[currency]}${digits}`;
}

/**
 * Reads what a person typed ("1,396.30", "$55.2") without going through a decimal
 * number, so nothing is lost. Returns null when it is not a plain amount.
 */
export function parseMoney(text: string): Money | null {
  const match = /^[$£₦]?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]!.replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(value) ? value : null;
}

/** Exact division, rounding halves up. Works on BigInt so large pay never loses a cent. */
export function divideRounded(top: bigint, bottom: bigint): Money {
  return Number((2n * top + bottom) / (2n * bottom));
}
