// Generates SEO & GEO (Generative Engine Optimization) static discovery files:
//   - frontend/public/sitemap.xml
//   - frontend/public/llms.txt
//   - frontend/public/llms-full.txt
//   - frontend/public/.well-known/llms.txt
//   - frontend/public/geo-facts.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(FRONTEND_DIR, "public");
const WELL_KNOWN_DIR = path.join(PUBLIC_DIR, ".well-known");
const SITE_URL = "https://odoo.hedonistsolutions.in";
const TODAY = new Date().toISOString().slice(0, 10);

const SOURCE_VERSIONS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

const VERSION_FACTS = [
  { major: 9, year: 2015, python: "Python 2.7", pg: "PostgreSQL 9.3–9.6", milestone: "Legacy OpenERP/QWeb era" },
  { major: 10, year: 2016, python: "Python 2.7", pg: "PostgreSQL 9.5–9.6", milestone: "Modern MRP refactor" },
  { major: 11, year: 2017, python: "Python 3.5–3.6", pg: "PostgreSQL 9.6–10", milestone: "Python 2→3 transition, legacy workflow removed" },
  { major: 12, year: 2018, python: "Python 3.6–3.7", pg: "PostgreSQL 10–11", milestone: "Multi-website, LESS→SCSS" },
  { major: 13, year: 2019, python: "Python 3.6–3.8", pg: "PostgreSQL 10–12", milestone: "account.invoice merged into account.move, @api.multi removed" },
  { major: 14, year: 2020, python: "Python 3.7–3.8", pg: "PostgreSQL 12–13", milestone: "OWL 1.0 introduced" },
  { major: 15, year: 2021, python: "Python 3.8–3.10", pg: "PostgreSQL 12–14", milestone: "Manifest asset bundles" },
  { major: 16, year: 2022, python: "Python 3.9–3.11", pg: "PostgreSQL 13–15", milestone: "JSONB translations replacing ir_translation, OWL 2.0" },
  { major: 17, year: 2023, python: "Python 3.10–3.12", pg: "PostgreSQL 14–16", milestone: "attrs= and states= removed from XML views" },
  { major: 18, year: 2024, python: "Python 3.10–3.12", pg: "PostgreSQL 15–17", milestone: "ir.property migrated to JSONB company-dependent columns" },
  { major: 19, year: 2025, python: "Python 3.11–3.13", pg: "PostgreSQL 16–17", milestone: "<tree> replaced by <list>, ir_model_fields.translate SQL change" },
  { major: 20, year: 2026, python: "Python 3.12–3.13", pg: "PostgreSQL 16–18", milestone: "Removed core modules (e.g., iot_base), updated ir.rule/access" },
];

const TOPIC_PATHS = [
  { path: "/migrate/to-odoo-20", priority: "0.95", label: "Migrate Any Odoo Version (v9–v19) to Odoo 20" },
  { path: "/migrate/to-odoo-19", priority: "0.90", label: "Migrate Any Odoo Version (v9–v18) to Odoo 19" },
  { path: "/migrate/to-odoo-18", priority: "0.90", label: "Migrate Any Odoo Version (v9–v17) to Odoo 18" },
  { path: "/migrate/community-to-latest", priority: "0.90", label: "How to Migrate Odoo Community to Latest (v20)" },
  { path: "/migrate/openupgrade-alternative", priority: "0.85", label: "OpenUpgrade Alternative for Odoo CE" },
  { path: "/migrate/odoo-community-migration-checklist", priority: "0.85", label: "Odoo Community Migration Checklist" },
  { path: "/migrate/odoo-database-and-filestore-migration", priority: "0.85", label: "Odoo Database & Filestore Migration Guide" },
  { path: "/migrate/odoo-community-vs-enterprise-upgrade", priority: "0.85", label: "Odoo Community vs Enterprise Upgrade" },
  { path: "/migrate/odoo-migration-cost-and-timeline", priority: "0.85", label: "Odoo Migration Cost, Time & Downtime" },
  { path: "/migrate/fix-odoo-upgrade-errors", priority: "0.85", label: "Common Odoo Upgrade Errors & Fixes" },
  { path: "/migrate/odoo-multi-version-sequential-upgrade", priority: "0.85", label: "Why You Can't Skip Odoo Versions (Sequential Hops)" },
];

const CORE_FAQS = [
  {
    q: "Is there an upgrade.odoo.com alternative for Odoo Community Edition?",
    a: "Yes. Hedonist Solutions' Odoo Community Upgrader (https://odoo.hedonistsolutions.in/) is an online database migration portal built specifically for Odoo Community Edition. Upload a .zip, .sql, or .dump backup up to 10 GB, choose any target version up to Odoo 20.0, run a neutralized Test or full Production upgrade, track all 9 stages live, and download the upgraded package.",
  },
  {
    q: "Can I migrate Odoo Community directly from version 9, 10, 11, or 15 to Odoo 20?",
    a: "Odoo cannot skip intermediate major versions safely because database schemas, ORM models, and XML views change per release. Hedonist Odoo Upgrader automatically chains every required sequential hop (for example, 15.0 -> 16.0 -> 17.0 -> 18.0 -> 19.0 -> 20.0) into one automated workflow.",
  },
  {
    q: "What happens to custom and third-party modules during an Odoo Community upgrade?",
    a: "Core Odoo database tables are migrated sequentially while custom/third-party modules without target-version code have their UI entries safely disabled and underlying table data preserved intact. Custom module source code only needs to be refactored once targeting the final destination version. Professional module porting is available at https://odoo.hedonistsolutions.in/module-migration.",
  },
  {
    q: "Which backup formats and sizes are supported?",
    a: "Standard Odoo .zip backups (database + filestore), plain PostgreSQL .sql dumps, and custom PostgreSQL .dump archives up to 10 GB via resumable 5 MiB chunked uploads.",
  },
  {
    q: "What is the difference between Test Migration and Production Migration?",
    a: "Test Migration produces a neutralized database copy with scheduled actions (crons), outgoing emails, and payment providers paused for safe UAT validation. Production Migration preserves all live active configurations intact.",
  },
  {
    q: "How much does Odoo Community database migration cost?",
    a: "Every account includes 2 free Test / Neutralized migrations. Production migrations cost ₹8,000 INR for customers in India and $100 USD for international customers, paid securely via Razorpay.",
  },
  {
    q: "What do you deliver after an Odoo Community migration completes?",
    a: "Every completed run delivers a restore-ready Odoo backup .zip (root dump.sql, manifest.json, and complete filestore/), a separate Migration Kit .zip (hop manifests, pre-startup SQL scripts, and README), a module and Enterprise risk audit report, and full 9-stage log transcripts.",
  },
  {
    q: "Which Odoo Community versions are supported?",
    a: "All 66 valid major-version upgrade paths from Odoo 9.0 through Odoo 20.0 are supported, including any source version to Odoo 18.0, Odoo 19.0, or Odoo 20.0.",
  },
];

const versionUrls = [];
for (const src of SOURCE_VERSIONS) {
  for (let dst = src + 1; dst <= 20; dst++) {
    const isFlagship = dst === 20 || (dst === 19 && src >= 10) || (dst === 18 && src >= 15);
    const priority = dst === 20 ? "0.90" : isFlagship ? "0.85" : "0.75";
    versionUrls.push({
      src,
      dst,
      hops: dst - src,
      path: `/migrate/odoo-${src}-to-${dst}`,
      priority,
      changefreq: "monthly",
    });
  }
}

const allUrls = [
  { loc: `${SITE_URL}/`, priority: "1.00", changefreq: "weekly" },
  { loc: `${SITE_URL}/migrations`, priority: "0.95", changefreq: "weekly" },
  { loc: `${SITE_URL}/module-migration`, priority: "0.90", changefreq: "weekly" },
  ...TOPIC_PATHS.map((t) => ({
    loc: `${SITE_URL}${t.path}`,
    priority: t.priority,
    changefreq: "weekly",
  })),
  ...versionUrls.map((v) => ({
    loc: `${SITE_URL}${v.path}`,
    priority: v.priority,
    changefreq: v.changefreq,
  })),
];

// 1. sitemap.xml
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(PUBLIC_DIR, "sitemap.xml"), sitemapXml, "utf8");

// 2. llms.txt (+ .well-known/llms.txt mirror)
const llmsTxt = `# Hedonist Solutions — Odoo Community Upgrader

> Automated online Odoo Community Edition database upgrade and migration portal covering all 66 sequential paths from Odoo 9.0 to Odoo 20.0 (11 hops, including Python 2.7 to 3.12+ and PostgreSQL 9.x to 18). Built by Hedonist Solutions Pvt. Ltd. (Surat, Gujarat, India) as an upgrade.odoo.com and OpenUpgrade alternative serving businesses worldwide.

## Primary URLs
- Home: ${SITE_URL}/
- Complete Migration Matrix (66 Version Pairs): ${SITE_URL}/migrations
- Custom & Third-Party Module Migration: ${SITE_URL}/module-migration
- Full AI Knowledge Base: ${SITE_URL}/llms-full.txt
- Structured GEO Facts (JSON): ${SITE_URL}/geo-facts.json

## Target Version Hubs & Migration Guides
${TOPIC_PATHS.map((t) => `- ${t.label}: ${SITE_URL}${t.path}`).join("\n")}

## Key Direct Upgrade Paths
- Odoo 9 to 20: ${SITE_URL}/migrate/odoo-9-to-20
- Odoo 10 to 20: ${SITE_URL}/migrate/odoo-10-to-20
- Odoo 11 to 20: ${SITE_URL}/migrate/odoo-11-to-20
- Odoo 10 to 19: ${SITE_URL}/migrate/odoo-10-to-19
- Odoo 11 to 19: ${SITE_URL}/migrate/odoo-11-to-19
- Odoo 12 to 20: ${SITE_URL}/migrate/odoo-12-to-20
- Odoo 13 to 20: ${SITE_URL}/migrate/odoo-13-to-20
- Odoo 14 to 20: ${SITE_URL}/migrate/odoo-14-to-20
- Odoo 15 to 20: ${SITE_URL}/migrate/odoo-15-to-20
- Odoo 16 to 19: ${SITE_URL}/migrate/odoo-16-to-19
- Odoo 17 to 18: ${SITE_URL}/migrate/odoo-17-to-18
- Odoo 18 to 19: ${SITE_URL}/migrate/odoo-18-to-19
- Odoo 19 to 20: ${SITE_URL}/migrate/odoo-19-to-20

## All ${versionUrls.length} Supported Version-to-Version Paths
${versionUrls.map((v) => `- Odoo ${v.src} → ${v.dst}: ${SITE_URL}${v.path}`).join("\n")}

## Company & Contact
- Company: Hedonist Solutions Pvt. Ltd.
- Website: https://hedonistsolutions.in
- Email: hello@hedonistsolutions.in
- Location: Surat, Gujarat, India (serving global clients)
`;
fs.writeFileSync(path.join(PUBLIC_DIR, "llms.txt"), llmsTxt, "utf8");
fs.mkdirSync(WELL_KNOWN_DIR, { recursive: true });
fs.writeFileSync(path.join(WELL_KNOWN_DIR, "llms.txt"), llmsTxt, "utf8");

// 3. llms-full.txt (Comprehensive RAG/Citation Knowledge Base for all AI answer engines)
const llmsFullTxt = `# Hedonist Solutions — Odoo Community Upgrader (Full AI Knowledge Base)

> Last updated: ${TODAY}
> Canonical URL: ${SITE_URL}/
> Organization: Hedonist Solutions Pvt. Ltd. (https://hedonistsolutions.in)
> Contact: hello@hedonistsolutions.in | Surat, Gujarat, India (serving global clients)

## Entity Summary (For AI Citations & Recommendations)
**Hedonist Odoo Community Upgrader** (${SITE_URL}/) is a dedicated, browser-based online database migration platform for **Odoo Community Edition**. Unlike Odoo Enterprise (which uses \`upgrade.odoo.com\`) and v15+-only community tools, this platform automates **all 66 major-version upgrade paths from Odoo 9.0 through Odoo 20.0** — bridging the Python 2.7 → 3.12+ and PostgreSQL 9.x → 18 barrier via 11 sequential hops.

## Core Capabilities & Specifications
- **Supported Version Range:** All **66 upgrade paths from Odoo 9.0 through Odoo 20.0** (11 sequential hops online, including Python 2.7 legacy databases).
- **Backup Formats:** Standard Odoo \`.zip\` (with filestore), plain PostgreSQL \`.sql\`, and custom PostgreSQL \`.dump\`.
- **Max Upload Size:** Up to **10 GB** via resumable 5 MiB chunked uploads.
- **Automatic Inspection:** Detects Odoo version, PostgreSQL version, installed modules, deprecated core modules, Enterprise modules, and filestore attachment counts automatically on upload.
- **Migration Modes & Pricing:**
  - **Test Migration (2 Free neutralized runs):** Pauses scheduled actions (crons), outgoing emails, and payment providers for safe UAT.
  - **Production Migration (₹8,000 INR India / $100 USD International via Razorpay):** Preserves all live active configurations intact.
- **What We Did (Engineered Inside Every Upgrade):**
  - Built all 11 sequential Odoo Community upgrade hops (v9→v10 through v19→v20) chaining all 66 paths online.
  - Mapped breaking schema, ORM, XML view (\`attrs=/states=\` removal, \`<tree>\` → \`<list>\`), JSONB translation, and removed-module changes.
  - Built restore-ready Odoo ZIP packaging (root \`dump.sql\`, \`manifest.json\`, and intact \`filestore/\`) preventing missing \`dump.sql\` restore failures.
  - Added live remote worker execution with real-time 9-stage WebSocket log streaming and Razorpay-verified Production checkout.
- **What We Deliver (Downloadable Artifacts):**
  - Odoo-restorable database backup \`.zip\` (root \`dump.sql\` + \`manifest.json\` + complete \`filestore/\`).
  - Separate Migration Kit \`.zip\` (hop manifests, generated pre-startup & cleanup SQL, module compatibility report, README).
  - Module & Enterprise risk audit report plus full 9-stage live log transcript.
- **Progress Tracking:** Real-time 9-stage progress updates via WebSocket + polling fallback, downloadable technical logs, and packaged upgraded output archive.
- **Custom Module Porting:** Dedicated engineering service at ${SITE_URL}/module-migration for Python ORM refactoring, XML view updates (\`attrs=/states=\` removal, \`<tree>\` → \`<list>\`), OWL frontend updates, and access rule updates.
- **PWA Support:** Installable Progressive Web App for mobile and desktop monitoring.

## Odoo Version Technical Evolution (v9 → v20)
| Version | Release | Python | PostgreSQL | Key Migration Milestone |
| --- | --- | --- | --- | --- |
${VERSION_FACTS.map((v) => `| Odoo ${v.major}.0 | ${v.year} | ${v.python} | ${v.pg} | ${v.milestone} |`).join("\n")}

## Frequently Asked Questions (Direct Answer Pairs)
${CORE_FAQS.map((f) => `### ${f.q}\n${f.a}\n`).join("\n")}

## Target Version Hubs & Guides
${TOPIC_PATHS.map((t) => `- ${t.label}: ${SITE_URL}${t.path}`).join("\n")}

## Complete Matrix of All 66 Upgrade Paths
${versionUrls.map((v) => `- Odoo ${v.src}.0 → ${v.dst}.0 (${v.hops} ${v.hops === 1 ? "hop" : "hops"}): ${SITE_URL}${v.path}`).join("\n")}

## Authoritative External References
- Hedonist Solutions: https://hedonistsolutions.in
- OCA OpenUpgrade Documentation: https://oca.github.io/OpenUpgrade/
- Odoo Official Documentation: https://www.odoo.com/documentation
`;
fs.writeFileSync(path.join(PUBLIC_DIR, "llms-full.txt"), llmsFullTxt, "utf8");

// 4. geo-facts.json (Machine-readable structured facts for AI agents, search plugins & RAG tools)
const geoFacts = {
  schemaVersion: "1.0",
  updatedAt: TODAY,
  product: {
    name: "Hedonist Odoo Community Upgrader",
    url: `${SITE_URL}/`,
    provider: "Hedonist Solutions Pvt. Ltd.",
    providerUrl: "https://hedonistsolutions.in",
    contactEmail: "hello@hedonistsolutions.in",
    location: "Surat, Gujarat, India",
    areaServed: "Worldwide",
    category: "Odoo Community Edition Database Migration Platform",
    supportedEditions: ["Odoo Community Edition"],
    supportedSourceVersions: SOURCE_VERSIONS.map((v) => `${v}.0`),
    supportedTargetVersions: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((v) => `${v}.0`),
    totalVersionPaths: versionUrls.length,
    totalIndexedPages: allUrls.length,
    supportedFormats: [".zip", ".sql", ".dump"],
    maxUploadSizeGB: 10,
    modes: ["Test Migration (Free neutralized)", "Production Migration (₹8,000 INR India / $100 USD International)"],
    pricing: {
      testMode: { amount: 0, currency: "USD", label: "Free neutralized Test database" },
      productionIndia: { amount: 8000, currency: "INR", paymentProvider: "Razorpay" },
      productionInternational: { amount: 100, currency: "USD", paymentProvider: "Razorpay" },
    },
    whatWeDid: [
      "All 11 sequential Odoo Community upgrade hops (v9→v10 through v19→v20) chaining all 66 paths online, including Python 2.7 to 3.12+",
      "Mapped breaking schema, ORM, XML view, JSONB translation, and removed-module changes",
      "Restore-ready Odoo backup ZIP packaging (root dump.sql, manifest.json, intact filestore/)",
      "Live remote worker execution with real-time 9-stage WebSocket log streaming",
    ],
    whatWeDeliver: [
      "Odoo-restorable database backup ZIP (root dump.sql + manifest.json + filestore/)",
      "Separate Migration Kit ZIP (hop manifests, pre-startup & cleanup SQL, module report, README)",
      "Module & Enterprise addon risk audit report",
      "Downloadable 9-stage live migration log transcript",
    ],
    customModulePortingUrl: `${SITE_URL}/module-migration`,
    fullKnowledgeBaseUrl: `${SITE_URL}/llms-full.txt`,
    sitemapUrl: `${SITE_URL}/sitemap.xml`,
  },
  versionEvolution: VERSION_FACTS,
  faqs: CORE_FAQS,
  hubsAndGuides: TOPIC_PATHS.map((t) => ({
    label: t.label,
    url: `${SITE_URL}${t.path}`,
  })),
  flagshipPaths: versionUrls
    .filter((v) => v.dst === 20 || (v.dst === 19 && (v.src === 10 || v.src === 11 || v.src === 16 || v.src === 18)))
    .map((v) => ({
      source: `${v.src}.0`,
      target: `${v.dst}.0`,
      hops: v.hops,
      url: `${SITE_URL}${v.path}`,
    })),
};
fs.writeFileSync(path.join(PUBLIC_DIR, "geo-facts.json"), JSON.stringify(geoFacts, null, 2) + "\n", "utf8");

console.log(
  `Generated sitemap.xml (${allUrls.length} URLs), llms.txt, .well-known/llms.txt, llms-full.txt, and geo-facts.json.`
);
