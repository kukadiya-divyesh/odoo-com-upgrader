import { ArrowRight, CheckCircle2, FileArchive, Layers, ShieldCheck, Wrench } from "lucide-react";

interface Props {
  targetVersion?: number;
  compact?: boolean;
  onSignup?: () => void;
  onOpenPath?: (path: string) => void;
}

const WHAT_WE_DID = [
  {
    title: "Built All 11 Sequential Upgrade Hops (v9 → v20)",
    desc: "Automated hop manifests, pre-startup SQL scripts, and conversion hooks chaining all 66 upgrade paths from Odoo 9.0 to 20.0 online — including Python 2.7 → 3.12+ and PostgreSQL 9.x → 18.",
  },
  {
    title: "Mapped Breaking Schema, ORM & View Changes",
    desc: "Handles key milestones across releases — Python 2→3, account.invoice→account.move, JSONB translations, attrs=/states= removal, <tree>→<list>, and removed modules.",
  },
  {
    title: "Fixed Restore-Ready Odoo Backup Packaging",
    desc: "Outputs a clean Odoo-restorable .zip with root dump.sql, manifest.json, and intact filestore/ so Odoo Database Manager restores cleanly with no missing dump.sql errors.",
  },
  {
    title: "Built Live Worker Streaming & Neutralized Sandbox",
    desc: "Supports real-time 9-stage progress logs over WebSocket, automatic Enterprise/custom module detection, and safe Test database neutralization before go-live.",
  },
];

const WHAT_WE_DELIVER = [
  {
    title: "Odoo-Restorable Database Backup (.zip)",
    desc: "Clean root-level dump.sql + manifest.json + complete filestore/ directory ready for direct upload into Odoo Database Manager.",
  },
  {
    title: "Dedicated Migration Kit (.zip)",
    desc: "Separate engineering bundle containing hop manifests, generated pre-startup & cleanup SQL, module compatibility report, and step-by-step README.",
  },
  {
    title: "Module & Risk Audit Report",
    desc: "Clear inventory of installed addons, removed core modules, Enterprise modules without Community code, PostgreSQL version, and UI cleanup actions.",
  },
  {
    title: "2 Free Test Runs or Production Upgrade",
    desc: "Run up to 2 free neutralized Test databases (crons, emails, and payments paused) or purchase a Production migration (₹8,000 INR in India / $100 USD international).",
  },
];

export default function MigrationDeliverables({ targetVersion, compact = false, onSignup, onOpenPath }: Props) {
  const versionSuffix = targetVersion ? ` for Odoo ${targetVersion}` : "";

  if (compact) {
    return (
      <section className="card" style={{ marginBottom: 20 }}>
        <span className="label-mono">Engineering &amp; Deliverables{versionSuffix}</span>
        <h2 className="seo-h2" style={{ marginBottom: 14 }}>
          What we did &amp; what we deliver
        </h2>
        <div className="seo-compare-grid" style={{ marginBottom: 0 }}>
          <div style={{ minWidth: 0 }}>
            <h3 className="seo-h3" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <Wrench size={16} color="var(--primary)" /> What we did
            </h3>
            <ul className="seo-check-list" style={{ gap: 9 }}>
              {WHAT_WE_DID.map((item) => (
                <li key={item.title} style={{ fontSize: 14 }}>
                  <CheckCircle2 size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                  <span>
                    <strong>{item.title}:</strong> {item.desc}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 className="seo-h3" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <FileArchive size={16} color="var(--primary)" /> What we deliver
            </h3>
            <ul className="seo-check-list" style={{ gap: 9 }}>
              {WHAT_WE_DELIVER.map((item) => (
                <li key={item.title} style={{ fontSize: 14 }}>
                  <CheckCircle2 size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                  <span>
                    <strong>{item.title}:</strong> {item.desc}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="landing-section">
      <div className="landing-inner">
        <div style={{ textAlign: "center" }}>
          <span className="label-mono">Transparency &amp; Deliverables</span>
          <h2 className="landing-h2">What we did &amp; what we deliver in every Odoo migration</h2>
          <p className="landing-sub">
            Everything engineered under the hood for reliable Odoo 9 to 20 Community database migrations — and every
            artifact you download when your upgrade completes.
          </p>
        </div>

        <figure
          style={{
            margin: "0 auto 28px",
            maxWidth: 540,
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: "0 12px 32px rgba(13, 17, 23, 0.06)",
          }}
        >
          <img
            src="/images/odoo-migration-deliverables-kit.jpg"
            alt="Deliverables preview showing the Odoo-restorable database backup archive with intact filestore alongside the engineering Migration Kit blueprint and audit checklist"
            style={{ display: "block", width: "100%", height: "auto" }}
          />
        </figure>

        <div className="seo-compare-grid" style={{ alignItems: "stretch" }}>
          <div className="card landing-card" style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <span className="landing-icon-box">
                <Layers size={20} />
              </span>
              <div>
                <span className="label-mono" style={{ display: "block", marginBottom: 2 }}>
                  Inside the Engine
                </span>
                <h3 style={{ margin: 0, fontSize: 19 }}>What We Did</h3>
              </div>
            </div>
            <ul className="seo-check-list">
              {WHAT_WE_DID.map((item) => (
                <li key={item.title}>
                  <CheckCircle2 size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                  <span>
                    <strong>{item.title}:</strong>{" "}
                    <span style={{ color: "var(--text-muted)" }}>{item.desc}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card landing-card seo-compare-target" style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <span className="landing-icon-box">
                <ShieldCheck size={20} />
              </span>
              <div>
                <span className="label-mono" style={{ display: "block", marginBottom: 2 }}>
                  Ready to Download
                </span>
                <h3 style={{ margin: 0, fontSize: 19 }}>What We Deliver</h3>
              </div>
            </div>
            <ul className="seo-check-list">
              {WHAT_WE_DELIVER.map((item) => (
                <li key={item.title}>
                  <CheckCircle2 size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                  <span>
                    <strong>{item.title}:</strong>{" "}
                    <span style={{ color: "var(--text-muted)" }}>{item.desc}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {(onSignup || onOpenPath) && (
          <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
            {onSignup && (
              <button className="btn btn-primary" onClick={onSignup}>
                Try Free Test Migration <ArrowRight size={15} />
              </button>
            )}
            {onOpenPath && (
              <a
                href="/module-migration"
                className="btn"
                style={{ textDecoration: "none" }}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPath("/module-migration");
                }}
              >
                Need Custom Module Porting?
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
