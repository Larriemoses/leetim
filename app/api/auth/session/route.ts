import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  return NextResponse.json(user
    ? { authenticated: true, email: user.email }
    : { authenticated: false });
}
