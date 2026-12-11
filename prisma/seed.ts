import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const organization = await prisma.organization.upsert({
    where: { slug: "archibat" },
    update: { name: "Archibat" },
    create: { name: "Archibat", slug: "archibat" },
  });

  await prisma.user.upsert({
    where: { organizationId_email: { organizationId: organization.id, email: "direction@archibat.local" } },
    update: {},
    create: {
      organizationId: organization.id,
      name: "Direction",
      email: "direction@archibat.local",
      passwordHash: await bcrypt.hash("Archibat123", 12),
      role: Role.ADMIN,
    },
  });

  const categories = [
    "Salaires", "CNSS", "Accords de paiement CNSS", "Impôts et taxes", "Impression",
    "Leasing", "Fournisseurs", "Hébergement informatique", "Abonnements", "Télécommunications",
    "Déplacements", "Loyers", "Transport", "Carburant", "Crédits", "Assurances", "Électricité",
    "Sous-traitance", "Autres charges",
  ];

  for (const name of categories) {
    await prisma.expenseCategory.upsert({
      where: { organizationId_name: { organizationId: organization.id, name } },
      update: {},
      create: { organizationId: organization.id, name },
    });
  }

  const paymentMethods = ["Espèces", "Chèque", "Traite", "Virement bancaire", "Carte bancaire", "Autre"];
  for (const name of paymentMethods) {
    await prisma.paymentMethod.upsert({
      where: { organizationId_name: { organizationId: organization.id, name } },
      update: {},
      create: { organizationId: organization.id, name },
    });
  }

  const revenueCategories = ["Ventes de services", "Abonnements", "Prestations ponctuelles", "Autres recettes"];
  for (const name of revenueCategories) {
    await prisma.revenueCategory.upsert({
      where: { organizationId_name: { organizationId: organization.id, name } },
      update: {},
      create: { organizationId: organization.id, name },
    });
  }
}

main().finally(() => prisma.$disconnect());
