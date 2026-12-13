import { canView, type AccessMap } from "./access";

export type PublicSummary = {
  exerciseName: string | null;
  objectiveMillimes: number;
  salesHtMillimes: number;
  salesMonthHtMillimes: number;
  realizationRate: number | null;
  invoicedTtcMillimes: number;
  effectiveCollectionsMillimes: number;
  pendingCollectionsMillimes: number;
  unreconciledMillimes: number;
  openReceivablesMillimes: number;
  overdueMillimes: number;
  expensesEngagedMillimes: number;
  expensesPaidMillimes: number;
  treasuryMillimes: number | null;
  accountsConfigured: boolean;
  exerciseStart: string | Date | null;
  exerciseEnd: string | Date | null;
};

export function visibleSummary(summary: PublicSummary, access: AccessMap): PublicSummary {
  const next = { ...summary };
  if (!canView(access, "sales")) {
    next.objectiveMillimes = 0;
    next.salesHtMillimes = 0;
    next.salesMonthHtMillimes = 0;
    next.realizationRate = null;
  }
  if (!canView(access, "collections")) {
    next.invoicedTtcMillimes = 0;
    next.effectiveCollectionsMillimes = 0;
    next.pendingCollectionsMillimes = 0;
    next.unreconciledMillimes = 0;
    next.openReceivablesMillimes = 0;
    next.overdueMillimes = 0;
  }
  if (!canView(access, "expenses")) {
    next.expensesEngagedMillimes = 0;
    next.expensesPaidMillimes = 0;
  }
  if (!canView(access, "treasury")) {
    next.treasuryMillimes = null;
    next.accountsConfigured = false;
    next.unreconciledMillimes = 0;
  }
  return next;
}
