/** Money is stored as whole paise and sent as rupees. */
export const toRupees = (paise: bigint): number => Number(paise) / 100;
export const toPaise = (rupees: number): bigint => BigInt(Math.round(rupees * 100));

/** A date without a time, as YYYY-MM-DD. */
export const toIsoDate = (date: Date): string => date.toISOString().slice(0, 10);
