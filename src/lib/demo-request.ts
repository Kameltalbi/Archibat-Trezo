import { z } from "zod";

export const DEMO_SECTORS = [
  { id: "construction", label: "Entreprise de construction" },
  { id: "industry", label: "Industriel ou fabricant" },
  { id: "materials", label: "Distributeur de matériaux" },
  { id: "architecture", label: "Architecte" },
  { id: "engineering", label: "Bureau d’études" },
  { id: "other", label: "Autre" },
] as const;

const sectorIds = DEMO_SECTORS.map((sector) => sector.id);

const MIN_FILL_MS = 2_000;
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const demoRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Indiquez votre nom et votre prénom.").max(120),
  company: z.string().trim().min(2, "Indiquez le nom de votre entreprise.").max(160),
  jobTitle: z.string().trim().min(2, "Indiquez votre fonction.").max(120),
  phone: z.string().trim().min(8, "Indiquez un numéro de téléphone valide.").max(32),
  email: z.email("Indiquez une adresse e-mail professionnelle valide.").max(180),
  sector: z.enum(sectorIds, "Sélectionnez un secteur d’activité."),
  message: z.string().trim().max(2000, "Le message ne peut pas dépasser 2 000 caractères.").optional().or(z.literal("")),
  consent: z.literal(true, "Le consentement au traitement des données est requis."),
  openedAt: z.number().int(),
  website: z.string().max(200).optional().or(z.literal("")),
});

export type DemoRequestInput = z.infer<typeof demoRequestSchema>;

export type ParsedDemoRequest =
  | { status: "spam" }
  | { status: "invalid"; message: string }
  | {
      status: "ok";
      value: {
        fullName: string;
        company: string;
        jobTitle: string;
        phone: string;
        email: string;
        sector: (typeof sectorIds)[number];
        message: string | null;
      };
    };

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "La demande est incomplète.";
}

export function parseDemoRequest(input: unknown, now = Date.now()): ParsedDemoRequest {
  const parsed = demoRequestSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid", message: firstIssue(parsed.error) };

  const data = parsed.data;
  if (data.website && data.website.trim() !== "") return { status: "spam" };

  const elapsed = now - data.openedAt;
  if (elapsed < MIN_FILL_MS) {
    return { status: "invalid", message: "Veuillez vérifier les informations avant d’envoyer la demande." };
  }
  if (elapsed > MAX_AGE_MS || elapsed < -60_000) {
    return { status: "invalid", message: "Le formulaire a expiré. Rouvrez-le puis renvoyez votre demande." };
  }

  const digits = data.phone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) {
    return { status: "invalid", message: "Indiquez un numéro de téléphone valide." };
  }

  return {
    status: "ok",
    value: {
      fullName: data.fullName.replace(/[<>]/g, ""),
      company: data.company.replace(/[<>]/g, ""),
      jobTitle: data.jobTitle.replace(/[<>]/g, ""),
      phone: data.phone.replace(/[^\d+\s.-]/g, "").trim(),
      email: data.email.toLowerCase(),
      sector: data.sector,
      message: data.message && data.message.length > 0 ? data.message.replace(/[<>]/g, "") : null,
    },
  };
}
