// Table Top Sabacc: the `admin` edge function, used only by admin.html.
// A request is answered only if it carries a Supabase sign-in that
// 1. is valid (checked with Supabase Auth, not just decoded),
// 2. was completed with the authenticator code (aal2), and
// 3. belongs to an account in the admins table.
// Deploy with engine.js, nights.js, core.js, admin.js and store.ts beside this file, verify_jwt off
// (the check below is stricter than the gateway's).
import "./engine.js";
import "./shift.js";
import "./redlion.js";
import "./spike.js";
import "./achievements.js";
import "./secrets.js";
import "./nights.js";
import "./awards.js";
import "./core.js";
import "./admin.js";
import { db, store } from "./store.ts";

const E = (globalThis as any).SabaccEngine;
const core = (globalThis as any).SabaccCore.createCore(store, E);
const admin = (globalThis as any).SabaccAdmin.createAdmin(store, E, core);
const ALLOWED = ["https://ajredfernmedia.github.io"];

function claims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4)));
  } catch { return {}; }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(404, { error: "Not found." });

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return reply(401, { error: "Please sign in again.", code: "signin" });
  if (claims(token).aal !== "aal2") return reply(401, { error: "Enter your authenticator code to continue.", code: "mfa" });
  const ok = await db.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (ok.error || !ok.data) return reply(403, { error: "This account is not an administrator.", code: "notadmin" });

  let body: unknown;
  try { body = await req.json(); } catch { return reply(400, { error: "Bad request." }); }
  const out = await admin.handle(body, { id: data.user.id, email: data.user.email });
  return reply(out.status, out.body);
});
