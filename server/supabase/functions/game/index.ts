// Table Top Sabacc: the `game` edge function.
// Wraps server/core.js with a Supabase database store.
// Deploy with engine.js and core.js copied beside this file (tools/build.py does it).
import { createClient } from "jsr:@supabase/supabase-js@2";
import "./engine.js";
import "./core.js";

const E = (globalThis as any).SabaccEngine;
const { createCore } = (globalThis as any).SabaccCore;
const URL = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ALLOWED = ["https://ajredfernmedia.github.io", "http://localhost:8787"];

const must = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };

const store = {
  async getProfile(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id)) return null;
    return must(await db.from("profiles").select("*").eq("id", id).maybeSingle());
  },
  async insertProfile(d: Record<string, unknown>) { return must(await db.from("profiles").insert(d).select("*").single()); },
  async updateProfile(id: string, d: Record<string, unknown>) { must(await db.from("profiles").update({ ...d, updated_at: new Date().toISOString() }).eq("id", id)); },
  async findProfileByMove(h: string) { return must(await db.from("profiles").select("*").eq("move_hash", h).maybeSingle()); },
  async addStats(id: string, d: Record<string, number>) { must(await db.rpc("add_stats", { p: id, d })); },
  async getSession(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id)) return null;
    return must(await db.from("sessions").select("*").eq("id", id).maybeSingle());
  },
  async findLiveSession(code: string) { return must(await db.from("sessions").select("*").eq("code", code).neq("status", "ended").maybeSingle()); },
  async insertSession(r: Record<string, unknown>) { return must(await db.from("sessions").insert(r).select("*").single()); },
  async updateSession(id: string, v: number, patch: Record<string, unknown>) {
    const rows = must(await db.from("sessions").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("version", v).select("id")) as unknown[];
    return rows.length === 1;
  },
  async expireOld(ms: number) {
    must(await db.from("sessions").update({ status: "ended" }).neq("status", "ended").lt("updated_at", new Date(Date.now() - ms).toISOString()));
  },
  async touch(sid: string, pid: string) {
    must(await db.from("presence").upsert({ session_id: sid, profile_id: pid, last_seen: new Date().toISOString() }));
  },
  async presence(sid: string) {
    const rows = must(await db.from("presence").select("profile_id,last_seen").eq("session_id", sid)) as { profile_id: string; last_seen: string }[];
    return Object.fromEntries(rows.map((r) => [r.profile_id, Date.parse(r.last_seen)]));
  },
  async broadcast(sid: string, v: number) {
    await fetch(`${URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ messages: [{ topic: `s:${sid}`, event: "bump", payload: { v } }] }),
    });
  },
};
const core = createCore(store, E);

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Not found", { status: 404, headers: cors });
  let body: unknown;
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Bad request." }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } }); }
  const out = await core.handle(body);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { ...cors, "Content-Type": "application/json" } });
});
