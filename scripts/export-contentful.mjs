// Read-only export of Contentful entries (including drafts) to scripts/export/*.json
// Usage (from repo root): node scripts/export-contentful.mjs
// Reads CONTENTFUL_SPACE_ID and CONTENTFUL_MANAGEMENT_API_ACCESS_TOKEN from .env.local.
// Never writes to Supabase and never prints secret values.

import contentfulManagement from "contentful-management";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "scripts", "export");
const LOCALE = "en-US";
const ENV_ID = "master";
const PAGE = 100;

const envFile = join(ROOT, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);
for (const name of ["CONTENTFUL_SPACE_ID", "CONTENTFUL_MANAGEMENT_API_ACCESS_TOKEN"]) {
  if (!process.env[name]) {
    console.error(`Missing required env var: ${name}`);
    process.exit(1);
  }
}

// Contentful field id -> column name in supabase/migrations/001_catalog.sql
const MODELS = {
  product: {
    file: "products.json",
    fields: {
      name: "name", slug: "slug", price: "price", originalPrice: "original_price",
      mainImage: "main_image", galleryImages: "gallery_images", category: "category",
      subcategory: "subcategory", sizes: "sizes", colors: "colors",
      colorSwatches: "color_swatches", shortDescription: "short_description",
      longDescription: "long_description", sizingAndFit: "sizing_and_fit",
      materialsAndCare: "materials_and_care", stock: "stock", isFeatured: "is_featured",
      displayOnHomepage: "display_on_homepage", rating: "rating", reviewCount: "review_count",
    },
  },
  featuredOffer: {
    file: "featured_offers.json",
    fields: { title: "title", ctaButtonText: "cta_button_text", ctaLink: "cta_link", image: "image" },
  },
  lookbook: {
    file: "lookbook.json",
    fields: {
      title: "title", subtitle: "subtitle", ctaButtonText: "cta_button_text",
      ctaLink: "cta_link", backgroundImage: "background_image",
    },
  },
  socialPost: {
    file: "social_posts.json",
    fields: { image: "image", postLink: "post_link" },
  },
};

function statusOf(sys) {
  if (sys.archivedVersion != null) return "archived";
  if (sys.publishedVersion == null) return "draft";
  return sys.version >= sys.publishedVersion + 2 ? "changed" : "published";
}

function toRecord(entry, model) {
  const rec = {
    contentful_id: entry.sys.id,
    status: statusOf(entry.sys),
    contentful_created_at: entry.sys.createdAt ?? null,
    contentful_updated_at: entry.sys.updatedAt ?? null,
  };
  const raw = entry.fields ?? {};
  for (const [src, col] of Object.entries(model.fields)) {
    const v = raw[src]?.[LOCALE];
    rec[col] = v === undefined ? null : v;
  }
  rec._unmapped_fields = Object.keys(raw).filter((k) => !(k in model.fields));
  // fields present but with no en-US value (other locale only)
  rec._missing_locale_fields = Object.keys(raw).filter(
    (k) => k in model.fields && raw[k]?.[LOCALE] === undefined
  );
  return rec;
}

async function fetchAll(env, contentType) {
  const items = [];
  let skip = 0;
  let total = Infinity;
  while (skip < total) {
    const res = await env.getEntries({
      content_type: contentType, limit: PAGE, skip, order: "sys.createdAt,sys.id",
    });
    total = res.total;
    items.push(...res.items);
    skip += PAGE;
    if (skip < total) await new Promise((r) => setTimeout(r, 150));
  }
  if (items.length !== total) {
    throw new Error(`${contentType}: fetched ${items.length} but total is ${total}`);
  }
  return items;
}

const { createClient } = contentfulManagement;
const client = createClient({ accessToken: process.env.CONTENTFUL_MANAGEMENT_API_ACCESS_TOKEN });
const space = await client.getSpace(process.env.CONTENTFUL_SPACE_ID);
const env = await space.getEnvironment(ENV_ID);

mkdirSync(OUT_DIR, { recursive: true });
const data = {};
for (const [type, model] of Object.entries(MODELS)) {
  const entries = await fetchAll(env, type);
  data[type] = entries.map((e) => toRecord(e, model));
  writeFileSync(join(OUT_DIR, model.file), JSON.stringify(data[type], null, 2) + "\n");
}

// ----------------------------- VALIDATION REPORT -----------------------------
const out = [];
const log = (s = "") => out.push(s);
const isStr = (v) => typeof v === "string" && v.trim() !== "";
const blank = (v) => v == null || (typeof v === "string" && v.trim() === "");
const label = (r) => r.slug || r.contentful_id;

log("=== VALIDATION REPORT ===");
log(`Environment: ${ENV_ID}, locale: ${LOCALE}`);
log("\n1. Entries per content type");
for (const [type, recs] of Object.entries(data)) {
  const c = { published: 0, changed: 0, draft: 0, archived: 0 };
  recs.forEach((r) => c[r.status]++);
  log(`  ${type}: total ${recs.length} | published ${c.published} | changed ${c.changed} | draft ${c.draft} | archived ${c.archived}` +
      ` (live incl. changed: ${c.published + c.changed})`);
}

const products = data.product;

log("\n2. Duplicate slugs among products");
const bySlug = new Map();
products.forEach((p) => {
  if (isStr(p.slug)) bySlug.set(p.slug, [...(bySlug.get(p.slug) ?? []), p.contentful_id]);
});
const dups = [...bySlug].filter(([, ids]) => ids.length > 1);
if (!dups.length) log("  none");
dups.forEach(([s, ids]) => log(`  "${s}" -> ${ids.join(", ")}`));

log("\n3. Products missing slug, name, price or main_image");
let missing = 0;
products.forEach((p) => {
  const m = ["slug", "name", "price", "main_image"].filter((f) => blank(p[f]));
  if (m.length) { missing++; log(`  ${p.contentful_id} (${p.slug ?? "no slug"}) [${p.status}]: ${m.join(", ")}`); }
});
if (!missing) log("  none");

log("\n4. Image hosts (ctfassets vs cloudinary)");
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return "invalid-url"; } };
const imgs = [];
const addImg = (type, r, field, v) => { if (isStr(v)) imgs.push({ type, id: label(r), field, host: hostOf(v) }); };
products.forEach((p) => {
  addImg("product", p, "main_image", p.main_image);
  (Array.isArray(p.gallery_images) ? p.gallery_images : []).forEach((u) => addImg("product", p, "gallery_images", u));
});
data.featuredOffer.forEach((r) => addImg("featuredOffer", r, "image", r.image));
data.lookbook.forEach((r) => addImg("lookbook", r, "background_image", r.background_image));
data.socialPost.forEach((r) => addImg("socialPost", r, "image", r.image));
const hostCounts = {};
imgs.forEach((i) => (hostCounts[i.host] = (hostCounts[i.host] ?? 0) + 1));
log(`  total image URLs: ${imgs.length}`);
Object.entries(hostCounts).forEach(([h, n]) => log(`  ${h}: ${n}`));
const ctf = imgs.filter((i) => i.host.endsWith("ctfassets.net"));
log(`  still on images.ctfassets.net: ${ctf.length}`);
const ctfBy = new Map();
ctf.forEach((i) => { const k = `${i.type} ${i.id}`; ctfBy.set(k, (ctfBy.get(k) ?? 0) + 1); });
ctfBy.forEach((n, k) => log(`    ${k}: ${n}`));
const odd = imgs.filter((i) => !i.host.endsWith("ctfassets.net") && i.host !== "res.cloudinary.com");
if (odd.length) log(`  other hosts: ${odd.length} (${[...new Set(odd.map((i) => i.host))].join(", ")})`);

log("\n5. sizes / colors / color_swatches shape problems");
let shape = 0;
const flag = (p, f, why) => { shape++; log(`  ${label(p)}: ${f} ${why}`); };
products.forEach((p) => {
  for (const f of ["sizes", "colors"]) {
    if (p[f] == null) continue;
    if (!Array.isArray(p[f])) flag(p, f, `is ${typeof p[f]}, expected array`);
    else if (!p[f].every(isStr)) flag(p, f, "contains non-string or empty items");
  }
  const sw = p.color_swatches;
  if (sw != null) {
    if (!Array.isArray(sw)) flag(p, "color_swatches", `is ${typeof sw}, expected array`);
    else sw.forEach((s, i) => {
      if (!s || typeof s !== "object" || !isStr(s.name) || !isStr(s.hex)) flag(p, `color_swatches[${i}]`, "not {name, hex} strings");
      else if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.hex.trim())) flag(p, `color_swatches[${i}]`, "hex is not a #rgb/#rrggbb value");
    });
  }
  if (Array.isArray(p.colors) && Array.isArray(p.color_swatches) && p.color_swatches.length && p.colors.length !== p.color_swatches.length)
    flag(p, "colors vs color_swatches", `length differs (${p.colors.length} vs ${p.color_swatches.length})`);
});
if (!shape) log("  none");

log("\n6. Unexpected fields (not in target schema) / fields lacking an en-US value");
let unexpected = 0;
for (const [type, recs] of Object.entries(data)) {
  const names = new Set();
  recs.forEach((r) => r._unmapped_fields.forEach((f) => names.add(f)));
  if (names.size) { unexpected++; log(`  ${type}: ${[...names].join(", ")}`); }
  const noLoc = recs.filter((r) => r._missing_locale_fields.length);
  if (noLoc.length) log(`  ${type}: ${noLoc.length} entries have fields with no ${LOCALE} value (e.g. ${noLoc[0].contentful_id}: ${noLoc[0]._missing_locale_fields.join(", ")})`);
}
if (!unexpected) log("  no unexpected fields");

log("\n7. Stock values");
const badStock = products.filter((p) => p.stock != null && !(Number.isInteger(p.stock) && p.stock >= 0));
const nullStock = products.filter((p) => p.stock == null);
log(badStock.length ? `  NOT non-negative integers: ${badStock.map((p) => `${label(p)}=${JSON.stringify(p.stock)}`).join(", ")}` : "  all present stock values are non-negative integers");
log(`  null stock: ${nullStock.length}${nullStock.length ? " (" + nullStock.map(label).join(", ") + ")" : ""}`);

log("\n8. Import risks vs 001_catalog.sql");
const risks = [];
if (dups.length) risks.push(`${dups.length} duplicate product slug(s) violate UNIQUE`);
const nullSlug = products.filter((p) => blank(p.slug)).length;
if (nullSlug) risks.push(`${nullSlug} product(s) with empty slug (NOT NULL)`);
const nullName = products.filter((p) => blank(p.name)).length;
if (nullName) risks.push(`${nullName} product(s) with empty name (NOT NULL)`);
const badPrice = products.filter((p) => typeof p.price !== "number" || p.price < 0).length;
if (badPrice) risks.push(`${badPrice} product(s) with missing/negative/non-numeric price (NOT NULL, >= 0)`);
const badOrig = products.filter((p) => p.original_price != null && (typeof p.original_price !== "number" || p.original_price < 0)).length;
if (badOrig) risks.push(`${badOrig} product(s) with invalid original_price`);
if (nullStock.length) risks.push(`${nullStock.length} product(s) with null stock (column NOT NULL; import must decide a value, not guessed here)`);
if (badStock.length) risks.push(`${badStock.length} product(s) with invalid stock (CHECK stock >= 0, integer)`);
if (shape) risks.push(`${shape} sizes/colors/color_swatches shape issue(s)`);
for (const f of ["rating", "review_count", "is_featured", "display_on_homepage"]) {
  const n = products.filter((p) => p[f] == null).length;
  if (n) risks.push(`${n} product(s) with null ${f} (column NOT NULL with default; import must omit or default it)`);
}
if (data.lookbook.length > 1) risks.push(`${data.lookbook.length} lookbook entries but table allows one row (singleton)`);
const noTitle = [...data.lookbook, ...data.featuredOffer].filter((r) => blank(r.title)).length;
if (noTitle) risks.push(`${noTitle} lookbook/offer entr(ies) with empty title (NOT NULL)`);
const nonLive = Object.values(data).flat().filter((r) => r.status === "draft" || r.status === "archived").length;
if (nonLive) risks.push(`${nonLive} draft/archived entr(ies) would go live if imported blindly; decide whether to import them`);
if (ctf.length) risks.push(`${ctf.length} image URL(s) still on ctfassets.net`);
if (!risks.length) log("  none detected");
risks.forEach((r) => log(`  - ${r}`));

console.log(out.join("\n"));
console.log(`\nFiles written to ${OUT_DIR}`);
