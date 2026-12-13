export type ReceiptSlice = { amountMillimes: number; plannedDate: string; label: string };

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function portion(total: number, percent: number) {
  return Math.round(total * percent / 100);
}

export function splitReceipt(input: {
  label: string;
  amountMillimes: number;
  plannedDate: string;
  mode: "unique" | "thirty" | "custom";
  balanceDelayDays?: number;
  custom?: { amountMillimes: number; plannedDate: string; label?: string }[];
}): ReceiptSlice[] {
  const label = input.label.trim();
  if (input.mode === "unique") return [{ amountMillimes: input.amountMillimes, plannedDate: input.plannedDate, label }];
  if (input.mode === "thirty") {
    const deposit = portion(input.amountMillimes, 30);
    return [
      { amountMillimes: deposit, plannedDate: input.plannedDate, label: `${label} — Acompte 30 %` },
      { amountMillimes: input.amountMillimes - deposit, plannedDate: addDays(input.plannedDate, input.balanceDelayDays ?? 30), label: `${label} — Solde 70 %` },
    ];
  }
  const rows = (input.custom ?? []).slice(0, 4);
  if (rows.length < 2) throw new Error("Ajoutez entre 2 et 4 tranches.");
  const sum = rows.reduce((total, row) => total + row.amountMillimes, 0);
  if (sum !== input.amountMillimes) throw new Error("La somme des tranches doit égaler le montant TTC.");
  return rows.map((row, index) => ({
    amountMillimes: row.amountMillimes,
    plannedDate: row.plannedDate,
    label: row.label?.trim() || `${label} — Tranche ${index + 1}`,
  }));
}
