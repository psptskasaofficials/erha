import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const allowedOrigin = (origin: string | null): origin is string =>
  !!origin && (origin === "https://kitapandu.id" || origin === "https://www.kitapandu.id" ||
    /^https:\/\/[a-z0-9-]+\.kitapandu\.pages\.dev$/.test(origin));
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin", "Content-Type": "application/json",
  "Cache-Control": "public, max-age=60, s-maxage=60"
});
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (!allowedOrigin(origin)) return new Response(null, { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "GET") return new Response(JSON.stringify({ error: "Metode tidak diizinkan." }), {
    status: 405, headers: cors(origin)
  });
  const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return new Response(JSON.stringify({ error: "Layanan belum tersedia." }), {
    status: 503, headers: cors(origin)
  });
  const endpoint = new URL("/rest/v1/landing_editor_products?select=slug,name,category,short_description,description,content,status&status=eq.published&order=created_at.asc", url);
  const response = await fetch(endpoint, { headers: {
    apikey: service, Authorization: "Bearer " + service
  }});
  if (!response.ok) return new Response(JSON.stringify({ error: "Daftar produk belum dapat dimuat." }), {
    status: 502, headers: cors(origin)
  });
  const rows = await response.json();
  const products = rows.map((product: Record<string, unknown>) => {
    const rawContent = product.content && typeof product.content === "object" ? product.content as Record<string, unknown> : {};
    return { ...product, content: { sections: Array.isArray(rawContent.sections) ? rawContent.sections : [] } };
  });
  return new Response(JSON.stringify({ products }), { status: 200, headers: cors(origin) });
});