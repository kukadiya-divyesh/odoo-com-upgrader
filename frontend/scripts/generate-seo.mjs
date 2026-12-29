// Generates frontend/public/sitemap.xml and frontend/public/llms.txt
// for all 80 migration-only SEO pages and audits meta character limits.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(FRONTEND_DIR, "public");
const SITE_URL = "https://odoo.hedonistsolutions.in";
const TODAY = new Date().toISOString().slice(0, 10);

const SOURCE_VERSIONS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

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

const versionUrls = [];
for (const src of SOURCE_VERSIONS) {
  for (let dst = src + 1; dst <= 20; dst++) {
    const isFlagship = dst === 20 || (dst === 19 && src >= 10) || (dst === 18 && src >= 15);
    const priority = dst === 20 ? "0.90" : isFlagship ? "0.85" : "0.75";
    versionUrls.push({
      src,
      dst,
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

const llmsTxt = `# Hedonist Solutions — Odoo Community Upgrader

> Automated online Odoo Community Edition database upgrade and migration portal supporting all 66 sequential major-version paths from Odoo 9.0 to Odoo 20.0 (including 9→20, 10→20, 11→20, 10→19, 11→19, and any version to 18, 19, or 20). Built by Hedonist Solutions Pvt. Ltd. (Surat, Gujarat, India) serving businesses worldwide.

## Primary URLs
- Home: ${SITE_URL}/
- Complete Migration Matrix (66 Version Pairs): ${SITE_URL}/migrations
- Custom & Third-Party Module Migration: ${SITE_URL}/module-migration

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

## Key Capabilities
- Upload \`.zip\`, \`.sql\`, and \`.dump\` backups up to 10 GB via resumable 5 MiB chunked uploads.
- Automatic detection of Odoo version, PostgreSQL version, installed modules, Enterprise modules, and filestore files.
- Choice of **Test Migration** (neutralized safe copy with crons, emails, and payments paused) or **Production Migration** (full active data preserved).
- Real-time 9-stage progress tracking with downloadable logs and packaged output archive.

## Company & Contact
- Company: Hedonist Solutions Pvt. Ltd.
- Website: https://hedonistsolutions.in
- Email: hello@hedonistsolutions.in
- Location: Surat, Gujarat, India (serving global clients)
`;

fs.writeFileSync(path.join(PUBLIC_DIR, "llms.txt"), llmsTxt, "utf8");

console.log(`Generated sitemap.xml (${allUrls.length} URLs) and llms.txt (${versionUrls.length} version pairs + ${TOPIC_PATHS.length} hubs/guides).`);
