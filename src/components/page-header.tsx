export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-[24px] font-semibold leading-tight text-[#1E293B]">{title}</h1>
        {description ? <p className="mt-1 text-[13px] text-[#64748B]">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
