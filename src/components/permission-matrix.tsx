"use client";

import { useEffect, useRef } from "react";
import { PAGES, columnState, setColumn, setEdit, setView, type AccessMap } from "@/lib/access";

export function PermissionMatrix({ access, locked = false, onChange }: { access: AccessMap; locked?: boolean; onChange: (access: AccessMap) => void }) {
  return (
    <div className="min-w-0 rounded-md border border-[#E2E8F0]">
      <div className="grid grid-cols-[minmax(0,1fr)_4.75rem_4.5rem] bg-[#F8FAFC] px-3 py-2 text-[12px] font-medium text-[#64748B]">
        <div>Page</div>
        <ColumnHeader label="Consulter" state={columnState(access, "view")} disabled={locked} onChange={(checked) => onChange(setColumn(access, "view", checked))} />
        <ColumnHeader label="Éditer" state={columnState(access, "edit")} disabled={locked} onChange={(checked) => onChange(setColumn(access, "edit", checked))} />
      </div>
      {PAGES.map((page) => (
        <div key={page.id} className="grid grid-cols-[minmax(0,1fr)_4.75rem_4.5rem] items-center border-t border-[#E2E8F0] px-3 py-2 text-[13px]">
          <div className="min-w-0 break-words text-[#1E293B]">{page.label}</div>
          <div className="flex justify-center"><Check checked={access[page.id].view} disabled={locked} onChange={(checked) => onChange(setView(access, page.id, checked))} label={`Consulter ${page.label}`} /></div>
          <div className="flex justify-center">{page.editable ? <Check checked={access[page.id].edit} disabled={locked} onChange={(checked) => onChange(setEdit(access, page.id, checked))} label={`Éditer ${page.label}`} /> : <span className="text-[12px] text-[#94A3B8]">—</span>}</div>
        </div>
      ))}
    </div>
  );
}

function ColumnHeader({ label, state, disabled, onChange }: { label: string; state: "on" | "off" | "mixed"; disabled: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-center gap-1">
      <Check checked={state === "on"} mixed={state === "mixed"} disabled={disabled} onChange={onChange} label={`Tout sélectionner ${label}`} />
      <span>{label}</span>
    </label>
  );
}

function Check({ checked, mixed = false, disabled, onChange, label }: { checked: boolean; mixed?: boolean; disabled: boolean; onChange: (checked: boolean) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return <input ref={ref} type="checkbox" aria-label={label} checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-[#059669]" />;
}
