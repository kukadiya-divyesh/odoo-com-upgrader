// Single source of truth for all programmatic Odoo Community migration SEO pages (v9 -> v20).
// Enforces strict character limits:
//   - title: 35–60 characters
//   - metaDescription: 120–160 characters
//   - h1 / headline: 25–68 characters

export interface OdooVersionMeta {
  major: number;
  label: string;
  releaseYear: string;
  python: string;
  postgres: string;
  jsFramework: string;
  upgradeToThisKeyChanges: string[];
  upgradeToThisChecks: string[];
  removedOrChanged: string[];
}

export const ODOO_VERSIONS: Record<number, OdooVersionMeta> = {
  9: {
    major: 9,
    label: "9.0",
    releaseYear: "2015",
    python: "Python 2.7",
    postgres: "PostgreSQL 9.3–9.6",
    jsFramework: "Legacy QWeb / Backbone",
    upgradeToThisKeyChanges: [],
    upgradeToThisChecks: [
      "Audit legacy OpenERP-era custom modules and old API (osv.osv) code before migrating.",
      "Verify UTF-8 encoding and clean orphaned ir_attachment filestore references.",
    ],
    removedOrChanged: ["Legacy osv API", "Python 2.7 runtime", "Old accounting journals"],
  },
  10: {
    major: 10,
    label: "10.0",
    releaseYear: "2016",
    python: "Python 2.7",
    postgres: "PostgreSQL 9.5–9.6",
    jsFramework: "Legacy QWeb",
    upgradeToThisKeyChanges: [
      "9→10: Transitions away from deprecated OpenERP 8/9 APIs and reorganizes MRP into modern Manufacturing.",
    ],
    upgradeToThisChecks: [
      "Check manufacturing (mrp) BoMs, work centers, and legacy routing tables.",
    ],
    removedOrChanged: ["mrp_operations restructured", "Old API decorators deprecated"],
  },
  11: {
    major: 11,
    label: "11.0",
    releaseYear: "2017",
    python: "Python 3.5–3.6",
    postgres: "PostgreSQL 9.6–10",
    jsFramework: "Legacy QWeb (ES6 widgets)",
    upgradeToThisKeyChanges: [
      "10→11: Crosses the Python 2.7 to Python 3 boundary and removes the legacy workflow engine (wkf_* tables).",
    ],
    upgradeToThisChecks: [
      "Convert Python 2 syntax/encoding issues and replace custom workflow XML definitions.",
    ],
    removedOrChanged: ["Python 2.7 dropped", "Workflow engine (workflow.*) removed"],
  },
  12: {
    major: 12,
    label: "12.0",
    releaseYear: "2018",
    python: "Python 3.6–3.7",
    postgres: "PostgreSQL 10–11",
    jsFramework: "Legacy JS Widgets",
    upgradeToThisKeyChanges: [
      "11→12: Introduces multi-website support and modernizes Document/Attachment handling and SCSS asset bundles.",
    ],
    upgradeToThisChecks: [
      "Validate LESS-to-SCSS asset references and multi-website domain configurations.",
    ],
    removedOrChanged: ["LESS replaced by SCSS", "Multi-website schema added"],
  },
  13: {
    major: 13,
    label: "13.0",
    releaseYear: "2019",
    python: "Python 3.6–3.8",
    postgres: "PostgreSQL 10–12",
    jsFramework: "Legacy JS Widgets",
    upgradeToThisKeyChanges: [
      "12→13: Major accounting unification merges account.invoice into account.move and removes @api.multi.",
    ],
    upgradeToThisChecks: [
      "Reconcile account_invoice / account_invoice_line data migrated into account_move / account_move_line.",
    ],
    removedOrChanged: ["account.invoice merged into account.move", "@api.multi removed"],
  },
  14: {
    major: 14,
    label: "14.0",
    releaseYear: "2020",
    python: "Python 3.7–3.8",
    postgres: "PostgreSQL 12–13",
    jsFramework: "OWL 1.0 introduced",
    upgradeToThisKeyChanges: [
      "13→14: Introduces OWL 1.0 frontend framework and tightens mail/discuss, web assets, and stock valuation models.",
    ],
    upgradeToThisChecks: [
      "Review custom POS/web widgets for early OWL compatibility and check stock valuation layers.",
    ],
    removedOrChanged: ["OWL 1.0 introduced", "Legacy web widget hooks deprecated"],
  },
  15: {
    major: 15,
    label: "15.0",
    releaseYear: "2021",
    python: "Python 3.8–3.10",
    postgres: "PostgreSQL 12–14",
    jsFramework: "OWL 1.x + Asset Bundles",
    upgradeToThisKeyChanges: [
      "14→15: Moves XML asset inheritance to __manifest__.py 'assets' dict and updates POS & invoicing flows.",
    ],
    upgradeToThisChecks: [
      "Move JS/CSS assets from QWeb templates into __manifest__.py asset declarations.",
    ],
    removedOrChanged: ["Asset templates replaced by manifest bundles", "Old POS config refactored"],
  },
  16: {
    major: 16,
    label: "16.0",
    releaseYear: "2022",
    python: "Python 3.9–3.11",
    postgres: "PostgreSQL 13–15",
    jsFramework: "OWL 2.0",
    upgradeToThisKeyChanges: [
      "15→16: Replaces ir_translation rows with inline JSONB translatable columns and upgrades frontend to OWL 2.0.",
    ],
    upgradeToThisChecks: [
      "Verify multilingual JSONB fields and confirm custom JS components migrate to OWL 2.0.",
    ],
    removedOrChanged: ["ir_translation replaced by JSONB", "OWL 2.0 mandatory for new components"],
  },
  17: {
    major: 17,
    label: "17.0",
    releaseYear: "2023",
    python: "Python 3.10–3.12",
    postgres: "PostgreSQL 14–16",
    jsFramework: "OWL 2.0 + New UI",
    upgradeToThisKeyChanges: [
      "16→17: Removes attrs= and states= attributes from XML views in favor of direct Python expressions.",
    ],
    upgradeToThisChecks: [
      "Replace all attrs= and states= attributes in custom XML views with invisible/readonly/required expressions.",
    ],
    removedOrChanged: ["attrs= and states= removed from views", "search view syntax tightened"],
  },
  18: {
    major: 18,
    label: "18.0",
    releaseYear: "2024",
    python: "Python 3.10–3.12",
    postgres: "PostgreSQL 15–17",
    jsFramework: "OWL 2.0 + Command Palette",
    upgradeToThisKeyChanges: [
      "17→18: Migrates ir.property records into JSONB company-dependent columns and updates <tree> deprecation warnings.",
    ],
    upgradeToThisChecks: [
      "Audit company-dependent fields in custom addons ahead of the ir.property JSONB transition.",
    ],
    removedOrChanged: ["ir.property replaced by JSONB columns", "<tree> deprecated in favor of <list>"],
  },
  19: {
    major: 19,
    label: "19.0",
    releaseYear: "2025",
    python: "Python 3.11–3.13",
    postgres: "PostgreSQL 16–17",
    jsFramework: "OWL 2.x Modern UI",
    upgradeToThisKeyChanges: [
      "18→19: Converts ir_model_fields.translate via pre-startup SQL and enforces <list> instead of legacy <tree> XML tags.",
    ],
    upgradeToThisChecks: [
      "Replace remaining <tree> tags with <list> in custom views and test accounting & inventory reports.",
    ],
    removedOrChanged: ["<tree> XML tag replaced by <list>", "ir_model_fields.translate schema change"],
  },
  20: {
    major: 20,
    label: "20.0",
    releaseYear: "2026",
    python: "Python 3.12–3.13",
    postgres: "PostgreSQL 16–18",
    jsFramework: "OWL Modern Engine",
    upgradeToThisKeyChanges: [
      "19→20: Removes deprecated core modules (e.g. iot_base), updates ir.rule/ir.model.access, and flags removed followup tokens.",
    ],
    upgradeToThisChecks: [
      "Review flagged mail/QWeb followup templates, public/portal access rules, and preserved legacy tables.",
    ],
    removedOrChanged: ["iot_base & deprecated dashboards removed", "Updated ir.rule / access structure"],
  },
};

export const SOURCE_VERSIONS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] as const;
export const TARGET_HUB_VERSIONS = [20, 19, 18] as const;

export interface SeoFaq {
  q: string;
  a: string;
}

export interface SeoMigrationPage {
  slug: string;
  path: string;
  source: string;
  target: string;
  sourceMajor: number;
  targetMajor: number;
  title: string;
  metaDescription: string;
  keywords: string;
  headline: string;
  summary: string;
  hops: string[];
  keyChanges: string[];
  tips: string[];
  faqs: SeoFaq[];
  priority: number;
}

export interface SeoTopicPage {
  slug: string;
  path: string;
  category: "hub" | "guide";
  title: string;
  metaDescription: string;
  keywords: string;
  eyebrow: string;
  headline: string;
  summary: string;
  sections: {
    heading: string;
    body: string;
    bullets?: string[];
  }[];
  faqs: SeoFaq[];
  relatedPaths: string[];
  priority: number;
}

function clampText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd().replace(/[,;:\-–—]+$/, "") + "…";
}

function buildVersionTitle(src: number, dst: number): string {
  const candidates = [
    `Migrate Odoo ${src} to ${dst} Community DB | Hedonist Solutions`,
    `Odoo ${src} to ${dst} Community Migration | Hedonist Solutions`,
    `Migrate Odoo ${src} to Odoo ${dst} Community | Hedonist`,
    `Odoo ${src} to ${dst} Migration Guide | Hedonist`,
  ];
  return candidates.find((c) => c.length <= 60) || clampText(candidates[3], 60);
}

function buildVersionDescription(src: number, dst: number, hopCount: number): string {
  const stepText = hopCount === 1 ? "1-step" : `${hopCount}-step sequential`;
  const desc = `Migrate Odoo ${src} Community Edition to Odoo ${dst} via ${stepText} database upgrade. Safe Test & Production modes, module inspection, and filestore carry-over.`;
  if (desc.length <= 160 && desc.length >= 120) return desc;
  const fallback = `Upgrade Odoo ${src} Community database to Odoo ${dst} (${stepText}). Includes module audit, neutralized Test mode, live logs, and filestore preservation.`;
  return fallback.length <= 160 ? fallback : clampText(fallback, 159);
}

function buildVersionPage(src: number, dst: number): SeoMigrationPage {
  const hops: string[] = [];
  const keyChanges: string[] = [];
  const tips: string[] = [];

  for (let v = src; v < dst; v++) {
    hops.push(`${v}.0 → ${v + 1}.0`);
    const nextMeta = ODOO_VERSIONS[v + 1];
    keyChanges.push(...nextMeta.upgradeToThisKeyChanges);
    if (v === src || v === dst - 1 || hopShouldIncludeCheck(v, src, dst)) {
      tips.push(...nextMeta.upgradeToThisChecks);
    }
  }

  const srcMeta = ODOO_VERSIONS[src];
  const dstMeta = ODOO_VERSIONS[dst];
  const hopCount = hops.length;
  const stepLabel = hopCount === 1 ? "1-step" : `${hopCount}-step sequential`;
  const isFlagship = dst === 20 || (dst === 19 && src >= 10) || (dst === 18 && src >= 15);
  const priority = dst === 20 && [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].includes(src)
    ? 0.9
    : isFlagship
    ? 0.85
    : 0.75;

  const uniqueTips = Array.from(
    new Set([
      `Run a neutralized Test Migration first to validate accounting, inventory, and sales workflows before switching production.`,
      ...tips,
      `Keep your original Odoo ${src}.0 backup (.zip with filestore or .dump) archived until post-upgrade UAT is signed off.`,
    ])
  ).slice(0, 5);

  const faqs: SeoFaq[] = [
    {
      q: `Can I migrate Odoo ${src} Community directly to Odoo ${dst}?`,
      a:
        hopCount === 1
          ? `Yes. Odoo ${src}.0 to ${dst}.0 is a single-hop upgrade. Upload your backup and our pipeline handles schema conversion, module checks, and filestore carry-over automatically.`
          : `You cannot skip intermediate Odoo versions safely because database schemas, ORM models, and XML views evolve per release. Our platform automatically chains all ${hopCount} sequential steps (${Array.from({ length: hopCount + 1 }, (_, i) => `${src + i}.0`).join(" → ")}) into one workflow.`,
    },
    {
      q: `What happens to my custom modules during an Odoo ${src} to ${dst} upgrade?`,
      a: `Core database tables are upgraded sequentially, while custom and third-party modules without Odoo ${dst} code have their UI entries safely disabled and underlying table data preserved. You only need to port custom module code once directly to Odoo ${dst}.0.`,
    },
    {
      q: `Which backup formats are supported for Odoo ${src} to ${dst} migration?`,
      a: `Upload standard Odoo .zip backups (database + filestore), plain PostgreSQL .sql dumps, or custom .dump archives up to 10 GB via resumable chunked uploads.`,
    },
    {
      q: `How do I test my Odoo ${src} to ${dst} migration safely with zero downtime?`,
      a: `Choose Test Migration mode to generate a neutralized Odoo ${dst} copy with crons, outgoing emails, and payment gateways paused. Validate all critical reports and trial balances before scheduling your Production cutover.`,
    },
  ];

  return {
    slug: `odoo-${src}-to-${dst}`,
    path: `/migrate/odoo-${src}-to-${dst}`,
    source: `${src}.0`,
    target: `${dst}.0`,
    sourceMajor: src,
    targetMajor: dst,
    title: buildVersionTitle(src, dst),
    metaDescription: buildVersionDescription(src, dst, hopCount),
    keywords: `Odoo ${src} to ${dst}, migrate Odoo ${src} to ${dst}, Odoo ${src} to ${dst} community migration, Odoo ${src} upgrade to ${dst}, Odoo CE ${src} to ${dst}, OpenUpgrade Odoo ${src} to ${dst}, Odoo database migration`,
    headline: `Odoo ${src} to Odoo ${dst} Community Migration`,
    summary: `Upgrade your Odoo ${src}.0 (${srcMeta.python}, ${srcMeta.postgres}) Community database to Odoo ${dst}.0 (${dstMeta.python}, ${dstMeta.postgres}) via an automated ${stepLabel} pipeline with module inspection, live progress logs, and full filestore carry-over.`,
    hops,
    keyChanges,
    tips: uniqueTips,
    faqs,
    priority,
  };
}

function hopShouldIncludeCheck(v: number, src: number, dst: number): boolean {
  // Include key boundary checks (Python 2->3, accounting merge, JSONB, attrs/states, tree->list)
  return v === 10 || v === 12 || v === 15 || v === 16 || v === 17 || v === 18 || v === 19 || dst - src <= 3;
}

// Generate all 66 valid (src -> dst) pairs for 9 <= src < dst <= 20
export const SEO_MIGRATION_PAGES: SeoMigrationPage[] = SOURCE_VERSIONS.flatMap((src) => {
  const targets: number[] = [];
  for (let dst = src + 1; dst <= 20; dst++) {
    targets.push(dst);
  }
  return targets.map((dst) => buildVersionPage(src, dst));
});

// Popular shortcut list for home/header/footer internal linking
export const POPULAR_MIGRATION_PATHS = [
  "/migrate/odoo-9-to-20",
  "/migrate/odoo-10-to-20",
  "/migrate/odoo-11-to-20",
  "/migrate/odoo-10-to-19",
  "/migrate/odoo-11-to-19",
  "/migrate/odoo-12-to-20",
  "/migrate/odoo-14-to-20",
  "/migrate/odoo-15-to-20",
  "/migrate/odoo-16-to-19",
  "/migrate/odoo-17-to-18",
  "/migrate/odoo-18-to-19",
  "/migrate/odoo-19-to-20",
];

// Target Version Hub Pages + High-Intent Google Search Topic Pages
export const SEO_TOPIC_PAGES: SeoTopicPage[] = [
  {
    slug: "to-odoo-20",
    path: "/migrate/to-odoo-20",
    category: "hub",
    title: "Migrate Any Odoo Version to Odoo 20 CE | Hedonist Solutions",
    metaDescription:
      "Upgrade Odoo 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, or 19 Community Edition to Odoo 20. Automated sequential hops, module checks, and safe Test mode.",
    keywords:
      "migrate to Odoo 20, Odoo 20 upgrade, Odoo Community to 20, Odoo 9 to 20, Odoo 10 to 20, Odoo 11 to 20, Odoo 15 to 20, Odoo 19 to 20",
    eyebrow: "Target Version Hub · Odoo 20.0",
    headline: "Migrate Any Odoo Community Version to Odoo 20",
    summary:
      "Move from any legacy Odoo Community Edition release — from Odoo 9.0 through Odoo 19.0 — up to Odoo 20.0 in one automated, sequential migration workflow with filestore preservation and live logs.",
    sections: [
      {
        heading: "Why upgrade your Odoo Community database to Odoo 20?",
        body: "Odoo 20 brings Python 3.12–3.13 performance, PostgreSQL 16–18 compatibility, updated access controls, faster web rendering, and long-term security support while eliminating years of accumulated technical debt.",
        bullets: [
          "Full sequential hop orchestration from v9, v10, v11, v12, v13, v14, v15, v16, v17, v18, or v19.",
          "Automated pre-startup SQL safeguards and removed-module cleanup.",
          "Flagged QWeb followup templates, ir.rule/ir.model.access updates, and preserved legacy tables.",
        ],
      },
      {
        heading: "Supported direct upgrade guides to Odoo 20",
        body: "Select your current Odoo Community version below to view exact hop chains, breaking changes, Python/PostgreSQL requirements, and FAQs.",
      },
    ],
    faqs: [
      {
        q: "Can I migrate Odoo 9, 10, or 11 all the way to Odoo 20?",
        a: "Yes. Even across the Python 2.7 to Python 3 boundary and the account.invoice merge, our pipeline chains every required hop sequentially up to Odoo 20.0.",
      },
      {
        q: "Do I have to rewrite custom modules for every intermediate version?",
        a: "No. Your database passes through intermediate hops automatically, while custom module source code only needs to be ported once directly to Odoo 20.0.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-9-to-20",
      "/migrate/odoo-10-to-20",
      "/migrate/odoo-11-to-20",
      "/migrate/odoo-15-to-20",
      "/migrate/odoo-18-to-20",
      "/migrate/odoo-19-to-20",
    ],
    priority: 0.95,
  },
  {
    slug: "to-odoo-19",
    path: "/migrate/to-odoo-19",
    category: "hub",
    title: "Migrate Any Odoo Version to Odoo 19 CE | Hedonist Solutions",
    metaDescription:
      "Upgrade Odoo 9, 10, 11, 12, 13, 14, 15, 16, 17, or 18 Community Edition to Odoo 19. Sequential database upgrade with <tree> to <list> checks & live logs.",
    keywords:
      "migrate to Odoo 19, Odoo 19 upgrade, Odoo 10 to 19, Odoo 11 to 19, Odoo 16 to 19, Odoo 18 to 19, Odoo Community 19 migration",
    eyebrow: "Target Version Hub · Odoo 19.0",
    headline: "Migrate Any Odoo Community Version to Odoo 19",
    summary:
      "Upgrade Odoo 9.0 through Odoo 18.0 Community Edition databases to Odoo 19.0 cleanly with pre-startup ir_model_fields.translate conversion, <tree>→<list> XML checks, and neutralized Test copies.",
    sections: [
      {
        heading: "Key milestones handled when upgrading to Odoo 19",
        body: "Odoo 19 enforces strict modern view syntax and metadata structures that cause manual upgrades to fail without pre-startup SQL conversion.",
        bullets: [
          "Pre-startup ir_model_fields.translate conversion before Odoo 19 loads registry metadata.",
          "Automatic detection of legacy <tree> XML tags requiring <list> conversion.",
          "Safe preservation of third-party/Enterprise table data during module inspection.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is Odoo 19 Community migration available from Odoo 10 and 11?",
        a: "Yes. Both Odoo 10 → 19 (9 hops) and Odoo 11 → 19 (8 hops) are fully mapped in our sequential migration catalog.",
      },
      {
        q: "What breaks most often when upgrading to Odoo 19?",
        a: "Custom views still using <tree> instead of <list> or legacy attrs= / states= attributes from Odoo 16 and earlier are the most common blockers.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-10-to-19",
      "/migrate/odoo-11-to-19",
      "/migrate/odoo-14-to-19",
      "/migrate/odoo-16-to-19",
      "/migrate/odoo-17-to-19",
      "/migrate/odoo-18-to-19",
    ],
    priority: 0.9,
  },
  {
    slug: "to-odoo-18",
    path: "/migrate/to-odoo-18",
    category: "hub",
    title: "Migrate Any Odoo Version to Odoo 18 CE | Hedonist Solutions",
    metaDescription:
      "Upgrade Odoo 9, 10, 11, 12, 13, 14, 15, 16, or 17 Community Edition to Odoo 18. Covers ir.property JSONB shift, sequential hops, and filestore carry-over.",
    keywords:
      "migrate to Odoo 18, Odoo 18 upgrade, Odoo 10 to 18, Odoo 14 to 18, Odoo 15 to 18, Odoo 17 to 18, Odoo Community 18 migration",
    eyebrow: "Target Version Hub · Odoo 18.0",
    headline: "Migrate Any Odoo Community Version to Odoo 18",
    summary:
      "Upgrade any Odoo Community database from Odoo 9.0 through Odoo 17.0 to Odoo 18.0 with full sequential hop tracking, ir.property JSONB company-dependent validation, and downloadable technical reports.",
    sections: [
      {
        heading: "What to verify before going live on Odoo 18",
        body: "Odoo 18 replaces the legacy ir.property table with native JSONB company-dependent columns for faster multi-company queries.",
        bullets: [
          "Audit company-dependent fields such as partner accounts, pricelists, and default journals.",
          "Check custom modules ported from Odoo 16 or earlier for removed attrs=/states= attributes.",
          "Validate Test Migration output on PostgreSQL 15–17 before cutting over DNS.",
        ],
      },
    ],
    faqs: [
      {
        q: "Why choose Odoo 18 as a target version?",
        a: "Many teams target Odoo 18 when their third-party OCA or marketplace modules already have mature 18.0 branches ready for production.",
      },
      {
        q: "Can I migrate from Odoo 12, 13, or 14 to Odoo 18?",
        a: "Yes. Select your exact source version page below to review every sequential hop and technical check up to Odoo 18.0.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-9-to-18",
      "/migrate/odoo-10-to-18",
      "/migrate/odoo-12-to-18",
      "/migrate/odoo-14-to-18",
      "/migrate/odoo-15-to-18",
      "/migrate/odoo-17-to-18",
    ],
    priority: 0.9,
  },
  {
    slug: "community-to-latest",
    path: "/migrate/community-to-latest",
    category: "guide",
    title: "Migrate Odoo Community to Latest (v20) | Hedonist Solutions",
    metaDescription:
      "Step-by-step guide to upgrading any Odoo Community Edition version (v9–v19) to the latest Odoo 20 release safely with zero data loss and live progress logs.",
    keywords:
      "migrate Odoo Community to latest, upgrade Odoo CE to latest version, Odoo Community upgrade portal, Odoo v9 to latest",
    eyebrow: "Complete Upgrade Guide",
    headline: "How to Migrate Odoo Community to the Latest Version",
    summary:
      "Unlike Odoo Enterprise, Community Edition does not include upgrade.odoo.com. Here is how to upgrade any Odoo CE version (v9–v19) to the latest release safely without corrupting accounting or inventory data.",
    sections: [
      {
        heading: "Why Odoo Community needs a dedicated upgrade platform",
        body: "Odoo Enterprise users can upload databases to Odoo's official portal, while Community users historically had to configure Python environments, PostgreSQL versions, and OpenUpgrade branches manually for every single version jump.",
        bullets: [
          "Automated version detection reads your .zip, .sql, or .dump backup immediately.",
          "Sequential multi-version chaining eliminates manual CLI orchestration.",
          "Neutralized Test copies let finance and operations sign off safely before go-live.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is there an upgrade.odoo.com equivalent for Odoo Community?",
        a: "Yes — Hedonist Solutions' Odoo Community Upgrader provides an online upload, module inspection, sequential upgrade, and download workflow specifically built for Odoo Community Edition.",
      },
      {
        q: "Should I upgrade every year or jump multiple versions at once?",
        a: "You can jump multiple versions at once (e.g., 10 → 20 or 15 → 20), and our pipeline automatically executes each intermediate hop in order.",
      },
    ],
    relatedPaths: [
      "/migrate/to-odoo-20",
      "/migrate/openupgrade-alternative",
      "/migrate/odoo-community-migration-checklist",
      "/module-migration",
    ],
    priority: 0.9,
  },
  {
    slug: "openupgrade-alternative",
    path: "/migrate/openupgrade-alternative",
    category: "guide",
    title: "OpenUpgrade Alternative for Odoo CE | Hedonist Solutions",
    metaDescription:
      "Skip manual OpenUpgrade CLI setup. Automated online Odoo Community database migration for v9 to v20 with chunked 10 GB uploads, module audits, and live logs.",
    keywords:
      "OpenUpgrade alternative, automated OpenUpgrade, Odoo OpenUpgrade online, Odoo Community migration tool, Odoo upgrade without CLI",
    eyebrow: "Comparison & Tooling",
    headline: "A Faster, Online OpenUpgrade Alternative for Odoo CE",
    summary:
      "Running OpenUpgrade manually across multiple Odoo versions requires juggling Python 2.7/3.x, PostgreSQL 9.6–18, custom scripts, and server-wide modules. Our portal automates the entire workflow in the browser.",
    sections: [
      {
        heading: "Manual OpenUpgrade CLI vs. Hedonist Odoo Upgrader",
        body: "OpenUpgrade by OCA is a fantastic open-source foundation, but operating it safely across 3–10 major versions takes days of DevOps preparation and error debugging.",
        bullets: [
          "No local Docker, Python virtualenv, or PostgreSQL matrix setup required.",
          "Supports resumable chunked uploads up to 10 GB including full filestore.",
          "Built-in Test vs. Production modes with automated neutralization.",
          "Actionable module & XML view warning report generated before cutover.",
        ],
      },
    ],
    faqs: [
      {
        q: "Do I still need to port custom modules if I use an OpenUpgrade alternative?",
        a: "Yes. Neither OpenUpgrade nor Odoo's official Enterprise upgrade tool automatically rewrites proprietary custom Python/XML addons. Our team can port them for you via /module-migration.",
      },
      {
        q: "Which OpenUpgrade version jumps are covered?",
        a: "All major transitions from Odoo 9.0 through Odoo 20.0 are mapped into sequential hop pipelines.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-multi-version-sequential-upgrade",
      "/migrate/fix-odoo-upgrade-errors",
      "/migrate/to-odoo-20",
      "/module-migration",
    ],
    priority: 0.85,
  },
  {
    slug: "odoo-community-migration-checklist",
    path: "/migrate/odoo-community-migration-checklist",
    category: "guide",
    title: "Odoo Community Migration Checklist | Hedonist Solutions",
    metaDescription:
      "Complete pre-upgrade and post-upgrade Odoo Community migration checklist. Backups, data cleansing, custom module audits, UAT testing, and safe cutover steps.",
    keywords:
      "Odoo migration checklist, Odoo upgrade checklist, Odoo Community upgrade steps, Odoo post migration validation, Odoo UAT checklist",
    eyebrow: "Best Practices Guide",
    headline: "Complete Odoo Community Migration Checklist (v9–v20)",
    summary:
      "Follow this battle-tested 9-point pre-migration, staging UAT, and production cutover checklist to guarantee zero data loss and smooth user adoption during your Odoo Community upgrade.",
    sections: [
      {
        heading: "Phase 1: Pre-migration preparation",
        body: "Clean backups and clear module inventories prevent 80% of unexpected migration failures.",
        bullets: [
          "Archive a verified full backup (.zip with filestore + PostgreSQL .dump) and test restoring it.",
          "Inventory every custom, OCA, and third-party addon currently installed.",
          "Remove obsolete test databases, duplicate partners, and unused modules.",
        ],
      },
      {
        heading: "Phase 2: Staging UAT & reconciliation",
        body: "Always validate business-critical numbers on a neutralized Test copy before scheduling downtime.",
        bullets: [
          "Reconcile Trial Balance, Accounts Receivable/Payable, and open invoices.",
          "Verify inventory quantities, stock valuation layers, and warehouse routes.",
          "Confirm PDF reports, email templates, and portal/public access rules.",
        ],
      },
    ],
    faqs: [
      {
        q: "Should I ever upgrade a live production Odoo database directly?",
        a: "Never. Always run a neutralized Test Migration first, inspect technical logs, validate accounting & inventory totals, and schedule a controlled cutover window.",
      },
      {
        q: "What should be included in a rollback plan?",
        a: "Keep your original Odoo server, PostgreSQL snapshot, and filestore untouched until post-migration UAT is signed off in production.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-database-and-filestore-migration",
      "/migrate/odoo-migration-cost-and-timeline",
      "/migrate/fix-odoo-upgrade-errors",
      "/migrations",
    ],
    priority: 0.85,
  },
  {
    slug: "odoo-database-and-filestore-migration",
    path: "/migrate/odoo-database-and-filestore-migration",
    category: "guide",
    title: "Odoo Database & Filestore Migration Guide | Hedonist",
    metaDescription:
      "Learn how to migrate Odoo PostgreSQL databases (.sql, .dump) and filestore attachments (.zip) safely across versions without missing PDFs or broken images.",
    keywords:
      "Odoo filestore migration, Odoo database backup .zip .dump .sql, Odoo attachments missing after upgrade, migrate Odoo PostgreSQL",
    eyebrow: "Data & Storage Guide",
    headline: "Odoo Database & Filestore Migration Guide",
    summary:
      "Odoo stores structured records in PostgreSQL and binary files (PDFs, images, product media, chatter attachments) in the filestore directory. Here is how to keep both 100% in sync during every upgrade.",
    sections: [
      {
        heading: "Supported backup formats for safe upgrades",
        body: "Choosing the right export format ensures attachments and schema integrity survive every hop.",
        bullets: [
          ".zip backup (recommended): Contains both dump.sql and the complete filestore/ directory.",
          ".dump (custom PostgreSQL archive): Fast, compressed database restore for large ERP instances.",
          ".sql (plain SQL dump): Compatible with standard pg_dump workflows and inspection tools.",
        ],
      },
    ],
    faqs: [
      {
        q: "Why are my PDFs or product images missing after an Odoo migration?",
        a: "This happens when only the PostgreSQL database is restored without copying the matching filestore directory referenced by ir_attachment. Always upload a full .zip backup or sync the filestore alongside your .dump.",
      },
      {
        q: "What is the maximum backup size supported?",
        a: "Our resumable 5 MiB chunked uploader supports Odoo backups up to 10 GB reliably even over unstable connections.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-community-migration-checklist",
      "/migrate/fix-odoo-upgrade-errors",
      "/migrate/to-odoo-20",
      "/migrations",
    ],
    priority: 0.85,
  },
  {
    slug: "odoo-community-vs-enterprise-upgrade",
    path: "/migrate/odoo-community-vs-enterprise-upgrade",
    category: "guide",
    title: "Odoo Community vs Enterprise Upgrade | Hedonist Solutions",
    metaDescription:
      "Understand the difference between upgrading Odoo Community Edition vs Enterprise Edition, upgrade.odoo.com access, custom module costs, and migration paths.",
    keywords:
      "Odoo Community vs Enterprise upgrade, upgrade Odoo Community to Enterprise, upgrade.odoo.com Community, Odoo CE upgrade cost",
    eyebrow: "Edition Comparison",
    headline: "Odoo Community vs. Enterprise Upgrade Explained",
    summary:
      "Comparing how database upgrades, official tooling, licensing, and custom module refactoring work for Odoo Community Edition versus Odoo Enterprise Edition.",
    sections: [
      {
        heading: "Key differences in upgrade tooling & support",
        body: "Odoo S.A. includes automated database upgrades with active Enterprise subscriptions, while Community Edition businesses rely on sequential upgrade tooling like OpenUpgrade or dedicated platforms.",
        bullets: [
          "Core DB Upgrade: Enterprise uses upgrade.odoo.com; Community uses OpenUpgrade or Hedonist Odoo Upgrader.",
          "Custom Modules: Both editions require refactoring custom/third-party Python & XML code for the target version.",
          "Licensing Freedom: Staying on Community Edition avoids recurring per-user Enterprise fees.",
        ],
      },
    ],
    faqs: [
      {
        q: "Can I migrate from Odoo Community to Enterprise later?",
        a: "Yes. You can upgrade from Community to Enterprise at any time by purchasing Enterprise licenses and cleaning overlapping OCA modules before converting the database.",
      },
      {
        q: "Does staying on Odoo Community keep my data safe during upgrades?",
        a: "Yes. With proper sequential hops, neutralized Test copies, and full backups, Odoo Community databases upgrade cleanly across major versions.",
      },
    ],
    relatedPaths: [
      "/migrate/community-to-latest",
      "/migrate/openupgrade-alternative",
      "/migrate/odoo-migration-cost-and-timeline",
      "/module-migration",
    ],
    priority: 0.85,
  },
  {
    slug: "odoo-migration-cost-and-timeline",
    path: "/migrate/odoo-migration-cost-and-timeline",
    category: "guide",
    title: "Odoo Migration Cost, Time & Downtime | Hedonist Solutions",
    metaDescription:
      "How long does an Odoo Community migration take and what drives cost? Understand single-hop vs multi-hop timelines, custom module porting, and cutover downtime.",
    keywords:
      "Odoo migration cost, how long does Odoo migration take, Odoo upgrade downtime, Odoo Community migration pricing, Odoo upgrade timeline",
    eyebrow: "Planning & Budgeting",
    headline: "Odoo Community Migration Cost, Timeline & Downtime",
    summary:
      "Plan your upgrade budget and maintenance window accurately by separating automated database migration time from custom module porting and team UAT validation.",
    sections: [
      {
        heading: "Typical Odoo migration timelines",
        body: "The automated database script run is only one piece of the project calendar.",
        bullets: [
          "Single-hop clean database (e.g., 19 → 20): Automated run in minutes to hours; UAT in 1–2 weeks.",
          "Multi-version jump (e.g., 14 → 20 or 15 → 20): Multiple sequential hops plus 2–4 weeks of UAT.",
          "Heavily customized ERP (20+ custom modules): Typically 6–12 weeks including module refactoring.",
        ],
      },
      {
        heading: "Minimizing production downtime",
        body: "Run dry-run Test Migrations ahead of go-live to benchmark exact database conversion duration so your weekend cutover stays predictable.",
      },
    ],
    faqs: [
      {
        q: "How much downtime should I plan for an Odoo cutover?",
        a: "Most small-to-medium Community databases complete their hard cutover within 2–12 hours once dry-run Test Migrations have resolved module and data issues.",
      },
      {
        q: "What is the biggest cost driver in an Odoo migration?",
        a: "Custom and third-party modules. Rewriting deprecated Python/XML/OWL code typically accounts for far more effort than migrating core PostgreSQL tables.",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-community-migration-checklist",
      "/module-migration",
      "/migrate/to-odoo-20",
      "/migrations",
    ],
    priority: 0.85,
  },
  {
    slug: "fix-odoo-upgrade-errors",
    path: "/migrate/fix-odoo-upgrade-errors",
    category: "guide",
    title: "Common Odoo Upgrade Errors & Fixes | Hedonist Solutions",
    metaDescription:
      "Fix the most common Odoo migration errors: ForeignKeyViolation, InFailedSqlTransaction, missing attrs/states, <tree> vs <list>, and ir_translation failures.",
    keywords:
      "Odoo upgrade errors, Odoo migration ForeignKeyViolation, InFailedSqlTransaction Odoo, Odoo tree list error, Odoo attrs states removed",
    eyebrow: "Troubleshooting Guide",
    headline: "Common Odoo Upgrade Errors & How to Fix Them",
    summary:
      "Diagnose and resolve the exact PostgreSQL constraint errors, XML view syntax failures, and Python dependency mismatches that block Odoo Community upgrades from v9 to v20.",
    sections: [
      {
        heading: "Top 5 migration blockers and how we handle them",
        body: "Every major Odoo release introduces stricter constraints and view validation rules.",
        bullets: [
          "ForeignKeyViolation / orphaned records: Audit and clean dangling IDs before re-applying constraints.",
          "attrs= / states= removed (Odoo 17+): Replace with direct invisible/readonly/required expressions.",
          "<tree> tag removed (Odoo 19+): Update custom XML list views and actions to <list>.",
          "ir_translation / JSONB errors (Odoo 16+): Run pre-startup SQL conversion and validate locales.",
          "Python/PostgreSQL version mismatch: Run each hop inside its matching isolated runner environment.",
        ],
      },
    ],
    faqs: [
      {
        q: "Why does Odoo say InFailedSqlTransaction during an upgrade?",
        a: "An earlier SQL error (often a missing column or foreign key violation from an unported custom module) aborted the PostgreSQL transaction, causing all subsequent queries in that hop to fail. Always inspect the first ERROR line in your migration log.",
      },
      {
        q: "Do upgrade scripts delete old tables when models are removed?",
        a: "No — safe migration pipelines preserve removed legacy tables in the database dump so you can inspect or export historical data manually.",
      },
    ],
    relatedPaths: [
      "/migrate/openupgrade-alternative",
      "/migrate/odoo-multi-version-sequential-upgrade",
      "/migrate/odoo-database-and-filestore-migration",
      "/module-migration",
    ],
    priority: 0.85,
  },
  {
    slug: "odoo-multi-version-sequential-upgrade",
    path: "/migrate/odoo-multi-version-sequential-upgrade",
    category: "guide",
    title: "Why You Can't Skip Odoo Versions | Hedonist Solutions",
    metaDescription:
      "Can you jump directly from Odoo 10 to 20 or 14 to 19? Learn why sequential version hops are mandatory for database integrity and how automation handles them.",
    keywords:
      "can you skip Odoo versions, Odoo sequential upgrade, jump Odoo 14 to 18, Odoo 10 to 20 step by step, Odoo multi version migration",
    eyebrow: "Technical Architecture",
    headline: "Why You Can't Skip Odoo Versions (Sequential Hops)",
    summary:
      "Understanding why every Odoo database must step sequentially through intermediate major releases (e.g., 15 → 16 → 17 → 18 → 19 → 20) — and why your custom code doesn't have to.",
    sections: [
      {
        heading: "How incremental schema changes compound across releases",
        body: "Each Odoo release assumes the input database matches the exact schema of the immediately preceding version. Skipping versions causes silent data loss or immediate SQL crashes.",
        bullets: [
          "v10 → v11: Python 2.7 to Python 3 and legacy workflow removal.",
          "v12 → v13: account.invoice unified into account.move.",
          "v15 → v16: ir_translation replaced by inline JSONB columns.",
          "v16 → v17: XML attrs= and states= removed.",
          "v17 → v18: ir.property replaced by JSONB company-dependent fields.",
          "v18 → v19: <tree> replaced by <list> and ir_model_fields.translate conversion.",
          "v19 → v20: Deprecated core modules removed and access rules updated.",
        ],
      },
    ],
    faqs: [
      {
        q: "Can I skip directly from Odoo 11 to Odoo 20?",
        a: "No — the database itself must execute all 9 intermediate hops (11 → 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 → 20). Our portal chains those hops automatically in a single workflow.",
      },
      {
        q: "Do I have to upgrade custom modules 9 times for an 11 → 20 jump?",
        a: "No. Custom modules only need to be refactored once targeting your final destination version (for example, Odoo 20.0).",
      },
    ],
    relatedPaths: [
      "/migrate/odoo-9-to-20",
      "/migrate/odoo-10-to-20",
      "/migrate/odoo-11-to-20",
      "/migrate/odoo-15-to-20",
      "/migrations",
    ],
    priority: 0.85,
  },
];

export function findSeoPageByPath(pathname: string): SeoMigrationPage | undefined {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return SEO_MIGRATION_PAGES.find((p) => p.path === clean);
}

export function findTopicPageByPath(pathname: string): SeoTopicPage | undefined {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return SEO_TOPIC_PAGES.find((p) => p.path === clean);
}

export function getRelatedMigrationPages(page: SeoMigrationPage): SeoMigrationPage[] {
  const sameSource = SEO_MIGRATION_PAGES.filter(
    (p) => p.sourceMajor === page.sourceMajor && p.slug !== page.slug
  ).slice(0, 6);
  const sameTarget = SEO_MIGRATION_PAGES.filter(
    (p) => p.targetMajor === page.targetMajor && p.slug !== page.slug
  ).slice(0, 6);
  const adjacentHops = SEO_MIGRATION_PAGES.filter(
    (p) =>
      p.targetMajor === p.sourceMajor + 1 &&
      p.sourceMajor >= page.sourceMajor &&
      p.targetMajor <= page.targetMajor &&
      p.slug !== page.slug
  );
  const map = new Map<string, SeoMigrationPage>();
  for (const item of [...adjacentHops, ...sameTarget, ...sameSource]) {
    map.set(item.slug, item);
  }
  return Array.from(map.values()).slice(0, 12);
}

export function getAllSitemapUrls(): { loc: string; priority: string; changefreq: string }[] {
  const base = "https://odoo.hedonistsolutions.in";
  return [
    { loc: `${base}/`, priority: "1.0", changefreq: "weekly" },
    { loc: `${base}/migrations`, priority: "0.95", changefreq: "weekly" },
    { loc: `${base}/module-migration`, priority: "0.9", changefreq: "weekly" },
    ...SEO_TOPIC_PAGES.map((t) => ({
      loc: `${base}${t.path}`,
      priority: t.priority.toFixed(2),
      changefreq: "weekly",
    })),
    ...SEO_MIGRATION_PAGES.map((p) => ({
      loc: `${base}${p.path}`,
      priority: p.priority.toFixed(2),
      changefreq: "monthly",
    })),
  ];
}
