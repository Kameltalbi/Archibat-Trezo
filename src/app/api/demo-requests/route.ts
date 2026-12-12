import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseDemoRequest } from "@/lib/demo-request";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "La demande est illisible." }, { status: 400 });
  }

  const parsed = parseDemoRequest(body);
  if (parsed.status === "invalid") {
    return NextResponse.json({ error: parsed.message }, { status: 400 });
  }
  if (parsed.status === "spam") {
    return NextResponse.json({ ok: true });
  }

  const recent = await prisma.demoRequest.count({
    where: {
      email: parsed.value.email,
      createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
    },
  });
  if (recent >= 3) {
    return NextResponse.json({ error: "Trop de demandes pour cette adresse. Réessayez plus tard." }, { status: 429 });
  }

  await prisma.demoRequest.create({
    data: {
      ...parsed.value,
      consentAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
