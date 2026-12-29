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

import { SEO_MIGRATION_PAGES } from "../data/seoPages";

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
    q: "Can I migrate Odoo Community directly from version 15 to 20?",
    a: "Odoo cannot skip major versions directly. Our platform automatically chains sequential upgrades step-by-step (15.0 → 16.0 → 17.0 → 18.0 → 19.0 → 20.0) into one seamless workflow.",
  },
  {
    q: "Which Odoo backup formats are supported?",
    a: "You can upload standard Odoo .zip backups (with filestore), plain .sql dumps, or custom PostgreSQL .dump archives up to 10 GB.",
  },
  {
    q: "What is the difference between Test and Production Migration?",
    a: "Test Migration creates a neutralized copy with scheduled actions, emails, and payment providers paused so you can safely validate the upgrade. Production Migration preserves all active configurations intact.",
  },
  {
    q: "Which Odoo versions are supported?",
    a: "All major Odoo Community Edition versions from Odoo 10.0 through Odoo 20.0 are supported via sequential version hops.",
  },
];

const VERSIONS = ["10 → 11", "11 → 12", "12 → 13", "13 → 14", "14 → 15", "15 → 16", "16 → 17", "17 → 18", "18 → 19", "19 → 20"];

export default function LandingPage({ onLogin, onSignup, onOpenPath }: Props) {
  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="brand">
          <img src="/logo-horizontal.svg" alt="Hedonist Solutions" className="brand-logo" />
          <span className="brand-divider" />
          <span className="brand-product">Odoo Upgrader</span>
        </div>

        <nav className="nav-links">
          <button className="btn btn-sm" onClick={onLogin}>
            Sign in
          </button>
          <button className="btn btn-primary btn-sm" onClick={onSignup}>
            Start Free Upgrade <ArrowRight size={14} />
          </button>
        </nav>
      </header>

      <main className="main-content">
        {/* Hero */}
        <section className="landing-hero">
          <div className="landing-inner">
            <span className="label-mono">Odoo Community Edition · v10 → v20</span>
            <h1 className="landing-title">
              Upgrade your Odoo Community database{" "}
              <span className="landing-accent">in minutes.</span>
            </h1>
            <p className="landing-lead">
              A fast, easy-to-use migration portal built by Hedonist Solutions. Upload your backup, detect modules
              automatically, run sequential upgrades from Odoo 10 to 20, and download your ready upgrade package —
              no complex setup required.
            </p>
            <div className="landing-cta-row">
              <button className="btn btn-primary btn-lg" onClick={onSignup}>
                Start Immediate Upgrade <ArrowRight size={17} />
              </button>
              <button className="btn btn-lg" onClick={onLogin}>
                Sign in to Dashboard
              </button>
            </div>
            <div className="landing-chips">
              <span className="badge badge-primary">Odoo 10.0 → 20.0</span>
              <span className="badge badge-muted">Up to 10 GB Backups</span>
              <span className="badge badge-muted">Test & Production Modes</span>
              <span className="badge badge-muted">Installable PWA</span>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="landing-section">
          <div className="landing-inner">
            <span className="label-mono">01 / Simple 3-Step Workflow</span>
            <h2 className="landing-h2">From old Odoo backup to ready upgrade in 3 steps</h2>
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

        {/* Supported Versions */}
        <section className="landing-section">
          <div className="landing-inner" style={{ textAlign: "center" }}>
            <span className="label-mono">03 / Full Version Coverage</span>
            <h2 className="landing-h2">Every major Odoo Community hop, supported sequentially</h2>
            <p className="landing-sub">
              Jump across one version or chain multiple versions automatically (for example, Odoo 15 → 20 runs all 5
              hops in order).
            </p>
            <div className="version-pill-grid">
              {VERSIONS.map((v) => (
                <span key={v} className="version-pill">
                  Odoo {v}
                </span>
              ))}
            </div>
            <div style={{ marginTop: 28 }}>
              <span className="label-mono">Popular Upgrade Guides</span>
              <div className="version-pill-grid" style={{ marginTop: 10 }}>
                {SEO_MIGRATION_PAGES.map((p) => (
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
                    Odoo {p.source} → {p.target} Guide
                  </a>
                ))}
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

      <footer className="footer">
        <div className="footer-inner">
          <span>© {new Date().getFullYear()} Hedonist Solutions Pvt. Ltd. · Odoo Community Upgrader</span>
          <span>
            Surat, Gujarat, India · <a href="mailto:hello@hedonistsolutions.in">hello@hedonistsolutions.in</a> ·{" "}
            <a href="https://hedonistsolutions.in" target="_blank" rel="noreferrer">
              hedonistsolutions.in
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
