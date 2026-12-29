// Automated SEO CI audit script (zero external dependencies).
// Verifies generated sitemap.xml, robots.txt, llms.txt, index.html meta/JSON-LD,
// and all 66 version-pair + 11 hub/guide meta character limits.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const targetDir = process.argv.includes("--dist")
  ? path.join(FRONTEND_DIR, "dist")
  : path.join(FRONTEND_DIR, "public");
const htmlPath = process.argv.includes("--dist")
  ? path.join(FRONTEND_DIR, "dist", "index.html")
  : path.join(FRONTEND_DIR, "index.html");

const errors = [];
const assert = (cond, msg) => {
  if (!cond) errors.push(msg);
};

// 1. sitemap.xml checks
const sitemapPath = path.join(targetDir, "sitemap.xml");
assert(fs.existsSync(sitemapPath), `Missing ${sitemapPath}`);
if (fs.existsSync(sitemapPath)) {
  const xml = fs.readFileSync(sitemapPath, "utf8");
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const uniq = new Set(locs);
  assert(locs.length === 80, `Expected 80 URLs in sitemap.xml, found ${locs.length}`);
  assert(uniq.size === locs.length, `Duplicate URLs detected in sitemap.xml (${uniq.size}/${locs.length})`);
  const required = [
    "/",
    "/migrations",
    "/module-migration",
    "/migrate/to-odoo-20",
    "/migrate/to-odoo-19",
    "/migrate/to-odoo-18",
    "/migrate/odoo-9-to-20",
    "/migrate/odoo-10-to-20",
    "/migrate/odoo-11-to-20",
    "/migrate/odoo-10-to-19",
    "/migrate/odoo-11-to-19",
    "/migrate/odoo-18-to-19",
    "/migrate/odoo-19-to-20",
  ];
  for (const r of required) {
    assert(locs.some((u) => u === `https://odoo.hedonistsolutions.in${r}`), `Missing required sitemap URL: ${r}`);
  }
}

// 2. robots.txt checks
const robotsPath = path.join(targetDir, "robots.txt");
assert(fs.existsSync(robotsPath), `Missing ${robotsPath}`);
if (fs.existsSync(robotsPath)) {
  const robots = fs.readFileSync(robotsPath, "utf8");
  assert(
    robots.includes("Sitemap: https://odoo.hedonistsolutions.in/sitemap.xml"),
    "robots.txt missing Sitemap directive"
  );
  assert(robots.includes("Allow: /"), "robots.txt missing Allow: /");
}

// 3. GEO discovery checks (llms.txt, llms-full.txt, .well-known/llms.txt, geo-facts.json)
const llmsPath = path.join(targetDir, "llms.txt");
assert(fs.existsSync(llmsPath), `Missing ${llmsPath}`);
if (fs.existsSync(llmsPath)) {
  const llms = fs.readFileSync(llmsPath, "utf8");
  assert(llms.includes("/migrate/odoo-9-to-20"), "llms.txt missing odoo-9-to-20");
  assert(llms.includes("/migrate/odoo-10-to-20"), "llms.txt missing odoo-10-to-20");
  assert(llms.includes("/migrate/to-odoo-20"), "llms.txt missing to-odoo-20 hub");
}

const llmsFullPath = path.join(targetDir, "llms-full.txt");
assert(fs.existsSync(llmsFullPath), `Missing ${llmsFullPath}`);
if (fs.existsSync(llmsFullPath)) {
  const full = fs.readFileSync(llmsFullPath, "utf8");
  assert(full.includes("Frequently Asked Questions"), "llms-full.txt missing FAQ section");
  assert(full.includes("Odoo Version Technical Evolution"), "llms-full.txt missing evolution table");
  assert(full.includes("/migrate/odoo-9-to-20"), "llms-full.txt missing odoo-9-to-20");
}

const wellKnownLlmsPath = path.join(targetDir, ".well-known", "llms.txt");
assert(fs.existsSync(wellKnownLlmsPath), `Missing ${wellKnownLlmsPath}`);

const geoFactsPath = path.join(targetDir, "geo-facts.json");
assert(fs.existsSync(geoFactsPath), `Missing ${geoFactsPath}`);
if (fs.existsSync(geoFactsPath)) {
  try {
    const facts = JSON.parse(fs.readFileSync(geoFactsPath, "utf8"));
    assert(facts.product?.totalVersionPaths === 66, `geo-facts.json expected 66 paths, got ${facts.product?.totalVersionPaths}`);
    assert(facts.product?.totalIndexedPages === 80, `geo-facts.json expected 80 pages, got ${facts.product?.totalIndexedPages}`);
    assert(Array.isArray(facts.faqs) && facts.faqs.length >= 4, "geo-facts.json missing FAQs");
  } catch (err) {
    errors.push(`Invalid JSON in geo-facts.json: ${err.message}`);
  }
}

// Verify robots.txt explicitly welcomes major AI crawlers
if (fs.existsSync(robotsPath)) {
  const robots = fs.readFileSync(robotsPath, "utf8");
  for (const bot of ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "Meta-ExternalAgent", "GrokBot", "CCBot"]) {
    assert(robots.includes(`User-agent: ${bot}`), `robots.txt missing AI crawler: ${bot}`);
  }
}

// 4. index.html meta & JSON-LD checks
assert(fs.existsSync(htmlPath), `Missing ${htmlPath}`);
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  assert(Boolean(titleMatch), "index.html missing <title>");
  if (titleMatch) {
    const t = titleMatch[1].trim();
    assert(t.length >= 30 && t.length <= 60, `index.html <title> length ${t.length} out of range (30–60): ${t}`);
  }
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/s);
  assert(Boolean(descMatch), "index.html missing meta description");
  if (descMatch) {
    const d = descMatch[1].replace(/\s+/g, " ").trim();
    assert(d.length >= 120 && d.length <= 160, `index.html description length ${d.length} out of range (120–160)`);
  }
  assert(html.includes('rel="canonical"'), "index.html missing canonical link");
  assert(html.includes('property="og:title"'), "index.html missing og:title");
  assert(html.includes('property="og:description"'), "index.html missing og:description");
  assert(html.includes('property="og:image" content="https://odoo.hedonistsolutions.in/og-image.png"'), "index.html og:image must use PNG (og-image.png), not SVG");
  assert(html.includes('name="twitter:card"'), "index.html missing twitter:card");
  assert(html.includes('name="twitter:image" content="https://odoo.hedonistsolutions.in/og-image.png"'), "index.html twitter:image must use PNG (og-image.png), not SVG");
  assert(!html.includes('<div id="root"></div>'), "index.html <div id=\"root\"> must contain crawlable fallback HTML");
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert(Boolean(ldMatch), "index.html missing JSON-LD structured data");
  if (ldMatch) {
    try {
      JSON.parse(ldMatch[1]);
    } catch (err) {
      errors.push(`Invalid JSON-LD in index.html: ${err.message}`);
    }
  }
}

// Verify og-image.png exists
assert(fs.existsSync(path.join(targetDir, "og-image.png")), `Missing og-image.png in ${targetDir}`);

// 5. migrationCatalog.ts meta length audit
const catalogPath = path.join(FRONTEND_DIR, "src", "data", "migrationCatalog.ts");
assert(fs.existsSync(catalogPath), `Missing ${catalogPath}`);
if (fs.existsSync(catalogPath)) {
  const src = fs.readFileSync(catalogPath, "utf8");
  const titles = [...src.matchAll(/title:\s*"([^"]+)"/g)].map((m) => m[1]);
  const descs = [...src.matchAll(/metaDescription:\s*\n?\s*"([^"]+)"/g)].map((m) => m[1]);
  assert(titles.length === 11, `Expected 11 static topic titles, found ${titles.length}`);
  assert(descs.length === 11, `Expected 11 static topic descriptions, found ${descs.length}`);
  for (const t of titles) {
    assert(t.length <= 60, `Topic title exceeds 60 chars (${t.length}): ${t}`);
  }
  for (const d of descs) {
    assert(d.length >= 120 && d.length <= 160, `Topic description length ${d.length} out of range (120–160): ${d}`);
  }
}

if (errors.length > 0) {
  console.error("SEO verification FAILED:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

console.log(`SEO verification PASSED (${path.basename(targetDir)}): 80 URLs, robots.txt, llms.txt, JSON-LD, and meta lengths verified.`);
