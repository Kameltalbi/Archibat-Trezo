import { dayStamp, remainingMillimes, signedMovement } from "./finance";

export type TreasuryAccount = {
  id: string;
  name: string;
  type: string;
  initialMillimes: number;
  referenceDate: string | Date;
  active: boolean;
};

export type TreasuryMovement = {
  id: string;
  accountId: string;
  date: string | Date;
  amountMillimes: number;
  direction: string;
  status: string;
  transferGroupId?: string | null;
};

export type SituationRow = {
  id: string;
  name: string;
  type: string;
  openingMillimes: number;
  inflowMillimes: number;
  outflowMillimes: number;
  closingMillimes: number;
};

export type TreasuryView = {
  availableMillimes: number;
  inflowMillimes: number;
  outflowMillimes: number;
  netMillimes: number;
  rows: SituationRow[];
  total: SituationRow | null;
  series: { label: string; millimes: number }[];
};

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function openingBlocksMovement(date: string | Date, referenceDate: string | Date) {
  return dayStamp(date) <= dayStamp(referenceDate);
}

export function isInternalMovement(movement: { direction: string; transferGroupId?: string | null }) {
  return movement.direction === "INTERNAL" || Boolean(movement.transferGroupId);
}

export function accountBalanceAt(account: TreasuryAccount, movements: TreasuryMovement[], at: string | Date) {
  const atDay = dayStamp(at);
  const openDay = dayStamp(account.referenceDate);
  if (atDay < openDay) return 0;
  const flow = movements.reduce((sum, movement) => {
    if (movement.accountId !== account.id || movement.status !== "VALIDATED") return sum;
    const day = dayStamp(movement.date);
    if (day <= openDay || day > atDay) return sum;
    return sum + signedMovement(movement.direction, movement.amountMillimes);
  }, 0);
  return account.initialMillimes + flow;
}

export function balanceAfterById(account: TreasuryAccount, movements: TreasuryMovement[]) {
  const openDay = dayStamp(account.referenceDate);
  const ordered = movements
    .filter((movement) => movement.accountId === account.id && movement.status === "VALIDATED" && dayStamp(movement.date) > openDay)
    .sort((a, b) => dayStamp(a.date) - dayStamp(b.date) || a.id.localeCompare(b.id));
  let balance = account.initialMillimes;
  const result: Record<string, number> = {};
  for (const movement of ordered) {
    balance += signedMovement(movement.direction, movement.amountMillimes);
    result[movement.id] = balance;
  }
  return result;
}

function inRange(day: number, start: number | null, end: number | null) {
  return (start === null || day >= start) && (end === null || day <= end);
}

function accountRow(account: TreasuryAccount, movements: TreasuryMovement[], start: number | null, end: number | null, today: string | Date): SituationRow {
  const openDay = dayStamp(account.referenceDate);
  const endDay = end ?? dayStamp(today);
  let openingMillimes = 0;
  let injectInitial = false;
  if (start === null) openingMillimes = openDay <= endDay ? account.initialMillimes : 0;
  else if (openDay < start) openingMillimes = accountBalanceAt(account, movements, new Date(start - 86400000));
  else if (openDay <= endDay) injectInitial = true;
  let inflowMillimes = 0;
  let outflowMillimes = 0;
  for (const movement of movements) {
    if (movement.accountId !== account.id || movement.status !== "VALIDATED") continue;
    const day = dayStamp(movement.date);
    if (day <= openDay || !inRange(day, start, end)) continue;
    if (movement.direction === "IN") inflowMillimes += movement.amountMillimes;
    if (movement.direction === "OUT") outflowMillimes += movement.amountMillimes;
  }
  if (injectInitial) {
    if (account.initialMillimes >= 0) inflowMillimes += account.initialMillimes;
    else outflowMillimes += -account.initialMillimes;
  }
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    openingMillimes,
    inflowMillimes,
    outflowMillimes,
    closingMillimes: openingMillimes + inflowMillimes - outflowMillimes,
  };
}

function cancelledInternal(accounts: TreasuryAccount[], movements: TreasuryMovement[], start: number | null, end: number | null) {
  const selected = new Set(accounts.map((account) => account.id));
  const opening = new Map(accounts.map((account) => [account.id, dayStamp(account.referenceDate)]));
  const groups = new Map<string, TreasuryMovement[]>();
  for (const movement of movements) {
    if (!movement.transferGroupId || movement.status !== "VALIDATED") continue;
    const legs = groups.get(movement.transferGroupId) ?? [];
    legs.push(movement);
    groups.set(movement.transferGroupId, legs);
  }
  let inflowMillimes = 0;
  let outflowMillimes = 0;
  for (const legs of groups.values()) {
    const visible = legs.filter((leg) => {
      const openDay = opening.get(leg.accountId);
      if (openDay === undefined || !selected.has(leg.accountId)) return false;
      const day = dayStamp(leg.date);
      return day > openDay && inRange(day, start, end);
    });
    if (new Set(visible.map((leg) => leg.accountId)).size < 2) continue;
    for (const leg of visible) {
      if (leg.direction === "IN") inflowMillimes += leg.amountMillimes;
      if (leg.direction === "OUT") outflowMillimes += leg.amountMillimes;
    }
  }
  return { inflowMillimes, outflowMillimes };
}

function seriesLabels(startDay: number, endDay: number) {
  const span = Math.round((endDay - startDay) / 86400000);
  const points = [startDay];
  if (span <= 62) {
    for (let day = startDay + 86400000; day <= endDay; day += 86400000) points.push(day);
  } else {
    const cursor = new Date(startDay);
    cursor.setUTCDate(1);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    while (cursor.getTime() <= endDay) {
      const monthEnd = Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0);
      points.push(Math.min(monthEnd, endDay));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    if (points[points.length - 1] !== endDay) points.push(endDay);
  }
  return [...new Set(points)].sort((a, b) => a - b);
}

function pointLabel(stamp: number, daily: boolean) {
  const date = new Date(stamp);
  if (daily) return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function buildTreasuryView(input: {
  accounts: TreasuryAccount[];
  movements: TreasuryMovement[];
  accountId?: string | null;
  start?: string | null;
  end?: string | null;
  today: string | Date;
}): TreasuryView {
  const scope = input.accountId
    ? input.accounts.filter((account) => account.id === input.accountId)
    : input.accounts.filter((account) => account.active);
  const start = input.start ? dayStamp(input.start) : null;
  const end = input.end ? dayStamp(input.end) : null;
  const endMark = end ?? dayStamp(input.today);
  const rows = scope.map((account) => accountRow(account, input.movements, start, end, input.today));
  const internal = cancelledInternal(scope, input.movements, start, end);
  const external = input.movements.reduce((sum, movement) => {
    if (movement.status !== "VALIDATED" || isInternalMovement(movement) || !scope.some((account) => account.id === movement.accountId)) return sum;
    const account = scope.find((item) => item.id === movement.accountId);
    if (!account) return sum;
    const day = dayStamp(movement.date);
    if (day <= dayStamp(account.referenceDate) || !inRange(day, start, end)) return sum;
    if (movement.direction === "IN") return { ...sum, inflowMillimes: sum.inflowMillimes + movement.amountMillimes };
    if (movement.direction === "OUT") return { ...sum, outflowMillimes: sum.outflowMillimes + movement.amountMillimes };
    return sum;
  }, { inflowMillimes: 0, outflowMillimes: 0 });
  const total = rows.length > 1 ? {
    id: "total",
    name: "Total général",
    type: "",
    openingMillimes: rows.reduce((sum, row) => sum + row.openingMillimes, 0),
    inflowMillimes: rows.reduce((sum, row) => sum + row.inflowMillimes, 0) - internal.inflowMillimes,
    outflowMillimes: rows.reduce((sum, row) => sum + row.outflowMillimes, 0) - internal.outflowMillimes,
    closingMillimes: rows.reduce((sum, row) => sum + row.closingMillimes, 0),
  } : null;
  const rangeStart = start ?? (scope.length ? Math.min(...scope.map((account) => dayStamp(account.referenceDate))) : endMark);
  const daily = endMark - rangeStart <= 62 * 86400000;
  const series = scope.length === 0 || (start !== null && end !== null && start > end) ? [] : seriesLabels(rangeStart, endMark).map((stamp) => ({
    label: pointLabel(stamp, daily),
    millimes: scope.reduce((sum, account) => sum + accountBalanceAt(account, input.movements, new Date(stamp)), 0),
  }));
  const availableMillimes = scope.reduce((sum, account) => sum + accountBalanceAt(account, input.movements, new Date(endMark)), 0);
  return {
    availableMillimes,
    inflowMillimes: external.inflowMillimes,
    outflowMillimes: external.outflowMillimes,
    netMillimes: external.inflowMillimes - external.outflowMillimes,
    rows,
    total,
    series,
  };
}

const DAY = 86400000;

function isoDay(stamp: number) {
  return new Date(stamp).toISOString().slice(0, 10);
}

export type PeriodPreset = "today" | "week" | "month" | "previous-month" | "quarter" | "year" | "custom";

export function periodBounds(preset: Exclude<PeriodPreset, "custom">, today: string | Date) {
  const day = dayStamp(today);
  const date = new Date(day);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  if (preset === "today") return { start: isoDay(day), end: isoDay(day) };
  if (preset === "week") {
    const weekday = date.getUTCDay() || 7;
    const monday = day - (weekday - 1) * DAY;
    return { start: isoDay(monday), end: isoDay(monday + 6 * DAY) };
  }
  if (preset === "month") return { start: isoDay(Date.UTC(year, month, 1)), end: isoDay(Date.UTC(year, month + 1, 0)) };
  if (preset === "previous-month") return { start: isoDay(Date.UTC(year, month - 1, 1)), end: isoDay(Date.UTC(year, month, 0)) };
  if (preset === "quarter") {
    const quarter = Math.floor(month / 3) * 3;
    return { start: isoDay(Date.UTC(year, quarter, 1)), end: isoDay(Date.UTC(year, quarter + 3, 0)) };
  }
  return { start: isoDay(Date.UTC(year, 0, 1)), end: isoDay(Date.UTC(year, 11, 31)) };
}

export function realizedThrough(end: string | Date, today: string | Date) {
  return isoDay(Math.min(dayStamp(end), dayStamp(today)));
}

export function endOfMonth(day: string | Date) {
  const date = new Date(dayStamp(day));
  return isoDay(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
}

export type ChartSpan = "7d" | "30d" | "3m" | "6m" | "12m";

export function chartWindow(span: ChartSpan, today: string | Date) {
  const end = dayStamp(today);
  const date = new Date(end);
  if (span === "7d") return { start: isoDay(end - 6 * DAY), end: isoDay(end) };
  if (span === "30d") return { start: isoDay(end - 29 * DAY), end: isoDay(end) };
  const months = span === "3m" ? 3 : span === "6m" ? 6 : 12;
  return { start: isoDay(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - months, date.getUTCDate())), end: isoDay(end) };
}

export function balanceSeries(accounts: TreasuryAccount[], movements: TreasuryMovement[], from: string | Date, to: string | Date) {
  if (accounts.length === 0) return [] as { stamp: number; millimes: number }[];
  const fromDay = dayStamp(from);
  const toDay = dayStamp(to);
  const firstOpen = Math.min(...accounts.map((account) => dayStamp(account.referenceDate)));
  if (firstOpen > toDay || fromDay > toDay) return [];
  const points: { stamp: number; millimes: number }[] = [];
  for (let day = Math.max(fromDay, firstOpen); day <= toDay; day += DAY) {
    points.push({
      stamp: day,
      millimes: accounts.reduce((sum, account) => sum + accountBalanceAt(account, movements, new Date(day)), 0),
    });
  }
  return points;
}

export type ScheduleStatus = "retard" | "prevue" | "partielle" | "reprogrammer";

export type ScheduleItem = {
  id: string;
  href: string;
  date: string;
  label: string;
  party: string;
  direction: "IN" | "OUT";
  amountMillimes: number;
  origin: string;
  status: ScheduleStatus;
  countsInForecast: boolean;
  accountId: string | null;
};

type PromiseSource = { promisedDate?: string | Date | null; promiseMillimes?: number | null };

function nextPromise(relaunches: PromiseSource[] | undefined, today: string | Date) {
  const todayDay = dayStamp(today);
  const dated = (relaunches ?? []).flatMap((item) => {
    if (!item.promisedDate || (item.promiseMillimes ?? 0) <= 0) return [];
    const stamp = dayStamp(item.promisedDate);
    return stamp >= todayDay ? [{ item, stamp }] : [];
  });
  dated.sort((a, b) => a.stamp - b.stamp);
  return dated[0]?.item;
}

export function buildSchedule(input: {
  invoices: {
    id: string;
    number: string;
    dueDate: string | Date;
    predictedDate?: string | Date | null;
    ttcMillimes: number;
    receivedMillimes: number;
    withholdingMillimes: number;
    status: string;
    clientName?: string | null;
    relaunches?: PromiseSource[];
  }[];
  expenses: {
    id: string;
    designation: string;
    beneficiary?: string | null;
    toPayMillimes: number;
    paidMillimes: number;
    commitmentDate: string | Date;
    contractDueDate?: string | Date | null;
    predictedPaymentDate?: string | Date | null;
    status: string;
  }[];
  today: string | Date;
  horizonDays: number;
}): ScheduleItem[] {
  const todayDay = dayStamp(input.today);
  const horizonEnd = todayDay + input.horizonDays * DAY;
  const items: ScheduleItem[] = [];
  for (const invoice of input.invoices) {
    const remaining = remainingMillimes(invoice.ttcMillimes, invoice.receivedMillimes, invoice.withholdingMillimes);
    if (remaining <= 0 || invoice.status === "PAID") continue;
    const promise = nextPromise(invoice.relaunches, input.today);
    const predicted = invoice.predictedDate && dayStamp(invoice.predictedDate) >= todayDay ? invoice.predictedDate : null;
    const chosen = promise?.promisedDate ?? predicted ?? invoice.dueDate;
    const chosenDay = dayStamp(chosen);
    const overdue = chosenDay < todayDay;
    const partial = invoice.receivedMillimes > 0;
    const confirmedAhead = Boolean(promise || predicted);
    const status: ScheduleStatus = overdue && !confirmedAhead ? "reprogrammer" : overdue ? "retard" : partial ? "partielle" : "prevue";
    items.push({
      id: `invoice-${invoice.id}`,
      href: `/recouvrement/${invoice.id}`,
      date: isoDay(chosenDay),
      label: invoice.number,
      party: invoice.clientName || "Client",
      direction: "IN",
      amountMillimes: remaining,
      origin: "Recouvrement",
      status,
      countsInForecast: !overdue && chosenDay <= horizonEnd,
      accountId: null,
    });
  }
  for (const expense of input.expenses) {
    const remaining = expense.toPayMillimes - expense.paidMillimes;
    if (remaining <= 0 || expense.status === "CANCELLED" || expense.status === "PAID") continue;
    const chosen = expense.predictedPaymentDate || expense.contractDueDate || expense.commitmentDate;
    const chosenDay = dayStamp(chosen);
    const overdue = chosenDay < todayDay;
    const partial = expense.paidMillimes > 0;
    const status: ScheduleStatus = overdue ? (expense.predictedPaymentDate ? "retard" : "reprogrammer") : partial ? "partielle" : "prevue";
    items.push({
      id: `expense-${expense.id}`,
      href: `/depenses/${expense.id}`,
      date: isoDay(chosenDay),
      label: expense.designation,
      party: expense.beneficiary || "Fournisseur",
      direction: "OUT",
      amountMillimes: remaining,
      origin: "Dépense",
      status,
      countsInForecast: overdue || chosenDay <= horizonEnd,
      accountId: null,
    });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}

export function forecastTotals(items: ScheduleItem[], currentMillimes: number) {
  const collectMillimes = items.filter((item) => item.direction === "IN" && item.countsInForecast).reduce((sum, item) => sum + item.amountMillimes, 0);
  const payMillimes = items.filter((item) => item.direction === "OUT" && item.countsInForecast).reduce((sum, item) => sum + item.amountMillimes, 0);
  return { currentMillimes, collectMillimes, payMillimes, estimatedMillimes: currentMillimes + collectMillimes - payMillimes };
}

export function sameMovement(candidate: { date: string | Date; amountMillimes: number; direction: string; reference?: string | null }, movement: TreasuryMovement & { reference?: string | null }) {
  if (movement.status !== "VALIDATED" || movement.direction !== candidate.direction || movement.amountMillimes !== candidate.amountMillimes) return false;
  if (dayStamp(movement.date) !== dayStamp(candidate.date)) return false;
  if (candidate.reference && movement.reference && candidate.reference !== movement.reference) return false;
  return true;
}
