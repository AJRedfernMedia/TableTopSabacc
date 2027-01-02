// Table Top Sabacc: the database store used by both edge functions (game and admin).
// tools/build.py copies this file beside each function as store.ts.
import { createClient } from "jsr:@supabase/supabase-js@2";

export const URL = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
export const db = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const must = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const isId = (id: string) => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id);
type Row = Record<string, unknown>;
const RESTORE = new Set(["profiles", "sessions", "nights", "tabletop", "tabletop_claims"]);

export const store = {
  async getProfile(id: string) { return isId(id) ? must(await db.from("profiles").select("*").eq("id", id).maybeSingle()) : null; },
  async insertProfile(d: Row) { return must(await db.from("profiles").insert(d).select("*").single()); },
  async updateProfile(id: string, d: Row) { must(await db.from("profiles").update({ ...d, updated_at: new Date().toISOString() }).eq("id", id)); },
  async findProfileByMove(h: string) { return must(await db.from("profiles").select("*").eq("move_hash", h).maybeSingle()); },
  async findProfileByName(n: string) {
    const rows = must(await db.from("profiles").select("*").eq("kind", "player").ilike("name", n.replace(/[%_\\]/g, (c) => "\\" + c)).limit(1)) as Row[];
    return rows[0] || null;
  },
  async addStats(id: string, d: Record<string, number>) { must(await db.rpc("add_stats", { p: id, d })); },
  async getSession(id: string) { return isId(id) ? must(await db.from("sessions").select("*").eq("id", id).maybeSingle()) : null; },
  async findLiveSession(code: string) { return must(await db.from("sessions").select("*").eq("code", code).neq("status", "ended").maybeSingle()); },
  async insertSession(r: Row) { return must(await db.from("sessions").insert(r).select("*").single()); },
  async updateSession(id: string, v: number, patch: Row) {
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
  // site settings and the admin portal
  async getSettings() {
    const rows = must(await db.from("site_settings").select("key,value")) as { key: string; value: unknown }[];
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  async setSetting(key: string, value: unknown) {
    must(await db.from("site_settings").upsert({ key, value, updated_at: new Date().toISOString() }));
  },
  async listProfiles({ q, limit }: { q?: string; limit?: number }) {
    let x = db.from("profiles").select("*").eq("kind", "player").order("name").limit(limit || 100);
    if (q) x = x.ilike("name", `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`);
    return must(await x) as Row[];
  },
  async countProfiles() {
    const r = await db.from("profiles").select("id", { count: "exact", head: true }).eq("kind", "player");
    if (r.error) throw r.error;
    return r.count || 0;
  },
  async deleteProfile(id: string) { must(await db.from("profiles").delete().eq("id", id)); },
  async reassignHost(from: string, to: string) { must(await db.from("sessions").update({ host: to }).eq("host", from)); },
  async lastSeenFor(ids: string[]) {
    if (!ids.length) return {};
    const out: Record<string, number> = {};
    for (let i = 0; i < ids.length; i += 200) {
      const rows = must(await db.from("presence").select("profile_id,last_seen").in("profile_id", ids.slice(i, i + 200))) as { profile_id: string; last_seen: string }[];
      rows.forEach((r) => { out[r.profile_id] = Math.max(out[r.profile_id] || 0, Date.parse(r.last_seen)); });
    }
    return out;
  },
  async listSessions({ live, since, member, limit }: { live?: boolean; since?: number | null; member?: string; limit?: number }) {
    let x = db.from("sessions").select("*").order("updated_at", { ascending: false }).limit(limit || 200);
    if (live) x = x.neq("status", "ended");
    if (since) x = x.gte("created_at", new Date(since).toISOString());
    if (member) x = x.contains("members", JSON.stringify([{ pid: member }]));   // jsonb: send JSON, not a Postgres array
    return must(await x) as Row[];
  },
  // Table Top nights
  async insertTabletop(r: Row) { return must(await db.from("tabletop").insert(r).select("*").single()); },
  async getTabletop(id: string) { return isId(id) ? must(await db.from("tabletop").select("*").eq("id", id).maybeSingle()) : null; },
  async updateTabletop(id: string, v: number, patch: Row) {
    const rows = must(await db.from("tabletop").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("version", v).select("id")) as unknown[];
    return rows.length === 1;
  },
  async findTabletopByLink(code: string) {
    const rows = must(await db.from("tabletop").select("*").eq("link_code", code).order("link_expires", { ascending: false }).limit(1)) as Row[];
    return rows[0] || null;
  },
  async linksFor(pid: string) {
    if (!isId(pid)) return [];
    return must(await db.from("tabletop").select("*").eq("link_target", pid).not("link_code", "is", null).gt("link_expires", new Date().toISOString()).limit(5)) as Row[];
  },
  async insertClaim(x: Row) { must(await db.from("tabletop_claims").insert(x)); },
  async findClaim(h: string) { return must(await db.from("tabletop_claims").select("*").eq("hash", h).maybeSingle()); },
  async deleteClaims(game: string, seat: number) { must(await db.from("tabletop_claims").delete().eq("game", game).eq("seat", seat)); },
  async notify(pid: string) {   // a nudge to that player's phone, which then asks the server what is waiting
    await fetch(`${URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ messages: [{ topic: `u:${pid}`, event: "link", payload: {} }] }),
    });
  },
  // Nights History
  async saveNight(r: Row) { return must(await db.from("nights").upsert(r, { onConflict: "ref" }).select("*").single()); },
  async nightByRef(ref: string) { return isId(ref) ? must(await db.from("nights").select("*").eq("ref", ref).maybeSingle()) : null; },
  async getNight(id: string) { return isId(id) ? must(await db.from("nights").select("*").eq("id", id).maybeSingle()) : null; },
  async deleteNight(id: string) { if (isId(id)) must(await db.from("nights").delete().eq("id", id)); },
  async deleteSession(id: string) { if (isId(id)) must(await db.from("sessions").delete().eq("id", id)); },
  async deleteEnded(ids: string[]) {   // only rooms that have ended, checked by the database as it deletes
    const ok = ids.filter(isId);
    return ok.length ? must(await db.from("sessions").delete().in("id", ok).eq("status", "ended").select("id,code")) as Row[] : [];
  },
  async deleteTabletop(id: string) { if (isId(id)) must(await db.from("tabletop").delete().eq("id", id)); },
  async recentNights(n: number) {   // every night, newest first (admin Finished Nights)
    return must(await db.from("nights").select("*").order("ended_at", { ascending: false }).limit(n || 100)) as Row[];
  },
  async nightsFor(pid: string, n: number) {
    if (!isId(pid)) return [];
    return must(await db.from("nights").select("*").contains("pids", JSON.stringify([pid])).order("ended_at", { ascending: false }).limit(n || 100)) as Row[];
  },
  // wrong-code counts (v0.2.20, table code_attempts)
  async codeMisses(keys: string[], win: number) {
    const rows = must(await db.from("code_attempts").select("key,count,since").in("key", keys)) as { key: string; count: number; since: string }[];
    const out: Record<string, { count: number; since: number }> = {};
    rows.forEach((r) => { const t = Date.parse(r.since); if (Date.now() - t < win) out[r.key] = { count: r.count, since: t }; });
    return out;
  },
  async codeMiss(k: string, win: number) { must(await db.rpc("code_miss", { k, win_s: Math.round(win / 1000) })); },
  // the admin portal: a full backup, and the tables a backup holds
  async dumpTable(table: string) {
    const out: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const rows = must(await db.from(table).select("*").range(from, from + 999)) as Row[];
      out.push(...rows); if (rows.length < 1000) break;
    }
    return out;
  },
  // restore from a backup: only these tables, in chunks
  async upsertRows(table: string, rows: Row[], key = "id") {
    if (!RESTORE.has(table)) throw new Error("Not a restorable table.");
    for (let i = 0; i < rows.length; i += 200) must(await db.from(table).upsert(rows.slice(i, i + 200), { onConflict: key }));
  },
  async deleteRows(table: string, keys: string[], key = "id") {
    if (!RESTORE.has(table)) throw new Error("Not a restorable table.");
    for (let i = 0; i < keys.length; i += 200) if (keys.length) must(await db.from(table).delete().in(key, keys.slice(i, i + 200)));
  },
  async sessionsFor(pid: string) {
    if (!isId(pid)) return [];
    return must(await db.from("sessions").select("id,status,host,members").contains("members", JSON.stringify([{ pid }]))) as Row[];
  },
  async insertLog(e: Row) { must(await db.from("admin_log").insert(e)); },
  async listLog(n: number) { return must(await db.from("admin_log").select("at,admin,action,detail").order("id", { ascending: false }).limit(n || 100)); },
};
