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

  const mobileSize = value.length >= 16 ? "text-[12px]" : value.length >= 13 ? "text-[13px]" : value.length >= 11 ? "text-[15px]" : "text-[20px]";
  const valueColor = accent === "red" ? "text-[#1E293B] max-lg:text-[#DC3545]" : "text-[#1E293B]";
  const content = (
    <>
      <div className="flex items-start gap-2 text-[12px] font-medium leading-snug text-[#64748B] lg:text-[13px]">
        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${dot}`} />
        <span className="min-w-0 break-words">{label}</span>
      </div>
      <div className={`mt-2 font-semibold leading-tight tabular-nums break-words lg:mt-3 lg:text-[30px] lg:leading-none ${mobileSize} ${valueColor}`}>{value}</div>
      <div className="mt-3 hidden text-[12px] text-[#64748B] lg:block">{detail}</div>
    </>
  );
  const className = "block min-w-0 rounded-xl border border-[#E2E8F0] bg-white px-3 py-3 lg:min-h-[128px] lg:rounded-md lg:px-5 lg:py-4";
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
  return <span className={`inline-flex max-w-full rounded-full px-2 py-0.5 text-center text-[11px] font-medium leading-tight break-words lg:text-[12px] ${colors}`}>{label}</span>;
}

export function Section({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-md border border-[#E2E8F0] bg-white ${className}`}>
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
