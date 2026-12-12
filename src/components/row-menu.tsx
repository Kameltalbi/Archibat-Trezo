"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";

export type RowAction = {
  label: string;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
};

export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (actions.length === 0) return null;

  return (
    <div ref={root} className="flex justify-end">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          setPosition({ top: rect.bottom + 4, left: rect.right });
          setOpen((value) => !value);
        }}
        className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div role="menu" style={{ top: position.top, left: position.left }} className="fixed z-50 min-w-[200px] -translate-x-full rounded-md border border-[#E2E8F0] bg-white py-1 shadow-lg">
          {actions.map((action) => action.href ? (
            <Link key={action.label} href={action.href} role="menuitem" className={`block px-3 py-2 text-[13px] hover:bg-[#F8FAFC] ${action.danger ? "text-[#DC3545]" : "text-[#1E293B]"}`} onClick={() => setOpen(false)}>
              {action.label}
            </Link>
          ) : (
            <button key={action.label} type="button" role="menuitem" className={`block w-full px-3 py-2 text-left text-[13px] hover:bg-[#F8FAFC] ${action.danger ? "text-[#DC3545]" : "text-[#1E293B]"}`} onClick={() => { setOpen(false); action.onSelect?.(); }}>
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
