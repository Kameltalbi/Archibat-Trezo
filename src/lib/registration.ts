import { z } from "zod";

export const registrationSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom.").max(120),
  email: z.email("Indiquez une adresse e-mail valide.").max(180),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(200),
  organizationName: z.string().trim().min(2, "Indiquez le nom de l’entreprise.").max(160),
  website: z.string().max(200).optional().or(z.literal("")),
});

export type RegistrationInput = {
  name: string;
  email: string;
  password: string;
  organizationName: string;
};

export function parseRegistration(body: unknown):
  | { status: "spam" }
  | { status: "invalid"; message: string }
  | { status: "ok"; value: RegistrationInput } {
  if (body && typeof body === "object" && "website" in body && String((body as { website?: string }).website ?? "").trim()) {
    return { status: "spam" };
  }
  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) return { status: "invalid", message: parsed.error.issues[0]?.message ?? "Vérifiez les informations." };
  return {
    status: "ok",
    value: {
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      organizationName: parsed.data.organizationName,
    },
  };
}

export function organizationSlug(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "organisation";
}

export const STARTER_EXPENSE_CATEGORIES = [
  "Salaires", "CNSS", "Accords de paiement CNSS", "Impôts et taxes", "Impression",
  "Leasing", "Fournisseurs", "Hébergement informatique", "Abonnements", "Télécommunications",
  "Déplacements", "Loyers", "Transport", "Carburant", "Crédits", "Assurances", "Électricité",
  "Sous-traitance", "Autres charges",
];

export const STARTER_PAYMENT_METHODS = ["Espèces", "Chèque", "Traite", "Virement bancaire", "Carte bancaire", "Autre"];

export const STARTER_REVENUE_CATEGORIES = ["Ventes de services", "Abonnements", "Prestations ponctuelles", "Autres recettes"];
