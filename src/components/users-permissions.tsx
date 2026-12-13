"use client";

import { FormEvent, useEffect, useState } from "react";
import { ROLE_LABELS, roleAccess, type AccessMap, type Role } from "@/lib/access";
import { formatDate } from "@/lib/finance";
import { PermissionMatrix } from "@/components/permission-matrix";
import { loadAccess } from "@/lib/use-access";

type Account = { id: string; name: string; email: string; phone: string | null; role: Role; active: boolean; lastLoginAt: string | null; access: AccessMap };

const blank = { id: "", name: "", email: "", phone: "", role: "COMMERCIAL" as Role, active: true, access: roleAccess("COMMERCIAL") };

export function UsersPermissions({ onMessage }: { onMessage: (message: string) => void }) {
  const [users, setUsers] = useState<Account[]>([]);
  const [form, setForm] = useState(blank);
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");

  async function reload() {
    const response = await fetch("/api/v1/users");
    setUsers(response.ok ? await response.json() : []);
  }
  useEffect(() => { void reload(); }, []);

  function edit(user: Account) {
    setForm({ id: user.id, name: user.name, email: user.email, phone: user.phone ?? "", role: user.role, active: user.active, access: user.access });
    setOpen(true);
    setLink("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const payload = { name: form.name, email: form.email, phone: form.phone, role: form.role, active: form.active, access: form.access };
    const response = await fetch("/api/v1/users", { method: form.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form.id ? { id: form.id, ...payload } : payload) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { onMessage(result.error || "Enregistrement impossible."); return; }
    setLink(result.setupPath ? `${window.location.origin}${result.setupPath}` : "");
    onMessage(form.id ? "Utilisateur enregistré." : "Utilisateur créé. Transmettez le lien de première connexion.");
    setForm(blank);
    setOpen(false);
    await reload();
    void loadAccess(true);
  }

  async function toggle(user: Account) {
    const response = await fetch("/api/v1/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id, active: !user.active }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { onMessage(result.error || "Modification impossible."); return; }
    onMessage(user.active ? "Utilisateur désactivé." : "Utilisateur activé.");
    await reload();
  }

  async function revoke(user: Account) {
    const response = await fetch("/api/v1/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id, action: "revoke-password" }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { onMessage(result.error || "Révocation impossible."); return; }
    setLink("");
    onMessage(result.revoked ? "Lien de mot de passe révoqué." : "Aucun lien en attente.");
  }

  async function reset(user: Account) {
    const response = await fetch("/api/v1/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id, action: "reset-password" }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { onMessage(result.error || "Lien impossible."); return; }
    setLink(`${window.location.origin}${result.setupPath}`);
    onMessage("Lien de réinitialisation créé. Il n’est pas envoyé par e-mail.");
  }

  return (
    <div className="rounded-md border border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3">
        <h2 className="text-[16px] font-semibold text-[#1E293B]">Utilisateurs et permissions</h2>
        <button type="button" onClick={() => { setForm(blank); setOpen(true); setLink(""); }} className="h-9 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white">Ajouter un utilisateur</button>
      </div>
      {link && <p className="border-b border-[#E2E8F0] px-4 py-3 text-[13px] break-all text-[#1E293B]">Lien sécurisé : {link}</p>}
      <div className="hidden md:grid md:grid-cols-[1.2fr_1.3fr_.9fr_.6fr_.8fr_.9fr] border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[12px] font-medium text-[#64748B]">
        <div>Nom et prénom</div><div>Adresse e-mail</div><div>Rôle</div><div>Statut</div><div>Dernière connexion</div><div>Actions</div>
      </div>
      {users.map((user) => (
        <div key={user.id} className="grid grid-cols-1 gap-2 border-b border-[#E2E8F0] px-4 py-3 text-[13px] md:grid-cols-[1.2fr_1.3fr_.9fr_.6fr_.8fr_.9fr] md:items-center">
          <div className="font-medium">{user.name}</div>
          <div className="break-all text-[#475569]">{user.email}</div>
          <div>{ROLE_LABELS[user.role]}</div>
          <div>{user.active ? "Actif" : "Inactif"}</div>
          <div>{user.lastLoginAt ? formatDate(user.lastLoginAt) : "—"}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => edit(user)} className="h-8 rounded-md border border-[#E2E8F0] px-2">Modifier</button>
            <button type="button" onClick={() => void reset(user)} className="h-8 rounded-md border border-[#E2E8F0] px-2">Lien mot de passe</button>
            <button type="button" onClick={() => void revoke(user)} className="h-8 rounded-md border border-[#E2E8F0] px-2">Révoquer le lien</button>
            <button type="button" onClick={() => void toggle(user)} className="h-8 rounded-md border border-[#E2E8F0] px-2">{user.active ? "Désactiver" : "Activer"}</button>
          </div>
        </div>
      ))}
      {open && (
        <form onSubmit={save} className="space-y-4 border-t border-[#E2E8F0] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-[13px] font-medium">Nom et prénom<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
            <label className="text-[13px] font-medium">Adresse e-mail<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
            <label className="text-[13px] font-medium">Téléphone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3" /></label>
            <label className="text-[13px] font-medium">Rôle
              <select value={form.role} onChange={(event) => { const role = event.target.value as Role; setForm({ ...form, role, access: roleAccess(role) }); }} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3">
                <option value="ADMIN">Admin</option>
                <option value="COMMERCIAL">Responsable commercial</option>
                <option value="FINANCE">Responsable finance</option>
              </select>
            </label>
            <label className="text-[13px] font-medium">Statut
              <select value={form.active ? "actif" : "inactif"} onChange={(event) => setForm({ ...form, active: event.target.value === "actif" })} className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] px-3">
                <option value="actif">Actif</option>
                <option value="inactif">Inactif</option>
              </select>
            </label>
          </div>
          <PermissionMatrix access={form.access} locked={form.role === "ADMIN"} onChange={(access) => setForm({ ...form, access })} />
          <div className="flex flex-wrap justify-end gap-2">
            {form.role !== "ADMIN" && <button type="button" onClick={() => setForm({ ...form, access: roleAccess(form.role) })} className="h-10 rounded-md border border-[#E2E8F0] px-3 text-[13px]">Rétablir les permissions du rôle</button>}
            <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-md border border-[#E2E8F0] px-3 text-[13px]">Annuler</button>
            <button className="h-10 rounded-md bg-[#059669] px-3 text-[13px] font-medium text-white">Enregistrer</button>
          </div>
        </form>
      )}
    </div>
  );
}
