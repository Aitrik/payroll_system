export interface ListedHoliday {
  name: string;
  date: string;
  /** A holiday in central government offices. The others are chosen by region or community. */
  isPublic: boolean;
  /** Decided by the moon, sometimes only a day before. */
  canMove?: boolean;
}

type Entry = [monthDay: string, name: string, canMove?: "moon"];

/** On the same date every year. */
const FIXED = {
  public: [
    ["01-26", "Republic Day"],
    ["08-15", "Independence Day"],
    ["10-02", "Gandhi Jayanti"],
    ["12-25", "Christmas"],
  ],
  // Labour Day isn't on the central government's list, but many companies give it.
  more: [
    ["01-01", "New Year's Day"],
    ["02-19", "Shivaji Jayanti"],
    ["05-01", "Labour Day"],
    ["12-24", "Christmas Eve"],
  ],
} satisfies Record<string, Entry[]>;

/**
 * On another date each year. Copied from the yearly order "Holidays to be observed in Central Government
 * Offices" of the Department of Personnel and Training, which comes out around July for the next year.
 * 2027: F.No.12/2/2023-JCA of 16 July 2026.
 */
const MOVING: Record<number, { public: Entry[]; more: Entry[] }> = {
  2027: {
    public: [
      ["03-10", "Eid al-Fitr", "moon"],
      ["03-23", "Holi"],
      ["03-26", "Good Friday"],
      ["04-15", "Ram Navami"],
      ["04-19", "Mahavir Jayanti"],
      ["05-17", "Bakrid (Eid al-Adha)", "moon"],
      ["05-20", "Buddha Purnima"],
      ["06-16", "Muharram", "moon"],
      ["08-15", "Milad-un-Nabi", "moon"],
      ["08-25", "Janmashtami"],
      ["10-09", "Dussehra"],
      ["10-29", "Diwali"],
      ["11-14", "Guru Nanak Jayanti"],
    ],
    more: [
      ["01-14", "Makar Sankranti"],
      ["01-15", "Pongal, Guru Gobind Singh Jayanti"],
      ["02-11", "Vasant Panchami"],
      ["02-20", "Guru Ravidas Jayanti"],
      ["03-02", "Dayananda Saraswati Jayanti"],
      ["03-05", "Jamat-ul-Vida"],
      ["03-06", "Maha Shivaratri"],
      ["03-22", "Holika Dahan, Dol Jatra"],
      ["03-28", "Easter Sunday"],
      ["04-07", "Ugadi, Gudi Padwa, Cheti Chand"],
      ["04-14", "Vaisakhi, Vishu, Tamil New Year"],
      ["04-15", "Bengali New Year, Bohag Bihu"],
      ["05-09", "Rabindra Jayanti"],
      ["07-05", "Rath Yatra"],
      ["08-15", "Parsi New Year"],
      ["08-17", "Raksha Bandhan"],
      ["09-04", "Ganesh Chaturthi"],
      ["09-12", "Onam"],
      ["10-06", "Durga Puja, Saptami"],
      ["10-07", "Durga Puja, Ashtami"],
      ["10-08", "Durga Puja, Navami"],
      ["10-15", "Valmiki Jayanti"],
      ["10-18", "Karwa Chauth"],
      ["10-28", "Naraka Chaturdashi"],
      ["10-30", "Govardhan Puja"],
      ["10-31", "Bhai Dooj"],
      ["11-04", "Chhath Puja"],
      ["11-24", "Guru Tegh Bahadur Martyrdom Day"],
      ["12-12", "Hazrat Ali's Birthday"],
    ],
  },
};

export const hasFestivalDates = (year: number) => year in MOVING;

/** The year's holidays in order of date, with the public ones first. */
export function indianHolidays(year: number): ListedHoliday[] {
  const list = (entries: Entry[], isPublic: boolean): ListedHoliday[] =>
    entries
      .map(([monthDay, name, moon]) => ({ name, date: `${year}-${monthDay}`, isPublic, canMove: moon === "moon" }))
      .sort((a, b) => a.date.localeCompare(b.date));
  return [
    ...list([...FIXED.public, ...(MOVING[year]?.public ?? [])], true),
    ...list([...FIXED.more, ...(MOVING[year]?.more ?? [])], false),
  ];
}
