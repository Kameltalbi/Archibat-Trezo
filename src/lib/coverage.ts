import { dayStamp, remainingMillimes } from "./finance";
import { addRecurrence, utcDay, type RecurrenceFrequency } from "./recurrence";

export type CoverageRate = number | "na" | "empty";

export type CoverageLine = {
  id: string;
  date: string;
  label: string;
  direction: "IN" | "OUT";
  amountMillimes: number;
  href: string;
};

export type CoverageMonthFigures = {
  inflowMillimes: number;
  outflowMillimes: number;
  balanceMillimes: number;
  rate: CoverageRate;
  shortfallMillimes: number | null;
  basis: "realise" | "previsionnel" | "mixte";
  lines: CoverageLine[];
};

export type CoverageHeadline = {
  currentRate: CoverageRate;
  cumulativeRate: CoverageRate;
  deficitMonths: number;
  currentShortfallMillimes: number | null;
  annualRate: CoverageRate;
  annualInflowMillimes: number;
  annualOutflowMillimes: number;
};

export type CoverageMonth = {
  key: string;
  label: string;
  title: string;
  closed: boolean;
  current: boolean;
  future: boolean;
  realized: CoverageMonthFigures;
  forecast: CoverageMonthFigures;
};

const FULL = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function coverageMonths(today: Date, exercise: { startDate: string | Date; endDate: string | Date } | null) {
  if (!exercise) {
    return Array.from({ length: 12 }, (_, month) => ({ year: today.getUTCFullYear(), month }));
  }
  const start = utcDay(exercise.startDate);
  const end = utcDay(exercise.endDate);
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const months: { year: number; month: number }[] = [];
  while (cursor.getTime() <= last.getTime() && months.length < 12) {
    months.push({ year: cursor.getUTCFullYear(), month: cursor.getUTCMonth() });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export function coverageRate(inflowMillimes: number, outflowMillimes: number): CoverageRate {
  if (inflowMillimes === 0 && outflowMillimes === 0) return "empty";
  if (outflowMillimes === 0) return "na";
  if (inflowMillimes === 0) return 0;
  return Math.round((inflowMillimes / outflowMillimes) * 1000) / 10;
}

export function formatCoverageRate(rate: CoverageRate) {
  if (rate === "empty") return "—";
  if (rate === "na") return "N/A";
  return `${rate.toFixed(1).replace(".", ",")} %`;
}

export function coverageColor(percent: number) {
  if (percent >= 120) return "#047857";
  if (percent >= 100) return "#34D399";
  if (percent >= 85) return "#F97316";
  return "#DC2626";
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function inMonth(value: string | Date, year: number, month: number) {
  const date = new Date(value);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month;
}

function figures(inflowMillimes: number, outflowMillimes: number, basis: CoverageMonthFigures["basis"], lines: CoverageLine[]): CoverageMonthFigures {
  const rate = coverageRate(inflowMillimes, outflowMillimes);
  return {
    inflowMillimes,
    outflowMillimes,
    balanceMillimes: inflowMillimes - outflowMillimes,
    rate,
    shortfallMillimes: rate === "empty" ? null : Math.max(0, outflowMillimes - inflowMillimes),
    basis,
    lines,
  };
}

function headline(months: CoverageMonth[], pick: (month: CoverageMonth) => CoverageMonthFigures, countFutureDeficit: boolean): CoverageHeadline {
  const current = months.find((month) => month.current);
  const cumulative = months.filter((month) => !month.future);
  const sum = (rows: CoverageMonth[]) => rows.reduce((total, month) => {
    const figures = pick(month);
    return { inflow: total.inflow + figures.inflowMillimes, outflow: total.outflow + figures.outflowMillimes };
  }, { inflow: 0, outflow: 0 });
  const year = sum(months);
  const ytd = sum(cumulative);
  const deficitMonths = months.filter((month) => {
    if (month.future && !countFutureDeficit) return false;
    const rate = pick(month).rate;
    return typeof rate === "number" && rate < 100;
  }).length;
  return {
    currentRate: current ? pick(current).rate : "empty",
    cumulativeRate: coverageRate(ytd.inflow, ytd.outflow),
    deficitMonths,
    currentShortfallMillimes: current ? pick(current).shortfallMillimes : null,
    annualRate: coverageRate(year.inflow, year.outflow),
    annualInflowMillimes: year.inflow,
    annualOutflowMillimes: year.outflow,
  };
}

type MovementInput = {
  id: string;
  accountId: string;
  date: string | Date;
  amountMillimes: number;
  direction: string;
  status: string;
  designation: string;
  reference?: string | null;
  transferGroupId?: string | null;
};

type InvoiceInput = {
  id: string;
  number: string;
  dueDate: string | Date;
  predictedDate?: string | Date | null;
  ttcMillimes: number;
  receivedMillimes: number;
  withholdingMillimes: number;
  status: string;
  clientName?: string | null;
};

type ExpenseInput = {
  id: string;
  designation: string;
  toPayMillimes: number;
  paidMillimes: number;
  commitmentDate: string | Date;
  contractDueDate?: string | Date | null;
  predictedPaymentDate?: string | Date | null;
  status: string;
  recurringExpenseId?: string | null;
};

type SeriesInput = {
  id: string;
  expenseTemplate: string;
  frequency: RecurrenceFrequency | "CUSTOM";
  startDate: string | Date;
  endDate?: string | Date | null;
  amountMillimes: number;
  active: boolean;
};

export function buildCoverage(input: {
  today: string | Date;
  exercise: { name?: string | null; startDate: string | Date; endDate: string | Date } | null;
  movements: MovementInput[];
  invoices: InvoiceInput[];
  expenses: ExpenseInput[];
  series: SeriesInput[];
}) {
  const today = new Date(input.today);
  const months = coverageMonths(today, input.exercise);
  const todayIndex = today.getUTCFullYear() * 12 + today.getUTCMonth();
  const seen = new Set<string>();
  const cash = input.movements.flatMap((movement) => {
    if (movement.status !== "VALIDATED" || movement.transferGroupId || (movement.direction !== "IN" && movement.direction !== "OUT")) return [];
    const key = [movement.accountId, dayStamp(movement.date), movement.direction, movement.amountMillimes, movement.reference ?? "", movement.designation].join("|");
    if (seen.has(key)) return [];
    seen.add(key);
    return [movement];
  });

  const occupied = new Set(input.expenses.filter((expense) => expense.status !== "CANCELLED" && expense.recurringExpenseId).map((expense) => `${expense.recurringExpenseId}:${new Date(expense.commitmentDate).getUTCFullYear()}-${new Date(expense.commitmentDate).getUTCMonth()}`));

  const result: CoverageMonth[] = months.map(({ year, month }) => {
    const index = year * 12 + month;
    const realizedLines: CoverageLine[] = cash.filter((movement) => inMonth(movement.date, year, month)).map((movement) => ({
      id: movement.id,
      date: new Date(movement.date).toISOString(),
      label: movement.designation,
      direction: movement.direction as "IN" | "OUT",
      amountMillimes: movement.amountMillimes,
      href: `/tresorerie/mouvements/${movement.id}`,
    }));
    const expectedLines: CoverageLine[] = [];
    if (index >= todayIndex) {
      for (const invoice of input.invoices) {
        const remaining = remainingMillimes(invoice.ttcMillimes, invoice.receivedMillimes, invoice.withholdingMillimes);
        if (remaining <= 0 || invoice.status === "PAID") continue;
        const when = invoice.predictedDate ?? invoice.dueDate;
        if (!inMonth(when, year, month)) continue;
        expectedLines.push({ id: `invoice-${invoice.id}`, date: new Date(when).toISOString(), label: invoice.clientName || invoice.number, direction: "IN", amountMillimes: remaining, href: `/recouvrement/${invoice.id}` });
      }
      for (const expense of input.expenses) {
        const remaining = expense.toPayMillimes - expense.paidMillimes;
        if (remaining <= 0 || expense.status === "CANCELLED" || expense.status === "PAID") continue;
        const when = expense.predictedPaymentDate || expense.contractDueDate || expense.commitmentDate;
        if (!inMonth(when, year, month)) continue;
        expectedLines.push({ id: `expense-${expense.id}`, date: new Date(when).toISOString(), label: expense.designation, direction: "OUT", amountMillimes: remaining, href: `/depenses/${expense.id}` });
      }
      for (const series of input.series) {
        if (!series.active || series.frequency === "CUSTOM" || series.amountMillimes <= 0) continue;
        const limit = months[months.length - 1];
        const horizon = series.endDate ? utcDay(series.endDate) : new Date(Date.UTC(limit.year, limit.month + 1, 0));
        let cursor = utcDay(series.startDate);
        for (let guard = 0; guard < 36 && cursor.getTime() <= horizon.getTime(); guard += 1) {
          if (cursor.getUTCFullYear() === year && cursor.getUTCMonth() === month && !occupied.has(`${series.id}:${year}-${month}`)) {
            expectedLines.push({ id: `series-${series.id}-${monthKey(year, month)}`, date: cursor.toISOString(), label: series.expenseTemplate, direction: "OUT", amountMillimes: series.amountMillimes, href: "/depenses" });
          }
          cursor = addRecurrence(cursor, series.frequency);
        }
      }
    }
    const realizedIn = realizedLines.filter((line) => line.direction === "IN").reduce((sum, line) => sum + line.amountMillimes, 0);
    const realizedOut = realizedLines.filter((line) => line.direction === "OUT").reduce((sum, line) => sum + line.amountMillimes, 0);
    const expectedIn = expectedLines.filter((line) => line.direction === "IN").reduce((sum, line) => sum + line.amountMillimes, 0);
    const expectedOut = expectedLines.filter((line) => line.direction === "OUT").reduce((sum, line) => sum + line.amountMillimes, 0);
    const closed = index < todayIndex;
    const current = index === todayIndex;
    const forecast = closed
      ? figures(realizedIn, realizedOut, "realise", realizedLines)
      : current
        ? figures(realizedIn + expectedIn, realizedOut + expectedOut, expectedLines.length ? "mixte" : "realise", [...realizedLines, ...expectedLines])
        : figures(expectedIn, expectedOut, "previsionnel", expectedLines);
    return {
      key: monthKey(year, month),
      label: SHORT[month],
      title: `${FULL[month]} ${year}`,
      closed,
      current,
      future: index > todayIndex,
      realized: figures(realizedIn, realizedOut, "realise", realizedLines),
      forecast,
    };
  });

  return {
    exerciseLabel: input.exercise?.name || "Exercice calendaire",
    months: result,
    realized: headline(result, (month) => month.realized, false),
    forecast: headline(result, (month) => month.forecast, true),
  };
}
