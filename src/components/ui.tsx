import Link from "next/link";

export function MetricCard({
  label,
  value,
  detail,
  accent,
  href,
}: {
  label: string;
  value: string;
  detail: string;
  accent?: "green" | "blue" | "orange" | "red";
  href?: string;
}) {
  const dot = {
    green: "bg-[#059669]",
    blue: "bg-[#3B82F6]",
    orange: "bg-[#F59E0B]",
    red: "bg-[#DC3545]",
  }[accent ?? "green"];

  const content = (
    <>
      <div className="flex items-center gap-2 text-[13px] font-medium text-[#64748B]">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </div>
      <div className="mt-3 text-[28px] font-semibold leading-none tabular-nums text-[#1E293B] sm:text-[30px]">{value}</div>
      <div className="mt-3 text-[12px] text-[#64748B]">{detail}</div>
    </>
  );
  const className = "block min-h-[128px] min-w-0 rounded-md border border-[#E2E8F0] bg-white px-5 py-4";
  if (!href) return <section className={className}>{content}</section>;
  return <Link href={href} className={`${className} hover:border-[#059669]`}>{content}</Link>;
}

export function StatusBadge({ label, tone }: { label: string; tone: "green" | "blue" | "orange" | "red" | "slate" }) {
  const colors = {
    green: "bg-[#E8F7F1] text-[#047857]",
    blue: "bg-[#EFF6FF] text-[#1D4ED8]",
    orange: "bg-[#FFF7ED] text-[#C2410C]",
    red: "bg-[#FEF2F2] text-[#B91C1C]",
    slate: "bg-[#F1F5F9] text-[#475569]",
  }[tone];
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[12px] font-medium ${colors}`}>{label}</span>;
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
