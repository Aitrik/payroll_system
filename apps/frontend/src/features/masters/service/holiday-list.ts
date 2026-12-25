export interface HolidayChoice {
  name: string;
  date: string;
  chosen: boolean;
}

/** A date can only be one holiday, so festivals on the same day become one, such as "Diwali / Govardhan Puja". */
export function chosenHolidays(choices: HolidayChoice[], taken: ReadonlySet<string>): { name: string; date: string }[] {
  const byDate = new Map<string, string[]>();
  for (const { name, date, chosen } of choices) {
    if (chosen && !taken.has(date)) byDate.set(date, [...(byDate.get(date) ?? []), name]);
  }
  return [...byDate].map(([date, names]) => ({ date, name: names.join(" / ") })).sort((a, b) => a.date.localeCompare(b.date));
}

/** This year and the next. From October on people plan the next one. */
export function holidayYears(today: string): { years: [number, number]; first: number } {
  const year = Number(today.slice(0, 4));
  return { years: [year, year + 1], first: Number(today.slice(5, 7)) >= 10 ? year + 1 : year };
}
