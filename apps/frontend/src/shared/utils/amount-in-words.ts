const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen",
  "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const UNITS: [number, string][] = [[1_00_00_000, "Crore"], [1_00_000, "Lakh"], [1_000, "Thousand"], [100, "Hundred"]];

function words(n: number): string {
  for (const [size, name] of UNITS) {
    if (n >= size) return `${words(Math.floor(n / size))} ${name} ${words(n % size)}`.trim();
  }
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
}

/** 1,25,400.50 → "Rupees One Lakh Twenty Five Thousand Four Hundred and Fifty Paise Only". */
export function amountInWords(rupees: number): string {
  const paise = Math.round(Math.abs(rupees) * 100);
  const whole = `${rupees < 0 && paise > 0 ? "Minus " : ""}Rupees ${words(Math.floor(paise / 100)) || "Zero"}`;
  return `${whole}${paise % 100 ? ` and ${words(paise % 100)} Paise` : ""} Only`;
}
