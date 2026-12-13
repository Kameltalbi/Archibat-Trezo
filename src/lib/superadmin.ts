export function designatedSuperadminEmail() {
  return (process.env.FINBAT_SUPERADMIN_EMAIL ?? "").trim().toLowerCase();
}

export function canInitializeSuperadmin(email: string) {
  const designated = designatedSuperadminEmail();
  return designated.length > 0 && email.trim().toLowerCase() === designated;
}
