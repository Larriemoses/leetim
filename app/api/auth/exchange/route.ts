import { NextResponse } from "next/server";
import { z } from "zod";
import { accessCookie, getPublicAuthClient, isAllowedUser } from "@/lib/auth";

const tokenSchema = z.object({ accessToken: z.string().min(100).max(10_000) });

export async function POST(request: Request) {
  try {
    const client = getPublicAuthClient();
    if (!client) return NextResponse.json({ error: "Supabase Auth is not configured" }, { status: 503 });
    const { accessToken } = tokenSchema.parse(await request.json());
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) return NextResponse.json({ error: "Invalid authentication token" }, { status: 401 });
    if (!isAllowedUser(data.user)) {
      return NextResponse.json({ error: "This Google account is not authorized for Leetim" }, { status: 403 });
    }
    const response = NextResponse.json({ authenticated: true, email: data.user.email });
    response.cookies.set(accessCookie, accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 60 * 60,
    });
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof z.ZodError ? "Invalid authentication token" : "Unable to complete sign-in" },
      { status: 400 },
    );
  }
}
