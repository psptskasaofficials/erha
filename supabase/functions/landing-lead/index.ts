import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set(["https://kitapandu.id", "https://www.kitapandu.id"]);
const ALLOWED_HOSTNAMES = new Set(["kitapandu.id", "www.kitapandu.id"]);
const MAX_BODY_BYTES = 12_000;
const MAX_LEADS_PER_NPSN_PER_HOUR = 3;

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey",
    "Vary": "Origin",
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > max) return null;
  return cleaned;
}

async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyTurnstile(token: string, secret: string): Promise<boolean> {
  const body = new URLSearchParams({ secret, response: token });
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true && ALLOWED_HOSTNAMES.has(result.hostname) && result.action === "lead_submit";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed" }, 405, origin);

  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  const rateLimitSecret = Deno.env.get("RATE_LIMIT_HMAC_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!turnstileSecret || !rateLimitSecret || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: "Service is not configured" }, 503, origin);
  }

  const contentLength = Number(req.headers.get("Content-Length") || "0");
  if (contentLength > MAX_BODY_BYTES) return jsonResponse({ ok: false, error: "Request too large" }, 413, origin);

  let payload: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return jsonResponse({ ok: false, error: "Request too large" }, 413, origin);
    payload = JSON.parse(raw);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("invalid");
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400, origin);
  }

  if (typeof payload.website === "string" && payload.website.trim() !== "") return jsonResponse({ ok: false, error: "Invalid request" }, 400, origin);
  if (payload.consent !== true) return jsonResponse({ ok: false, error: "Persetujuan diperlukan" }, 400, origin);

  const schoolName = cleanText(payload.school_name, 160);
  const npsn = cleanText(payload.npsn, 8);
  const contactName = cleanText(payload.contact_name, 160);
  const whatsapp = cleanText(payload.whatsapp, 24);
  const interestPackage = cleanText(payload.interest_package, 100);
  const notes = typeof payload.notes === "string" ? payload.notes.trim().slice(0, 1000) : "";
  const turnstileToken = cleanText(payload.turnstile_token, 2048);
  const allowedPackages = new Set([
    "Gratis 1 Minggu (Sekolah Terdaftar)",
    "Akses Tes Rp 100.000 / Siklus",
    "Premium Sekolah Rp 1.000.000 / Tahun (NPSN)",
  ]);

  if (!schoolName || schoolName.length < 2 || !npsn || !/^\d{8}$/.test(npsn)
    || !contactName || contactName.length < 2
    || !whatsapp || !/^[0-9+() .-]{8,24}$/.test(whatsapp)
    || !interestPackage || !allowedPackages.has(interestPackage) || !turnstileToken) {
    return jsonResponse({ ok: false, error: "Periksa kembali data formulir" }, 400, origin);
  }

  try {
    if (!await verifyTurnstile(turnstileToken, turnstileSecret)) {
      return jsonResponse({ ok: false, error: "Verifikasi keamanan gagal. Silakan ulangi." }, 400, origin);
    }

    const windowStart = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString();
    const keyHash = await hmacHex(rateLimitSecret, npsn);
    const adminHeaders = {
      "apikey": serviceRoleKey,
      "Authorization": `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    };

    const rateResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_landing_lead_rate_limit`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ p_key_hash: keyHash, p_window_start: windowStart, p_limit: MAX_LEADS_PER_NPSN_PER_HOUR }),
    });
    if (!rateResponse.ok) return jsonResponse({ ok: false, error: "Layanan sedang bermasalah. Silakan coba kembali." }, 503, origin);
    const hitCount = await rateResponse.json();
    if (Number(hitCount) > MAX_LEADS_PER_NPSN_PER_HOUR) {
      return jsonResponse({ ok: false, error: "Batas pengajuan sementara tercapai." }, 429, origin);
    }

    const insertResponse = await fetch(`${supabaseUrl}/rest/v1/landing_leads`, {
      method: "POST",
      headers: { ...adminHeaders, "Prefer": "return=minimal" },
      body: JSON.stringify({
        school_name: schoolName,
        npsn,
        contact_name: contactName,
        whatsapp,
        interest_package: interestPackage,
        notes: notes || null,
        source: "website",
        landing_path: typeof payload.landing_path === "string" ? payload.landing_path.slice(0, 300) : "/",
        utm_source: typeof payload.utm_source === "string" ? payload.utm_source.slice(0, 200) : null,
        utm_medium: typeof payload.utm_medium === "string" ? payload.utm_medium.slice(0, 200) : null,
        utm_campaign: typeof payload.utm_campaign === "string" ? payload.utm_campaign.slice(0, 200) : null,
        consent_at: new Date().toISOString(),
        sheet_sync_status: "not_configured",
      }),
    });
    if (!insertResponse.ok) return jsonResponse({ ok: false, error: "Data belum berhasil disimpan. Silakan coba kembali." }, 503, origin);
    return jsonResponse({ ok: true }, 200, origin);
  } catch {
    return jsonResponse({ ok: false, error: "Terjadi gangguan. Silakan coba kembali." }, 500, origin);
  }
});
