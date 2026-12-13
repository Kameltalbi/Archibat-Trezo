export type Echeance = {
  id: string;
  label: string;
  projectId: string | null;
  projectName: string | null;
  clientId: string | null;
  clientName: string | null;
  amountMillimes: number;
  plannedDate: string;
  status: "PLANNED" | "COLLECTED";
  collectedAt: string | null;
};

export type EcheanceOp =
  | { type: "create"; item: Echeance }
  | { type: "update"; id: string; patch: Partial<Echeance> }
  | { type: "delete"; id: string };

export function applyEcheanceOps(items: Echeance[], ops: EcheanceOp[]) {
  const next = items.map((item) => ({ ...item }));
  for (const op of ops) {
    if (op.type === "delete") {
      const index = next.findIndex((item) => item.id === op.id);
      if (index >= 0) next.splice(index, 1);
      continue;
    }
    if (op.type === "create") {
      const index = next.findIndex((item) => item.id === op.item.id);
      if (index >= 0) next[index] = op.item;
      else next.push(op.item);
      continue;
    }
    const index = next.findIndex((item) => item.id === op.id);
    if (index >= 0) next[index] = { ...next[index], ...op.patch, id: op.id };
  }
  return next;
}

export function postponeDate(plannedDate: string, months = 1) {
  const date = new Date(`${plannedDate.slice(0, 10)}T00:00:00.000Z`);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.toISOString().slice(0, 10);
}
