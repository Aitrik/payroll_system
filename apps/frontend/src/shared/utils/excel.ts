import { todayIso } from "./format";

type Value = string | number | null | undefined;

export interface ExcelColumn<T> {
  header: string;
  value: (row: T) => Value;
  /** "rupees" adds Indian comma grouping. "date" expects YYYY-MM-DD or a full timestamp. */
  type?: "rupees" | "date";
  width?: number;
}

const RUPEES = "[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;#,##0.00";

/** Numbers and dates stay real numbers and dates, so Excel can add them up, sort and filter. */
export function toExcelRows<T>(rows: T[], columns: ExcelColumn<T>[]) {
  const header = columns.map((c) => ({ value: c.header, type: String, fontWeight: "bold" as const }));
  const body = rows.map((row) =>
    columns.map((column) => {
      const value = column.value(row);
      if (value === null || value === undefined || value === "") return null;
      if (typeof value === "number") return { value, type: Number, format: column.type === "rupees" ? RUPEES : undefined };
      if (column.type === "date") {
        const day = value.length > 10 ? todayIso(new Date(value)) : value;
        // Read as UTC, which is how the file stores it, so a date never moves by a day.
        return { value: new Date(day), type: Date, format: "dd mmm yyyy" };
      }
      // Always text, so "=1+1" typed as a name never runs as a formula.
      return { value, type: String };
    }),
  );
  return [header, ...body];
}

/** Downloads `<name>_<today>.xlsx`. */
export async function downloadExcel<T>(name: string, rows: T[], columns: ExcelColumn<T>[]): Promise<void> {
  // Loaded on first use, because most visits never export.
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  await writeExcelFile(toExcelRows(rows, columns), {
    sheet: name.slice(0, 31),
    stickyRowsCount: 1,
    columns: columns.map((c) => ({ width: c.width ?? Math.max(16, c.header.length + 4) })),
  }).toFile(`${name.replace(/[\\/:*?"<>|\s]+/g, "_")}_${todayIso()}.xlsx`);
}
