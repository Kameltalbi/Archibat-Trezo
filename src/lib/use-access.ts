"use client";

import { useEffect, useState } from "react";
import { resolveAccess, type AccessMap, type Role } from "./access";
import { permissionAllowed, type Permission } from "./permissions";

export type AccessState = {
  ready: boolean;
  role: Role | null;
  name: string;
  signedOut: boolean;
  isSuperAdmin: boolean;
  canManageUsers: boolean;
  access: AccessMap;
};

const empty: AccessState = { ready: false, role: null, name: "", signedOut: false, isSuperAdmin: false, canManageUsers: false, access: resolveAccess("COMMERCIAL", {}) };
const listeners = new Set<(state: AccessState) => void>();
let current = empty;
let pending: Promise<AccessState> | null = null;
let requestId = 0;

function publish(state: AccessState) {
  current = state;
  listeners.forEach((listener) => listener(state));
}

export function loadAccess(force = false) {
  if (!force && pending) return pending;
  const id = ++requestId;
  pending = fetch("/api/v1/access")
    .then(async (response) => {
      if (id !== requestId) return current;
      if (response.status === 401) {
        publish({ ...empty, ready: true, signedOut: true });
        return current;
      }
      const data = response.ok ? await response.json() : null;
      publish(data?.access
        ? { ready: true, role: data.role, name: String(data.name ?? ""), signedOut: false, isSuperAdmin: Boolean(data.isSuperAdmin), canManageUsers: Boolean(data.canManageUsers), access: data.access }
        : { ...empty, ready: true });
      return current;
    })
    .catch(() => {
      if (id === requestId) publish({ ...empty, ready: true });
      return current;
    })
    .finally(() => {
      if (id === requestId) pending = null;
    });
  return pending;
}

export function useAccess() {
  const [state, setState] = useState<AccessState>(current.ready ? current : empty);
  useEffect(() => {
    listeners.add(setState);
    void loadAccess();
    const refresh = () => { void loadAccess(true); };
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      listeners.delete(setState);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return state;
}

export function useCan(permission: Permission) {
  const { ready, role, access } = useAccess();
  if (!ready || !role) return false;
  return permissionAllowed(role, access, permission);
}

export function useExercise() {
  const [exercise, setExercise] = useState<{ name: string; startDate: string; endDate: string } | null>(null);
  useEffect(() => {
    void fetch("/api/v1/summary").then((response) => response.ok ? response.json() : null).then((summary) => {
      if (summary?.exerciseStart && summary?.exerciseEnd) {
        setExercise({ name: summary.exerciseName ?? "Exercice", startDate: summary.exerciseStart, endDate: summary.exerciseEnd });
      }
    });
  }, []);
  return exercise;
}
