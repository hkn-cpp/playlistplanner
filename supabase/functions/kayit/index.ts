// Hesabı e-posta doğrulaması olmadan açar: Supabase'in hazır posta sunucusu yalnızca proje ekibine posta gönderir.
// Kendi SMTP sunucunu bağlarsan bu işlevi kaldırıp istemcide /auth/v1/signup kullan.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
};
const reply = (status: number, code: string) =>
  new Response(JSON.stringify({ code }), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405, "method");
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, "email");
  if (password.length < 8 || password.length > 72) return reply(400, "password");

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + Deno.env.get("SUPABASE_URL")));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  const { data: allowed, error: limitError } = await db.rpc("signup_allowed", { h: hash });
  if (limitError) { console.error(limitError); return reply(500, "server"); }
  if (!allowed) return reply(429, "limit");

  const { error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (!error) return reply(200, "ok");
  if (error.code === "email_exists") return reply(409, "exists");
  if (error.code === "weak_password") return reply(400, "password");
  if (error.code === "validation_failed") return reply(400, "email");
  console.error(error);
  return reply(500, "server");
});
