import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { organizationSlug, parseRegistration, STARTER_EXPENSE_CATEGORIES, STARTER_PAYMENT_METHODS, STARTER_REVENUE_CATEGORIES } from "@/lib/registration";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "La demande est illisible." }, { status: 400 });
  }

  const parsed = parseRegistration(body);
  if (parsed.status === "spam") return NextResponse.json({ ok: true });
  if (parsed.status === "invalid") return NextResponse.json({ error: parsed.message }, { status: 400 });

  const existing = await prisma.user.findFirst({ where: { email: parsed.value.email }, select: { id: true } });
  if (existing) return NextResponse.json({ error: "Un compte existe déjà avec cette adresse." }, { status: 409 });

  const base = organizationSlug(parsed.value.organizationName);
  let slug = base;
  for (let attempt = 2; attempt < 50 && await prisma.organization.findUnique({ where: { slug }, select: { id: true } }); attempt += 1) {
    slug = `${base}-${attempt}`;
  }

  const passwordHash = await bcrypt.hash(parsed.value.password, 12);
  await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: { name: parsed.value.organizationName, slug },
    });
    await tx.organizationProfile.create({
      data: { organizationId: organization.id, legalName: parsed.value.organizationName, email: parsed.value.email },
    });
    await tx.user.create({
      data: {
        organizationId: organization.id,
        name: parsed.value.name,
        email: parsed.value.email,
        passwordHash,
        role: "ADMIN",
      },
    });
    await tx.expenseCategory.createMany({ data: STARTER_EXPENSE_CATEGORIES.map((name) => ({ organizationId: organization.id, name })) });
    await tx.paymentMethod.createMany({ data: STARTER_PAYMENT_METHODS.map((name) => ({ organizationId: organization.id, name })) });
    await tx.revenueCategory.createMany({ data: STARTER_REVENUE_CATEGORIES.map((name) => ({ organizationId: organization.id, name })) });
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
