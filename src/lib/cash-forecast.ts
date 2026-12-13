import { remainingMillimes } from "./finance";
import { addRecurrence, utcDay, type RecurrenceFrequency } from "./recurrence";
import { accountBalanceAt, type TreasuryAccount, type TreasuryMovement } from "./treasury";

const FULL = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const TITLE = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const FREQUENCIES = new Set<RecurrenceFrequency>(["WEEKLY", "MONTHLY", "QUARTERLY", "SEMIANNUAL", "ANNUAL"]);

export type ForecastInvoice = {
  dueDate: string | Date;
  predictedDate?: string | Date | null;
  ttcMillimes: number;
  receivedMillimes: number;
  withholdingMillimes: number;
  status: string;
};

export type ForecastExpense = {
  toPayMillimes: number;
  paidMillimes: number;
  commitmentDate: string | Date;
  contractDueDate?: string | Date | null;
  predictedPaymentDate?: string | Date | null;
  status: string;
  projectId?: string | null;
  recurringExpenseId?: string | null;
};

export type ForecastSeries = {
  id: string;
  frequency: RecurrenceFrequency | "CUSTOM" | string;
  startDate: string | Date;
  endDate?: string | Date | null;
  amountMillimes: number;
  active: boolean;
};

export type ForecastMonth = {
  key: string;
  label: string;
  name: string;
  title: string;
  openingMillimes: number;
  salesMillimes: number;
  fixedMillimes: number;
  projectMillimes: number;
  chargesMillimes: number;
  closingMillimes: number;
};

export type CashForecast = {
  months: ForecastMonth[];
  healthy: boolean;
  deficitName: string | null;
};

function monthIndex(date: Date) {
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

function monthDate(index: number) {
  const year = Math.floor(index / 12);
  const month = index % 12;
  return {
    key: `${year}-${String(month + 1).padStart(2, "0")}`,
    label: SHORT[month],
    name: FULL[month],
    title: `${TITLE[month]} ${year}`,
    start: new Date(Date.UTC(year, month, 1)),
  };
}

function scheduledDay(value: string | Date | null | undefined, fallback: string | Date) {
  return utcDay(value ?? fallback);
}

export function parseDtToMillimes(value: string) {
  const cleaned = value.trim().replace(/[\s\u202f]/g, "").replace(/DT$/i, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,3})?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith("-");
  const [whole, fraction = ""] = cleaned.slice(negative ? 1 : 0).split(".");
  const millimes = Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
  if (!Number.isSafeInteger(millimes)) return null;
  return negative ? -millimes : millimes;
}

export function splitBalanceLine(values: number[]) {
  return values.map((value, index) => {
    const next = index + 1 < values.length ? values[index + 1] : null;
    const positive = value >= 0 || (next !== null && next >= 0);
    const negative = value < 0 || (next !== null && next < 0);
    return {
      positive: positive ? value : null,
      negative: negative ? value : null,
    };
  });
}

export function buildCashForecast(input: {
  today: string | Date;
  horizon: number;
  bankMillimes: number;
  invoices: ForecastInvoice[];
  expenses: ForecastExpense[];
  series?: ForecastSeries[];
  receipts?: { plannedDate: string | Date; amountMillimes: number; status: string }[];
}): CashForecast {
  const today = utcDay(input.today);
  const count = input.horizon === 12 ? 12 : 6;
  const current = monthIndex(today);
  const months = Array.from({ length: count }, (_, offset) => monthDate(current + offset));
  const last = current + count - 1;
  const sales = new Map<number, number>();
  const fixed = new Map<number, number>();
  const projects = new Map<number, number>();
  const add = (bucket: Map<number, number>, index: number, amount: number) => bucket.set(index, (bucket.get(index) ?? 0) + amount);

  for (const receipt of input.receipts ?? []) {
    if (receipt.status === "COLLECTED" || receipt.amountMillimes <= 0) continue;
    const when = monthIndex(utcDay(receipt.plannedDate));
    if (when > last) continue;
    add(sales, Math.max(when, current), receipt.amountMillimes);
  }

  for (const invoice of input.invoices) {
    if (invoice.status === "PAID") continue;
    const remaining = remainingMillimes(invoice.ttcMillimes, invoice.receivedMillimes, invoice.withholdingMillimes);
    if (remaining <= 0) continue;
    const when = monthIndex(scheduledDay(invoice.predictedDate, invoice.dueDate));
    if (when > last) continue;
    add(sales, Math.max(when, current), remaining);
  }

  const occupied = new Set<string>();
  for (const expense of input.expenses) {
    if (expense.status === "CANCELLED") continue;
    const when = scheduledDay(expense.predictedPaymentDate ?? expense.contractDueDate, expense.commitmentDate);
    if (expense.recurringExpenseId) occupied.add(`${expense.recurringExpenseId}:${when.getUTCFullYear()}-${when.getUTCMonth()}`);
    if (expense.status === "PAID") continue;
    const remaining = expense.toPayMillimes - expense.paidMillimes;
    if (remaining <= 0) continue;
    const index = monthIndex(when);
    if (index > last) continue;
    add(expense.projectId ? projects : fixed, Math.max(index, current), remaining);
  }

  const horizonEnd = new Date(Date.UTC(Math.floor(last / 12), last % 12 + 1, 0));
  for (const series of input.series ?? []) {
    if (!series.active || !FREQUENCIES.has(series.frequency as RecurrenceFrequency) || series.amountMillimes <= 0) continue;
    const frequency = series.frequency as RecurrenceFrequency;
    const end = series.endDate ? utcDay(series.endDate) : horizonEnd;
    let cursor = utcDay(series.startDate);
    for (let guard = 0; cursor.getTime() < months[0].start.getTime() && guard < 500; guard += 1) cursor = addRecurrence(cursor, frequency);
    for (let guard = 0; cursor.getTime() <= horizonEnd.getTime() && guard < 500; guard += 1) {
      if (cursor.getTime() <= end.getTime()) {
        const key = `${series.id}:${cursor.getUTCFullYear()}-${cursor.getUTCMonth()}`;
        const index = monthIndex(cursor);
        if (!occupied.has(key) && index >= current && index <= last) add(fixed, index, series.amountMillimes);
      }
      cursor = addRecurrence(cursor, frequency);
    }
  }

  let opening = input.bankMillimes;
  const rows: ForecastMonth[] = months.map((month) => {
    const index = monthIndex(month.start);
    const salesMillimes = sales.get(index) ?? 0;
    const fixedMillimes = fixed.get(index) ?? 0;
    const projectMillimes = projects.get(index) ?? 0;
    const chargesMillimes = fixedMillimes + projectMillimes;
    const closingMillimes = opening + salesMillimes - chargesMillimes;
    const row = {
      key: month.key,
      label: month.label,
      name: month.name,
      title: month.title,
      openingMillimes: opening,
      salesMillimes,
      fixedMillimes,
      projectMillimes,
      chargesMillimes,
      closingMillimes,
    };
    opening = closingMillimes;
    return row;
  });
  const deficit = rows.find((month) => month.closingMillimes < 0);
  return { months: rows, healthy: !deficit, deficitName: deficit?.name ?? null };
}

export function bankBalanceAt(accounts: TreasuryAccount[], movements: TreasuryMovement[], at: string | Date) {
  return accounts.filter((account) => account.active && account.type === "BANK").reduce((sum, account) => sum + accountBalanceAt(account, movements, at), 0);
}
