export interface SeoMigrationPage {
  slug: string;
  path: string;
  source: string;
  target: string;
  title: string;
  metaDescription: string;
  headline: string;
  summary: string;
  hops: string[];
  keyChanges: string[];
  tips: string[];
}

export const SEO_MIGRATION_PAGES: SeoMigrationPage[] = [
  {
    slug: "odoo-19-to-20",
    path: "/migrate/odoo-19-to-20",
    source: "19.0",
    target: "20.0",
    title: "Migrate Odoo 19 to Odoo 20 Community Database | Hedonist Solutions",
    metaDescription:
      "Upgrade your Odoo 19 Community database to Odoo 20 cleanly. Handles removed modules, access rule changes, QWeb followup template warnings, and filestore carry-over.",
    headline: "Odoo 19 to Odoo 20 Community Migration",
    summary:
      "Upgrade a live Odoo 19.0 database to Odoo 20.0 with automated module inspection, Enterprise module safeguards, access-rule checks, and preserved filestore attachments.",
    hops: ["19.0 → 20.0"],
    keyChanges: [
      "Standard modules removed in Odoo 20 (such as iot_base and spreadsheet_dashboard_purchase_stock) are left cleanly uninstalled.",
      "Custom ir.rule and ir.model.access entries are reviewed for Odoo 20's updated access structure.",
      "Email and QWeb templates referencing removed res.partner followup tokens are flagged before go-live.",
      "Removed model tables (such as res_bank) are preserved intact in the database dump for manual review.",
    ],
    tips: [
      "Run a neutralized Test Migration first to inspect inactive views from third-party or Enterprise modules.",
      "Update custom modules to Odoo 20 code before installing them on the upgraded database.",
      "Review flagged mail templates and public/portal access rules before switching DNS to production.",
    ],
  },
  {
    slug: "odoo-18-to-19",
    path: "/migrate/odoo-18-to-19",
    source: "18.0",
    target: "19.0",
    title: "Migrate Odoo 18 to Odoo 19 Community Database | Hedonist Solutions",
    metaDescription:
      "Fast, safe Odoo 18 to 19 Community database migration. Covers pre-startup ir_model_fields.translate conversion, <tree> to <list> view checks, and full filestore carry-over.",
    headline: "Odoo 18 to Odoo 19 Community Migration",
    summary:
      "Move smoothly from Odoo 18.0 to Odoo 19.0 with pre-startup SQL conversion safeguards, automatic module checks, and detailed technical logs.",
    hops: ["18.0 → 19.0"],
    keyChanges: [
      "Pre-startup SQL converts ir_model_fields.translate before Odoo 19's loader reads database metadata.",
      "Active views using the legacy <tree> XML tag are flagged so they can be updated to Odoo 19's <list> syntax.",
      "Third-party and Enterprise modules without Odoo 19 code have their UI entries disabled while preserving table data.",
    ],
    tips: [
      "Always verify custom XML views replace <tree> with <list> before production deployment.",
      "Test accounting, sales, and inventory workflows on a neutralized copy first.",
    ],
  },
  {
    slug: "odoo-17-to-18",
    path: "/migrate/odoo-17-to-18",
    source: "17.0",
    target: "18.0",
    title: "Migrate Odoo 17 to Odoo 18 Community Database | Hedonist Solutions",
    metaDescription:
      "Upgrade Odoo 17 Community databases to Odoo 18 online. Handles ir.property to JSONB company-dependent column checks, module analysis, and safe Test & Production modes.",
    headline: "Odoo 17 to Odoo 18 Community Migration",
    summary:
      "Transition from Odoo 17.0 to Odoo 18.0 cleanly with automatic module inspection, ir.property JSONB checks, and live progress tracking.",
    hops: ["17.0 → 18.0"],
    keyChanges: [
      "Verifies ir_property records ahead of Odoo 18's shift to JSONB company-dependent columns.",
      "Detects incompatible third-party/Enterprise views and keeps their underlying database tables intact.",
      "Supports both neutralized Test copies and full Production upgrades.",
    ],
    tips: [
      "Audit company-dependent fields in custom modules after migrating to Odoo 18.",
      "Reconcile partner accounts, pricelists, and default journals on the test database.",
    ],
  },
  {
    slug: "odoo-16-to-19",
    path: "/migrate/odoo-16-to-19",
    source: "16.0",
    target: "19.0",
    title: "Migrate Odoo 16 to Odoo 19 Community (3-Step Upgrade) | Hedonist Solutions",
    metaDescription:
      "Sequential Odoo 16 to 19 Community database migration (16→17→18→19). Handles attrs/states view removal, ir.property JSONB, and ir_model_fields.translate conversion.",
    headline: "Odoo 16 to Odoo 19 Community Migration",
    summary:
      "Upgrade across three major Odoo releases automatically in one workflow — chained sequentially from 16.0 through 17.0, 18.0, and 19.0.",
    hops: ["16.0 → 17.0", "17.0 → 18.0", "18.0 → 19.0"],
    keyChanges: [
      "Flags legacy attrs= and states= attributes removed in Odoo 17.",
      "Checks ir_property records moving to JSONB company-dependent columns in Odoo 18.",
      "Applies pre-startup ir_model_fields.translate safeguards and <tree>→<list> checks for Odoo 19.",
    ],
    tips: [
      "Never skip intermediate versions — sequential 16→17→18→19 prevents relational data corruption.",
      "Use the downloadable technical log report to plan custom module refactoring.",
    ],
  },
  {
    slug: "odoo-15-to-20",
    path: "/migrate/odoo-15-to-20",
    source: "15.0",
    target: "20.0",
    title: "Migrate Odoo 15 to Odoo 20 Community (5-Step Upgrade) | Hedonist Solutions",
    metaDescription:
      "Upgrade Odoo 15 Community Edition to Odoo 20 sequentially (15→16→17→18→19→20). Covers JSONB translations, attrs/states, ir.property, translate column, and Odoo 20 checks.",
    headline: "Odoo 15 to Odoo 20 Community Migration",
    summary:
      "Move five major versions forward in one organized portal. Our pipeline chains every required hop from Odoo 15.0 through Odoo 20.0 automatically.",
    hops: ["15.0 → 16.0", "16.0 → 17.0", "17.0 → 18.0", "18.0 → 19.0", "19.0 → 20.0"],
    keyChanges: [
      "15→16: Inspects ir_translation rows ahead of JSONB translation storage.",
      "16→17: Flags views using removed attrs= and states= attributes.",
      "17→18: Verifies ir_property records for JSONB company-dependent migration.",
      "18→19: Handles ir_model_fields.translate pre-startup conversion and <tree>→<list> views.",
      "19→20: Checks removed modules, access rules, followup templates, and preserved tables.",
    ],
    tips: [
      "Plan time to port custom addons from Odoo 15 directly to Odoo 20 after reviewing the module report.",
      "Keep your original Odoo 15 backup archived safely until production verification is signed off.",
    ],
  },
  {
    slug: "odoo-10-to-20",
    path: "/migrate/odoo-10-to-20",
    source: "10.0",
    target: "20.0",
    title: "Migrate Odoo 10 to Odoo 20 Community (Full 10-Step Path) | Hedonist Solutions",
    metaDescription:
      "Complete Odoo 10 to Odoo 20 Community database migration guide & portal. Sequential 10-hop path covering Python 2 to 3, account.invoice to account.move, JSONB, and Odoo 20.",
    headline: "Odoo 10 to Odoo 20 Community Migration",
    summary:
      "Bridge a full decade of Odoo releases — from legacy Python 2.7 Odoo 10.0 all the way to Odoo 20.0 — with every intermediate hop tracked cleanly.",
    hops: [
      "10.0 → 11.0",
      "11.0 → 12.0",
      "12.0 → 13.0",
      "13.0 → 14.0",
      "14.0 → 15.0",
      "15.0 → 16.0",
      "16.0 → 17.0",
      "17.0 → 18.0",
      "18.0 → 19.0",
      "19.0 → 20.0",
    ],
    keyChanges: [
      "10→11: Python 2.7 to Python 3 boundary, legacy workflow table checks, and UTF-8 cleanup.",
      "12→13: Major accounting unification from account.invoice to account.move.",
      "15→16: JSONB translation storage transition across translatable columns.",
      "16→19: View attrs/states removal, ir.property JSONB shift, and <tree>→<list> tags.",
      "19→20: Removed core modules, access-rule updates, and template safety checks.",
    ],
    tips: [
      "Legacy Odoo 10 databases require isolated per-version Docker runners (PostgreSQL 9.6 → 17) for real ORM upgrades.",
      "Start by uploading your Odoo 10 backup to inspect every installed addon and generate your 10-hop upgrade report.",
    ],
  },
];

export function findSeoPageByPath(pathname: string): SeoMigrationPage | undefined {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return SEO_MIGRATION_PAGES.find((p) => p.path === clean);
}
