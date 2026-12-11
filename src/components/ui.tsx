export function MetricCard({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  accent?: "green" | "blue" | "orange" | "red";
}) {
  const dot = {
    green: "bg-[#059669]",
    blue: "bg-[#3B82F6]",
    orange: "bg-[#F59E0B]",
    red: "bg-[#DC3545]",
  }[accent ?? "green"];

  return (
    <section className="min-h-[128px] min-w-0 border border-[#E2E8F0] bg-white px-5 py-4 rounded-md">
      <div className="flex items-center gap-2 text-[13px] font-medium text-[#64748B]">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </div>
      <div className="mt-3 text-[30px] font-semibold leading-none tabular-nums text-[#1E293B]">{value}</div>
      <div className="mt-3 text-[12px] text-[#64748B]">{detail}</div>
    </section>
  );
}

export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border border-[#E2E8F0] bg-white rounded-md">
      <div className="flex h-12 items-center justify-between border-b border-[#E2E8F0] px-5">
        <h2 className="text-[16px] font-semibold text-[#1E293B]">{title}</h2>
        {action}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <div className="flex h-44 items-center justify-center text-[13px] text-[#64748B]">{text}</div>;
}
