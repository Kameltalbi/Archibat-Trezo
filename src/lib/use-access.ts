"use client";

import { useEffect, useState } from "react";
import { hasPermission, type Permission, type Role } from "./permissions";

function isRole(value: unknown): value is Role {
  return value === "ADMIN" || value === "FINANCE" || value === "COMMERCIAL";
}

export function useCan(permission: Permission) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    void fetch("/api/auth/session").then((response) => response.ok ? response.json() : null).then((session) => {
      const role = session?.user?.role;
      setAllowed(isRole(role) && hasPermission(role, permission));
    });
  }, [permission]);
  return allowed;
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
