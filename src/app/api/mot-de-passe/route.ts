import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { consumeAccessToken } from "@/lib/access-token";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({})) as { token?: string; password?: string };
  const token = String(body.token ?? "");
  const password = String(body.password ?? "");
  if (!token || password.length < 8) return NextResponse.json({ error: "Le mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
  const email = await consumeAccessToken(token, await bcrypt.hash(password, 12));
  if (!email) return NextResponse.json({ error: "Ce lien est expiré ou déjà utilisé." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
