import { parseSourceDateTime } from "./dive-time-provenance";

/** The clock displayed by the logbook, in the current device timezone. */
export function displayedDiveTime(value: string | null | undefined): string | null {
  const parsed = parseSourceDateTime(value);
  if (!parsed || parsed.precision !== "datetime" || !value) return null;
  const date = new Date(value.replace(" ", "T"));
  if (!Number.isFinite(date.getTime())) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}
