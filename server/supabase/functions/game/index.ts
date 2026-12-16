// Table Top Sabacc: the `game` edge function, used by every phone.
// Wraps server/core.js with the database store. Deploy with engine.js, core.js
// and store.ts beside this file (tools/build.py copies them), verify_jwt off.
import "./engine.js";
import "./nights.js";
import "./core.js";
import { store } from "./store.ts";

const E = (globalThis as any).SabaccEngine;
const core = (globalThis as any).SabaccCore.createCore(store, E);
const ALLOWED = ["https://ajredfernmedia.github.io", "http://localhost:8787"];

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // GET ?op=stats.get&pid=...&check=... : read-only player stats for the Home Screen widget
  if (req.method === "GET") {
    const u = new URL(req.url);
    if (u.searchParams.get("op") !== "stats.get") return new Response("Not found", { status: 404, headers: cors });
    const out = await core.handle({ op: "stats.get", pid: u.searchParams.get("pid") || "", check: u.searchParams.get("check") || "" });
    return new Response(JSON.stringify(out.body), { status: out.status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "max-age=300" } });
  }
  if (req.method !== "POST") return new Response("Not found", { status: 404, headers: cors });
  let body: unknown;
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Bad request." }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } }); }
  const out = await core.handle(body);
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { ...cors, "Content-Type": "application/json" } });
});
