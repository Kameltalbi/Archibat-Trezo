export type InvoiceStatusCode =
  | "TO_COLLECT"
  | "TO_FOLLOW_UP"
  | "PROMISE_TO_PAY"
  | "PAYMENT_CONFIRMED"
  | "PARTIALLY_PAID"
  | "OVERDUE"
  | "DISPUTED"
  | "PAID";

export type SaleStatusCode = "CONFIRMED" | "INVOICED" | "CANCELLED";
export type ExpenseStatusCode = "PLANNED" | "COMMITTED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
export type MovementStatusCode = "PENDING" | "VALIDATED" | "CANCELLED";

const invoiceLabels: Record<InvoiceStatusCode, string> = {
  TO_COLLECT: "À recouvrer",
  TO_FOLLOW_UP: "À relancer",
  PROMISE_TO_PAY: "Promesse de règlement",
  PAYMENT_CONFIRMED: "Règlement confirmé",
  PARTIALLY_PAID: "Partiellement réglée",
  OVERDUE: "Échue",
  DISPUTED: "En litige",
  PAID: "Soldée",
};

const saleLabels: Record<SaleStatusCode, string> = {
  CONFIRMED: "Confirmée",
  INVOICED: "Facturée",
  CANCELLED: "Annulée",
};

const expenseLabels: Record<ExpenseStatusCode, string> = {
  PLANNED: "Prévue",
  COMMITTED: "Engagée",
  PARTIALLY_PAID: "Partiellement payée",
  PAID: "Payée",
  CANCELLED: "Annulée",
};

const movementLabels: Record<MovementStatusCode, string> = {
  PENDING: "En attente",
  VALIDATED: "Validé",
  CANCELLED: "Annulé",
};

export function invoiceLabel(status: string) {
  return invoiceLabels[status as InvoiceStatusCode] ?? status;
}

export function saleLabel(status: string) {
  return saleLabels[status as SaleStatusCode] ?? status;
}

export function expenseLabel(status: string) {
  return expenseLabels[status as ExpenseStatusCode] ?? status;
}

export function movementLabel(status: string) {
  return movementLabels[status as MovementStatusCode] ?? status;
}

export function statusTone(status: string): "green" | "blue" | "orange" | "red" | "slate" {
  if (status === "CANCELLED") return "slate";
  if (status === "PAID" || status === "VALIDATED" || status === "INVOICED" || status === "PAYMENT_CONFIRMED") return "green";
  if (status === "OVERDUE" || status === "DISPUTED") return "red";
  if (status === "PARTIALLY_PAID" || status === "COMMITTED" || status === "PENDING" || status === "TO_COLLECT" || status === "TO_FOLLOW_UP" || status === "PROMISE_TO_PAY" || status === "PLANNED") return "orange";
  return "blue";
}

export function signedMovement(direction: string, amountMillimes: number) {
  if (direction === "OUT") return -amountMillimes;
  if (direction === "IN") return amountMillimes;
  return 0;
}

export function formatDt(millimes: number) {
  const sign = millimes < 0 ? "-" : "";
  const absolute = Math.abs(Math.round(millimes));
  const whole = Math.floor(absolute / 1000);
  const decimal = String(absolute % 1000).padStart(3, "0");
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${sign}${grouped},${decimal} DT`;
}

export function formatDtCompact(millimes: number) {
  const sign = millimes < 0 ? "-" : "";
  const absolute = Math.abs(Math.round(millimes));
  const whole = Math.floor(absolute / 1000);
  const rest = absolute % 1000;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  if (rest === 0) return `${sign}${grouped} DT`;
  return `${sign}${grouped},${String(rest).padStart(3, "0")} DT`;
}

export function formatSignedDt(millimes: number) {
  if (millimes > 0) return `+${formatDtCompact(millimes).replace(/^-/, "")}`;
  return formatDtCompact(millimes);
}

export function formatDate(value: string | Date) {
  const date = new Date(value);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getUTCFullYear()}`;
}

export function dayStamp(value: string | Date) {
  const date = new Date(value);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function inPeriod(value: string | Date, start?: string | Date | null, end?: string | Date | null) {
  if (!start || !end) return true;
  const time = dayStamp(value);
  return time >= dayStamp(start) && time <= dayStamp(end);
}

export function remainingMillimes(ttcMillimes: number, receivedMillimes: number, withholdingMillimes = 0) {
  return ttcMillimes - receivedMillimes - withholdingMillimes;
}

export function invoiceStatusFromAmounts(input: {
  ttcMillimes: number;
  receivedMillimes: number;
  withholdingMillimes: number;
  dueDate: string | Date;
  today: string | Date;
}): InvoiceStatusCode {
  const settled = input.receivedMillimes + input.withholdingMillimes;
  if (settled >= input.ttcMillimes) return "PAID";
  if (input.receivedMillimes > 0 || input.withholdingMillimes > 0) return "PARTIALLY_PAID";
  if (dayStamp(input.dueDate) < dayStamp(input.today)) return "OVERDUE";
  return "TO_COLLECT";
}

export function expenseStatusFromAmounts(toPayMillimes: number, paidMillimes: number, current: ExpenseStatusCode = "COMMITTED"): ExpenseStatusCode {
  if (current === "CANCELLED") return "CANCELLED";
  if (paidMillimes >= toPayMillimes) return "PAID";
  if (paidMillimes > 0) return "PARTIALLY_PAID";
  return current === "PLANNED" ? "PLANNED" : "COMMITTED";
}

export type SummaryInput = {
  today: string | Date;
  exercise: { name: string; startDate: string | Date; endDate: string | Date; annualSalesObjective: number } | null;
  sales: { saleDate: string | Date; htMillimes: number; ttcMillimes: number }[];
  invoices: { ttcMillimes: number; receivedMillimes: number; withholdingMillimes: number; dueDate: string | Date; issueDate: string | Date }[];
  payments: { amountMillimes: number; status: string; date: string | Date; movementId: string | null }[];
  expenses: { toPayMillimes: number; paidMillimes: number; commitmentDate: string | Date; status: string }[];
  accounts: { initialMillimes: number }[];
  movements: { amountMillimes: number; direction: string; status: string; date: string | Date }[];
};

export function buildSummary(input: SummaryInput) {
  const start = input.exercise?.startDate;
  const end = input.exercise?.endDate;
  const sales = input.sales.filter((item) => inPeriod(item.saleDate, start, end));
  const invoices = input.invoices.filter((item) => inPeriod(item.issueDate, start, end));
  const payments = input.payments.filter((item) => inPeriod(item.date, start, end));
  const expenses = input.expenses.filter((item) => item.status !== "CANCELLED" && inPeriod(item.commitmentDate, start, end));
  const salesHtMillimes = sales.reduce((sum, item) => sum + item.htMillimes, 0);
  const monthSales = sales.filter((item) => {
    const sale = new Date(item.saleDate);
    const today = new Date(input.today);
    return sale.getUTCMonth() === today.getUTCMonth() && sale.getUTCFullYear() === today.getUTCFullYear();
  });
  const objective = input.exercise?.annualSalesObjective ?? 0;
  const openReceivablesMillimes = input.invoices.reduce((sum, item) => sum + Math.max(0, remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes)), 0);
  const overdueMillimes = input.invoices.reduce((sum, item) => {
    const remaining = remainingMillimes(item.ttcMillimes, item.receivedMillimes, item.withholdingMillimes);
    return dayStamp(item.dueDate) < dayStamp(input.today) ? sum + Math.max(0, remaining) : sum;
  }, 0);
  const treasuryMillimes = input.accounts.length === 0
    ? null
    : input.accounts.reduce((sum, item) => sum + item.initialMillimes, 0) + input.movements.filter((item) => item.status === "VALIDATED").reduce((sum, item) => sum + signedMovement(item.direction, item.amountMillimes), 0);

  return {
    exerciseName: input.exercise?.name ?? null,
    objectiveMillimes: objective,
    salesHtMillimes,
    salesMonthHtMillimes: monthSales.reduce((sum, item) => sum + item.htMillimes, 0),
    realizationRate: objective > 0 ? salesHtMillimes / objective : null,
    invoicedTtcMillimes: invoices.reduce((sum, item) => sum + item.ttcMillimes, 0),
    effectiveCollectionsMillimes: payments.filter((item) => item.status === "VALIDATED" && item.movementId).reduce((sum, item) => sum + item.amountMillimes, 0),
    pendingCollectionsMillimes: payments.filter((item) => item.status === "PENDING").reduce((sum, item) => sum + item.amountMillimes, 0),
    unreconciledMillimes: input.payments.filter((item) => item.status === "VALIDATED" && !item.movementId).reduce((sum, item) => sum + item.amountMillimes, 0),
    openReceivablesMillimes,
    overdueMillimes,
    expensesEngagedMillimes: expenses.reduce((sum, item) => sum + item.toPayMillimes, 0),
    expensesPaidMillimes: expenses.reduce((sum, item) => sum + item.paidMillimes, 0),
    treasuryMillimes,
    accountsConfigured: input.accounts.length > 0,
    exerciseStart: input.exercise?.startDate ?? null,
    exerciseEnd: input.exercise?.endDate ?? null,
  };
}
