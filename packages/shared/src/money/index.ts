const PAISE_PER_RUPEE = 100n;

export function rupeesToPaise(rupees: string | number): bigint {
  const normalized = String(rupees).replace(/,/g, "").trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error(`Invalid rupee amount: ${rupees}`);
  }

  const negative = normalized.startsWith("-");
  const abs = negative ? normalized.slice(1) : normalized;
  const [whole, fraction = ""] = abs.split(".");
  const paddedFraction = `${fraction}00`.slice(0, 2);
  const paise = BigInt(whole) * PAISE_PER_RUPEE + BigInt(paddedFraction || "0");
  return negative ? -paise : paise;
}

export function paiseToRupees(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / PAISE_PER_RUPEE;
  const fraction = abs % PAISE_PER_RUPEE;
  const formatted = `${whole}.${fraction.toString().padStart(2, "0")}`;
  return negative ? `-${formatted}` : formatted;
}

export function formatINR(paise: bigint): string {
  const rupees = paiseToRupees(paise);
  const [whole, fraction] = rupees.replace("-", "").split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = rupees.startsWith("-") ? "-" : "";
  return `${sign}₹${withCommas}.${fraction}`;
}

export function addPaise(a: bigint, b: bigint): bigint {
  return a + b;
}

export function multiplyPaiseByRate(paise: bigint, rate: string): bigint {
  const [whole, fraction = ""] = rate.split(".");
  const scaledRate = BigInt(`${whole}${fraction.padEnd(4, "0").slice(0, 4)}`);
  const divisor = 10000n;
  return (paise * scaledRate) / divisor;
}
