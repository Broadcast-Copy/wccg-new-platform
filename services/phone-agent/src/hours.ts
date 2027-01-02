export const digits = (phone: string | undefined): string => (phone ?? "").replace(/\D/g, "").slice(-10);

/** Live transfers happen Monday to Friday in these Fayetteville hours ("9-17"). "" = never. */
export function staffAreIn(now: Date, hours = "9-17"): boolean {
  const [open, close] = hours.split("-").map(Number);
  if (!hours || open === undefined || close === undefined || Number.isNaN(open + close)) return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "short", hour: "numeric", hourCycle: "h23",
  }).formatToParts(now);
  const day = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  return day !== "Sat" && day !== "Sun" && hour >= open && hour < close;
}
