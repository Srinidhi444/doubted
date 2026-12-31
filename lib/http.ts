import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { AppError } from "./errors";
import { hashIp, hashToken, newToken } from "./hash";
import type { Visitor } from "./service";

const VISITOR_COOKIE = "visitor";
const OWNER_COOKIE = "owner";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60 * 24 * 400, // the longest browsers allow
} as const;

function ipSecret(): string {
  const secret = process.env.IP_HASH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production")
    throw new Error("IP_HASH_SECRET must be set to at least 32 characters");
  return "local-development-only";
}

/** Reads who is asking. Safe in server components, which can't set cookies. */
export async function readVisitor(): Promise<Visitor> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  // Vercel overwrites these headers, so a client can't choose its own address.
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const id = jar.get(VISITOR_COOKIE)?.value;
  return {
    visitor: id ? hashToken(id) : "none",
    ip: hashIp(ip, ipSecret()),
    ownerToken: jar.get(OWNER_COOKIE)?.value ?? null,
  };
}

/** Like readVisitor, but gives a new visitor an id. Route handlers only. */
export async function ensureVisitor(): Promise<Visitor> {
  const jar = await cookies();
  if (!jar.get(VISITOR_COOKIE)) jar.set(VISITOR_COOKIE, newToken(), cookieOptions);
  return readVisitor();
}

export async function rememberOwner(token: string) {
  (await cookies()).set(OWNER_COOKIE, token, cookieOptions);
}
export async function forgetOwner() {
  (await cookies()).delete(OWNER_COOKIE);
}

/** Wraps a route handler with a same-origin check and friendly JSON errors. */
export function route<C>(handler: (req: NextRequest, ctx: C) => Promise<unknown>) {
  return async (req: NextRequest, ctx: C) => {
    try {
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.get("host"))
          throw new AppError("forbidden");
      }
      const body = await handler(req, ctx);
      return NextResponse.json(body ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof AppError)
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
      console.error(error);
      return NextResponse.json(
        { error: "Something went wrong on our side. Please try again.", code: "server" },
        { status: 500 },
      );
    }
  };
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 4000) throw new AppError("bad_request");
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {}
  throw new AppError("bad_request");
}
