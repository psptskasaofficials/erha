import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ADMIN_EMAILS = new Set(["e.rofiq@gmail.com", "psptskasa.officials@gmail.com"]);
const allowedOrigin = (origin: string | null): origin is string =>
  !!origin && (origin === "https://kitapandu.id" || origin === "https://www.kitapandu.id" ||
    /^https:\/\/[a-z0-9-]+\.kitapandu\.pages\.dev$/.test(origin));
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store"
});
const json = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: cors(origin) });
async function adminEmail(req: Request, url: string, anon: string): Promise<string | null> {
  const match = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const response = await fetch(new URL("/auth/v1/user", url), {
    headers: { apikey: anon, Authorization: "Bearer " + match[1] }
  });
  if (!response.ok) return null;
  const user = await response.json();
  const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
  return email && ADMIN_EMAILS.has(email) && user.email_confirmed_at ? email : null;
}
const validSlug = (v: unknown): v is string =>
  typeof v === "string" && v.length >= 2 && v.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const validText = (v: unknown, max: number, required = false): v is string =>
  typeof v === "string" && v.length <= max && (!required || !!v.trim());
const validProductContent = (value: unknown): value is { sections: Record<string, unknown>[] } => {
  if (!value || typeof value !== "object" || !Array.isArray((value as Record<string, unknown>).sections)) return false;
  const sections = (value as { sections: unknown[] }).sections;
  if (sections.length > 4) return false;
  for (const section of sections) {
    if (!section || typeof section !== "object") return false;
    const item = section as Record<string, unknown>;
    if (item.type === "hero") {
      if (!validText(item.title, 160) || !validText(item.description, 3000)) return false;
    } else if (item.type === "features") {
      if (!validText(item.title, 100) || !Array.isArray(item.items) || item.items.length > 15 ||
        !item.items.every(x => validText(x, 160, true))) return false;
    } else if (item.type === "gallery") {
      if (!validText(item.title, 100) || !Array.isArray(item.items) || item.items.length > 12) return false;
      if (!item.items.every(x => {
        if (!x || typeof x !== "object") return false;
        const photo = x as Record<string, unknown>;
        return validText(photo.src, 1000, true) &&
          (/^https:\/\//.test(photo.src) || /^img\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|gif)$/i.test(photo.src)) &&
          validText(photo.alt, 200) && validText(photo.caption, 200);
      })) return false;
    } else if (item.type === "pricing") {
      if (!validText(item.title, 100) || !Array.isArray(item.items) || item.items.length > 10 ||
        !item.items.every(x => {
          if (!x || typeof x !== "object") return false;
          const price = x as Record<string, unknown>;
          return validText(price.name, 80, true) && validText(price.price, 80, true) &&
            validText(price.description, 180);
        })) return false;
    } else return false;
  }
  return true;
};

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (!allowedOrigin(origin)) return new Response(null, { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Metode tidak diizinkan." }, 405, origin);
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Konfigurasi server belum lengkap." }, 500, origin);
  const email = await adminEmail(req, url, anon);
  if (!email) return json({ error: "Akses administrator tidak valid. Silakan masuk kembali." }, 403, origin);
  const headers = { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" };
  const endpoint = new URL("/rest/v1/landing_editor_products?select=*", url);
  if (req.method === "GET") {
    const response = await fetch(endpoint, { headers: { ...headers, Prefer: "count=none" } });
    if (!response.ok) return json({ error: "Daftar produk belum dapat dimuat." }, 502, origin);
    return json({ products: await response.json() }, 200, origin);
  }
  const raw = await req.text();
  if (raw.length > 16000) return json({ error: "Data produk terlalu besar." }, 413, origin);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: "Format data tidak valid." }, 400, origin); }

  if (body.action === "create") {
    if (!validSlug(body.slug) || !validText(body.name, 120, true) ||
      !validText(body.category, 60, true) || !validText(body.short_description, 240) ||
      !validText(body.description, 5000) || !validProductContent(body.content)) {
      return json({ error: "Periksa kembali nama, alamat singkat, kategori, dan deskripsi produk." }, 400, origin);
    }
    const payload = { slug: body.slug, name: body.name.trim(), category: body.category.trim(),
      short_description: body.short_description.trim(), description: body.description.trim(),
      content: body.content, status: "draft", created_by: email };
    const response = await fetch(endpoint, { method: "POST",
      headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify(payload) });
    if (response.status === 409) return json({ error: "Alamat produk tersebut sudah digunakan. Pilih alamat lain." }, 409, origin);
    if (!response.ok) return json({ error: "Produk belum dapat disimpan. Periksa apakah alamat produk sudah digunakan." }, 502, origin);
    const rows = await response.json();
    return json({ ok: true, product: rows[0] }, 201, origin);
  }

  if (["delete", "archive", "publish", "unpublish"].includes(String(body.action))) {
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id))
      return json({ error: "Identitas produk tidak valid." }, 400, origin);
    const target = new URL("/rest/v1/landing_editor_products?id=eq." + encodeURIComponent(body.id), url);
    if (body.action === "delete") {
      const response = await fetch(target, { method: "DELETE", headers: { ...headers, Prefer: "return=representation" } });
      if (!response.ok) return json({ error: "Produk belum dapat dihapus." }, 502, origin);
      const rows = await response.json();
      if (!rows.length) return json({ error: "Produk tidak ditemukan." }, 404, origin);
      return json({ ok: true, deleted_id: body.id }, 200, origin);
    }
    let patch: Record<string, unknown> = {
      status: body.action === "archive" ? "archived" : body.action === "publish" ? "published" : "draft",
      updated_at: new Date().toISOString()
    };
    if (body.action === "publish") {
      const currentResponse = await fetch(new URL("/rest/v1/landing_editor_products?id=eq." + encodeURIComponent(body.id) + "&select=content", url), { headers });
      if (!currentResponse.ok) return json({ error: "Draft produk belum dapat dibaca." }, 502, origin);
      const currentRows = await currentResponse.json();
      if (!currentRows.length) return json({ error: "Produk tidak ditemukan." }, 404, origin);
      const currentContent = currentRows[0].content && typeof currentRows[0].content === "object" ? currentRows[0].content : {};
      if (Array.isArray(currentContent.draft_sections)) {
        patch.content = { ...currentContent, sections: currentContent.draft_sections };
        delete (patch.content as Record<string, unknown>).draft_sections;
      }
    }
    const response = await fetch(target, { method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify(patch) });
    if (!response.ok) return json({ error: "Status produk belum dapat diperbarui." }, 502, origin);
    const rows = await response.json();
    if (!rows.length) return json({ error: "Produk tidak ditemukan." }, 404, origin);
    return json({ ok: true, product: rows[0] }, 200, origin);
  }

  if (body.action === "update") {
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id))
      return json({ error: "Identitas produk tidak valid." }, 400, origin);
    if (!validText(body.name, 120, true) || !validText(body.category, 60, true) ||
      !validText(body.short_description, 240) || !validText(body.description, 5000) ||
      !validProductContent(body.content))
      return json({ error: "Periksa kembali informasi, susunan halaman, dan galeri produk." }, 400, origin);
    const target = new URL("/rest/v1/landing_editor_products?id=eq." + encodeURIComponent(body.id) + "&select=*", url);
    const currentResponse = await fetch(target, { headers });
    if (!currentResponse.ok) return json({ error: "Data produk belum dapat dibaca." }, 502, origin);
    const currentRows = await currentResponse.json();
    if (!currentRows.length) return json({ error: "Produk tidak ditemukan." }, 404, origin);
    const current = currentRows[0];
    const currentContent = current.content && typeof current.content === "object" ? current.content : {};
    const nextContent = current.status === "published"
      ? { ...currentContent, draft_sections: body.content.sections }
      : { sections: body.content.sections };
    const response = await fetch(target, { method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({ name: body.name.trim(), category: body.category.trim(),
        short_description: body.short_description.trim(), description: body.description.trim(),
        content: nextContent, updated_at: new Date().toISOString() }) });
    if (!response.ok) return json({ error: "Perubahan produk belum dapat disimpan." }, 502, origin);
    const rows = await response.json();
    if (!rows.length) return json({ error: "Produk tidak ditemukan." }, 404, origin);
    return json({ ok: true, product: rows[0] }, 200, origin);
  }
  return json({ error: "Aksi tidak dikenali." }, 400, origin);
});