import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  GitBranch,
  Layers,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  Zap,
} from "lucide-react";

import { POPULAR_MIGRATION_PATHS, SEO_MIGRATION_PAGES } from "../data/seoPages";
import MigrationDeliverables from "./MigrationDeliverables";
import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";

interface Props {
  onLogin: () => void;
  onSignup: () => void;
  onOpenPath?: (path: string) => void;
}

const STEPS = [
  {
    num: "01",
    icon: UploadCloud,
    title: "Upload Your Backup",
    desc: "Drop your Odoo .zip backup (with filestore), .sql dump, or PostgreSQL .dump archive up to 10 GB.",
  },
  {
    num: "02",
    icon: GitBranch,
    title: "Choose Target Version",
    desc: "Your current Odoo version is detected automatically. Pick any target up to v20 and choose Test or Production mode.",
  },
  {
    num: "03",
    icon: Download,
    title: "Track Live & Download",
    desc: "Follow all 9 upgrade stages in real time, review module & template warnings, and download your ready package.",
  },
];

const FEATURES = [
  {
    icon: Layers,
    title: "Sequential Multi-Version Upgrades",
    desc: "Skip manual guesswork. Need Odoo 15 to 20? We automatically chain every required hop (15 → 16 → 17 → 18 → 19 → 20) in one run.",
  },
  {
    icon: FileSearch,
    title: "Automatic Module Inspection",
    desc: "Instantly detects installed modules, deprecated core apps, Enterprise modules, PostgreSQL version, and filestore attachments.",
  },
  {
    icon: ShieldCheck,
    title: "Test & Production Modes",
    desc: "Validate safely with a neutralized Test copy (emails, cron jobs & payments paused) or run a full Production migration with data intact.",
  },
  {
    icon: Zap,
    title: "Immediate Progress & Logs",
    desc: "Watch live status updates at every stage with searchable technical logs and downloadable reports for your engineering team.",
  },
  {
    icon: CheckCircle2,
    title: "Filestore & Schema Ready",
    desc: "Carries attachments cleanly alongside pre-startup SQL safeguards, version-specific hook scripts, and integrity checks.",
  },
  {
    icon: Smartphone,
    title: "Mobile Friendly & PWA",
    desc: "Install Odoo Upgrader on your phone or desktop to monitor migrations and review logs from anywhere.",
  },
];

const FAQS = [
  {
    q: "Is there an upgrade.odoo.com alternative for Odoo Community Edition?",
    a: "Yes. Hedonist Odoo Community Upgrader is built specifically for Odoo Community Edition — unlike upgrade.odoo.com (which is Enterprise-only) and v15+-only tools. Upload a backup from Odoo 9.0 through 19.0, run sequential hops up to Odoo 20.0, track 9 stages live, and download a restore-ready ZIP with filestore.",
  },
  {
    q: "Can I migrate Odoo 9 or 10 (Python 2.7) directly to Odoo 20 (Python 3.12+)?",
    a: "Yes. Odoo cannot skip major versions safely because Python 2.7→3.12+, PostgreSQL 9.x→18, accounting (account.invoice→account.move), and XML views change per release. Our platform automatically chains all required sequential hops (for example, 9.0 → 10.0 → … → 20.0) into one online workflow.",
  },
  {
    q: "Which Odoo backup formats and sizes are supported?",
    a: "Upload standard Odoo .zip backups (with filestore), plain PostgreSQL .sql dumps, or custom .dump archives up to 10 GB via resumable uploads.",
  },
  {
    q: "What happens to custom and third-party modules during an upgrade?",
    a: "Core database tables are upgraded sequentially across every hop, while custom and third-party modules without target-version code are safely disabled in the UI without deleting underlying table data. You only need to port custom module code once to your final target version.",
  },
  {
    q: "What is the difference between Test and Production Migration?",
    a: "Test Migration creates a neutralized copy with scheduled actions (crons), outgoing emails, and payment providers paused so you can safely validate reports before cutover. Production Migration preserves all active configurations intact.",
  },
  {
    q: "How much does Odoo Community database migration cost?",
    a: "Every account includes 2 free Test / Neutralized migrations. Production migrations cost ₹8,000 INR for customers in India and $100 USD for international customers, paid securely via Razorpay.",
  },
  {
    q: "What do you deliver after a migration completes?",
    a: "You receive an Odoo-restorable backup .zip (root dump.sql, manifest.json, and complete filestore/), a separate Migration Kit .zip (hop manifests, pre-startup SQL scripts, and README), a module & Enterprise risk audit report, and full 9-stage live log transcripts.",
  },
  {
    q: "How is this different from manual OCA OpenUpgrade CLI scripts?",
    a: "Manual OpenUpgrade requires juggling multiple Python 2.7/3.x and PostgreSQL environments locally. Hedonist automates all 66 upgrade paths (Odoo 9.0 to 20.0), inspects modules upfront, streams live progress logs, and packages clean restore-ready ZIP backups in one portal.",
  },
];

const VERSIONS = [
  "9 → 10",
  "10 → 11",
  "11 → 12",
  "12 → 13",
  "13 → 14",
  "14 → 15",
  "15 → 16",
  "16 → 17",
  "17 → 18",
  "18 → 19",
  "19 → 20",
];

const POPULAR_GUIDE_PAGES = POPULAR_MIGRATION_PATHS.map((path) =>
  SEO_MIGRATION_PAGES.find((p) => p.path === path)
).filter((p): p is NonNullable<typeof p> => Boolean(p));

export default function LandingPage({ onLogin, onSignup, onOpenPath }: Props) {
  return (
    <div className="app-shell">
      <PublicHeader
        onHome={() => onOpenPath?.("/")}
        onModuleMigration={() => onOpenPath?.("/module-migration")}
        onMigrations={() => onOpenPath?.("/migrations")}
        onLogin={onLogin}
        onSignup={onSignup}
        active="home"
      />

      <main className="main-content">
        {/* Hero */}
        <section className="landing-hero">
          <div className="landing-inner">
            <span className="label-mono">Odoo Migration · OpenUpgrade Alternative · v9 → v20</span>
            <h1 className="landing-title">
              Odoo 9 to 20 database migration{" "}
              <span className="landing-accent">made effortless.</span>
            </h1>
            <p className="landing-lead">
              The online <strong>upgrade.odoo.com alternative</strong> built for Odoo Community Edition. Upload any
              backup from Odoo 9 to 19 (including Python 2.7 → 3.12+ legacy databases), audit modules automatically,
              chain every sequential hop up to Odoo 20, and download a restore-ready ZIP with root dump.sql and
              filestore intact.
            </p>
            <div className="landing-cta-row">
              <button className="btn btn-primary btn-lg" onClick={onSignup}>
                Start Free Test Migration <ArrowRight size={17} />
              </button>
              <button className="btn btn-lg" onClick={() => onOpenPath?.("/migrations")}>
                Browse All 66 Paths
              </button>
            </div>
            <div className="landing-chips">
              <span className="badge badge-success">2 Free Test Runs (Neutralized)</span>
              <span className="badge badge-primary">All 66 Paths · Odoo 9.0 → 20.0</span>
              <span className="badge badge-muted">Python 2.7 → 3.12+ Ready</span>
              <span className="badge badge-muted">₹8,000 India / $100 USD Global (Prod)</span>
            </div>

            <figure
              style={{
                margin: "36px auto 0",
                maxWidth: 960,
                background: "var(--surface, #ffffff)",
                border: "1px solid var(--border)",
                borderRadius: 16,
                overflow: "hidden",
                boxShadow: "0 18px 48px rgba(13, 17, 23, 0.08)",
              }}
            >
              <img
                src="/images/odoo-10-to-20-old-to-new.jpg"
                alt="Visual journey of migrating an old Odoo 9 or 10 Community database into a modern Odoo 20 workspace with intact filestore and analytics"
                style={{ display: "block", width: "100%", height: "auto" }}
              />
              <figcaption
                style={{
                  padding: "12px 18px",
                  fontSize: 13,
                  color: "var(--text-muted)",
                  borderTop: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <span>
                  <strong style={{ color: "var(--text)" }}>Legacy Odoo 9–19 Archive</strong> → Automated sequential hops
                </span>
                <span>
                  <strong style={{ color: "var(--primary)" }}>Modern Odoo 20 Ready</strong> (root dump.sql + filestore)
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* How it works */}
        <section className="landing-section">
          <div className="landing-inner">
            <span className="label-mono">01 / Simple 3-Step Workflow</span>
            <h2 className="landing-h2">How legacy Odoo 9–19 transforms into modern Odoo 20</h2>
            <figure
              style={{
                margin: "0 0 28px",
                background: "#f8fafc",
                border: "1px solid var(--border)",
                borderRadius: 14,
                overflow: "hidden",
              }}
            >
              <img
                src="/images/odoo-10-to-20-migration-pipeline.jpg"
                alt="Three-stage Odoo 9 to 20 migration pipeline showing legacy backup archive vault, sequential upgrade arches carrying filestore attachments, and verified modern server"
                style={{ display: "block", width: "100%", height: "auto" }}
              />
            </figure>
            <div className="landing-grid-3">
              {STEPS.map(({ num, icon: Icon, title, desc }) => (
                <div key={num} className="card landing-card">
                  <div className="landing-step-head">
                    <span className="landing-icon-box">
                      <Icon size={20} />
                    </span>
                    <span className="landing-step-num">{num}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="landing-section landing-section-alt">
          <div className="landing-inner">
            <span className="label-mono">02 / Built for Real Migrations</span>
            <h2 className="landing-h2">Everything you need for safe, repeatable upgrades</h2>
            <div className="landing-grid-3">
              {FEATURES.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="card landing-card">
                  <span className="landing-icon-box" style={{ marginBottom: 14 }}>
                    <Icon size={20} />
                  </span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* What We Did & What We Deliver */}
        <MigrationDeliverables onSignup={onSignup} onOpenPath={onOpenPath} />

        {/* Transparent Pricing */}
        <section className="landing-section landing-section-alt">
          <div className="landing-inner" style={{ maxWidth: 920 }}>
            <span className="label-mono">Simple Country-Wise Pricing</span>
            <h2 className="landing-h2">Free neutralized test runs, flat pricing for production</h2>
            <div className="seo-compare-grid" style={{ marginBottom: 0 }}>
              <div className="card landing-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 18 }}>Test / Neutralized Migration</h3>
                  <span className="badge badge-success">2 Free Runs</span>
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, margin: "12px 0 8px", fontFamily: "var(--display)" }}>
                  $0 <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text-muted)" }}>for 2 test runs</span>
                </div>
                <p style={{ margin: 0 }}>
                  Validate your upgraded Odoo database safely with scheduled crons, outgoing mail servers, and payment
                  providers paused. Includes restore-ready ZIP, module audit, and Migration Kit.
                </p>
              </div>
              <div className="card landing-card seo-compare-target">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 18 }}>Production Migration</h3>
                  <span className="badge badge-blue">Razorpay</span>
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, margin: "12px 0 8px", fontFamily: "var(--display)" }}>
                  ₹8,000{" "}
                  <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text-muted)" }}>
                    India · or $100 USD International
                  </span>
                </div>
                <p style={{ margin: 0 }}>
                  Full live database upgrade preserving active configurations, crons, mail servers, and filestore.
                  Automatically billed in INR (India) or USD (international) via Razorpay checkout.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Versions */}
        <section className="landing-section">
          <div className="landing-inner" style={{ textAlign: "center" }}>
            <span className="label-mono">03 / Full Version Coverage</span>
            <h2 className="landing-h2">Every major Odoo Community hop, supported sequentially</h2>
            <p className="landing-sub">
              Full online support across <strong>all 66 upgrade paths from Odoo 9.0 through Odoo 20.0</strong> (for
              example, 9 → 20 runs all 11 sequential hops in order — including Python 2.7 → 3.12+ and PostgreSQL 9.x →
              18).
            </p>
            <div className="version-pill-grid">
              {VERSIONS.map((v) => {
                const match = v.match(/(\d+) → (\d+)/);
                const hopPath = match ? `/migrate/odoo-${match[1]}-to-${match[2]}` : "/migrations";
                return (
                  <a
                    key={v}
                    href={hopPath}
                    className="version-pill"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => {
                      if (onOpenPath) {
                        e.preventDefault();
                        onOpenPath(hopPath);
                      }
                    }}
                  >
                    Odoo {v}
                  </a>
                );
              })}
            </div>
            <div style={{ marginTop: 28 }}>
              <span className="label-mono">Popular Upgrade Guides &amp; Target Hubs</span>
              <div className="version-pill-grid" style={{ marginTop: 10 }}>
                {[
                  { label: "All to Odoo 20", path: "/migrate/to-odoo-20" },
                  { label: "All to Odoo 19", path: "/migrate/to-odoo-19" },
                  { label: "All to Odoo 18", path: "/migrate/to-odoo-18" },
                ].map((hub) => (
                  <a
                    key={hub.path}
                    href={hub.path}
                    className="version-pill"
                    style={{
                      textDecoration: "none",
                      background: "var(--primary-soft)",
                      borderColor: "var(--primary-border)",
                      color: "var(--primary)",
                    }}
                    onClick={(e) => {
                      if (onOpenPath) {
                        e.preventDefault();
                        onOpenPath(hub.path);
                      }
                    }}
                  >
                    {hub.label}
                  </a>
                ))}
                {POPULAR_GUIDE_PAGES.map((p) => (
                  <a
                    key={p.slug}
                    href={p.path}
                    className="version-pill"
                    style={{ textDecoration: "none", borderColor: "var(--primary-border)", color: "var(--primary)" }}
                    onClick={(e) => {
                      if (onOpenPath) {
                        e.preventDefault();
                        onOpenPath(p.path);
                      }
                    }}
                  >
                    Odoo {p.sourceMajor} → {p.targetMajor} Guide
                  </a>
                ))}
              </div>
              <div style={{ marginTop: 20 }}>
                <a
                  href="/migrations"
                  className="btn"
                  style={{ textDecoration: "none" }}
                  onClick={(e) => {
                    if (onOpenPath) {
                      e.preventDefault();
                      onOpenPath("/migrations");
                    }
                  }}
                >
                  Browse All 66 Version Migration Pages <ArrowRight size={15} />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="landing-section landing-section-alt">
          <div className="landing-inner" style={{ maxWidth: 780 }}>
            <span className="label-mono">04 / Frequently Asked Questions</span>
            <h2 className="landing-h2">Quick answers before you upload</h2>
            <div className="faq-list">
              {FAQS.map((item) => (
                <div key={item.q} className="card landing-faq-item">
                  <h3>{item.q}</h3>
                  <p>{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="landing-section">
          <div className="landing-inner">
            <div className="card landing-cta-banner">
              <div>
                <span className="label-mono">Ready to Upgrade?</span>
                <h2 className="landing-h2" style={{ marginBottom: 8 }}>
                  Run your Odoo Community migration today
                </h2>
                <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 15 }}>
                  Create your account in seconds to upload backups, inspect modules, and monitor upgrades live.
                </p>
              </div>
              <button className="btn btn-primary btn-lg" onClick={onSignup}>
                Create Free Account <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter onOpenPath={onOpenPath} />
    </div>
  );
}
