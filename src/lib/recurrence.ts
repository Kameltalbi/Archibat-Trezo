export type RecurrenceFrequency = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "SEMIANNUAL" | "ANNUAL";

const monthStep: Record<Exclude<RecurrenceFrequency, "WEEKLY">, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMIANNUAL: 6,
  ANNUAL: 12,
};

export function utcDay(value: string | Date) {
  const date = new Date(value);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addMonths(date: Date, months: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const day = date.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
}

export function addRecurrence(date: Date, frequency: RecurrenceFrequency) {
  if (frequency === "WEEKLY") {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  return addMonths(date, monthStep[frequency]);
}

export function occurrenceDates(input: {
  start: string | Date;
  end?: string | Date | null;
  frequency: RecurrenceFrequency;
  today: string | Date;
  limit?: number;
}) {
  const start = utcDay(input.start);
  const today = utcDay(input.today);
  const limit = input.limit ?? 120;
  const horizon = input.end ? utcDay(input.end) : addMonths(today.getTime() > start.getTime() ? today : start, 12);
  if (horizon.getTime() < start.getTime()) {
    throw new Error("La date de fin précède la date de début.");
  }
  const dates: Date[] = [];
  let cursor = start;
  while (cursor.getTime() <= horizon.getTime()) {
    if (dates.length >= limit) {
      throw new Error("La période génère trop d’échéances. Raccourcissez la date de fin.");
    }
    dates.push(cursor);
    cursor = addRecurrence(cursor, input.frequency);
  }
  return dates;
}
