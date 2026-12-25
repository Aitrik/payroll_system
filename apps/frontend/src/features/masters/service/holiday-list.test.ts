import assert from "node:assert/strict";
import { test } from "node:test";
import { indianHolidays } from "../constants/indian-holidays.ts";
import { chosenHolidays, holidayYears } from "./holiday-list.ts";

test("holidays on the same day become one, and dates already taken are left out", () => {
  const on = (date: string, name: string, chosen = true) => ({ date, name, chosen });
  const choices = [on("2027-10-29", "Diwali"), on("2027-08-15", "Independence Day"), on("2027-08-15", "Milad-un-Nabi"), on("2027-01-26", "Republic Day"), on("2027-03-23", "Holi", false)];
  assert.deepEqual(chosenHolidays(choices, new Set(["2027-01-26"])), [
    { date: "2027-08-15", name: "Independence Day / Milad-un-Nabi" },
    { date: "2027-10-29", name: "Diwali" },
  ]);
});

test("the list has the 17 public holidays of the 2027 order, and only fixed dates for other years", () => {
  const listed = indianHolidays(2027);
  assert.equal(listed.filter((h) => h.isPublic).length, 17);
  assert.equal(new Set(listed.map((h) => h.name)).size, listed.length);
  for (const { date } of listed) assert.equal(new Date(date).toISOString().slice(0, 10), date);
  assert.deepEqual(indianHolidays(2030).filter((h) => h.isPublic).map((h) => h.date), ["2030-01-26", "2030-08-15", "2030-10-02", "2030-12-25"]);
});

test("next year is shown first from October", () => {
  assert.deepEqual(holidayYears("2026-09-30"), { years: [2026, 2027], first: 2026 });
  assert.deepEqual(holidayYears("2026-10-01"), { years: [2026, 2027], first: 2027 });
});
