import { NextResponse } from "next/server";
import { z } from "zod";
import { accessCookie, getPublicAuthClient } from "@/lib/auth";

const credentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(1_024),
});

export async function POST(request: Request) {
  try {
    const client = getPublicAuthClient();
    if (!client) return NextResponse.json({ error: "Supabase Auth is not configured" }, { status: 503 });
    const credentials = credentialsSchema.parse(await request.json());
    const { data, error } = await client.auth.signInWithPassword(credentials);
    if (error || !data.user || !data.session) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    const response = NextResponse.json({ authenticated: true, email: data.user.email });
    response.cookies.set(accessCookie, data.session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: data.session.expires_in,
    });
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof z.ZodError ? "Enter a valid email and password" : "Unable to sign in" },
      { status: 400 },
    );
  }
}
