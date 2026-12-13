export function PageHeader({
  title,
  description,
  action,
  status,
  mobile = "action",
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  status?: React.ReactNode;
  mobile?: "action" | "none" | "title";
}) {
  return (
    <>
      {mobile === "action" && action ? <div className="mb-3 lg:hidden">{action}</div> : null}
      {mobile === "title" ? (
        <div className="mb-3 lg:hidden">
          <div className="flex items-start gap-2">
            {action}
            <h1 className="min-w-0 flex-1 break-words text-[20px] font-semibold leading-tight text-[#1E293B]">{title}</h1>
            {status}
          </div>
          {description ? <p className="mt-1 break-words text-[13px] text-[#64748B]">{description}</p> : null}
        </div>
      ) : null}
      <div className="mb-6 hidden gap-3 lg:flex lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-tight text-[#1E293B]">{title}</h1>
          {description ? <p className="mt-1 text-[13px] text-[#64748B]">{description}</p> : null}
        </div>
        <div className="flex items-center gap-2">{status}{action}</div>
      </div>
    </>
  );
}
