import { ArrowLeft, ArrowRight, CheckCircle2, Code2, ExternalLink, Mail, ShieldCheck, Wrench } from "lucide-react";
import PublicHeader from "./PublicHeader";

interface Props {
  onHome: () => void;
  onLogin: () => void;
  onSignup: () => void;
}

const SCOPE = [
  {
    icon: Code2,
    title: "Python ORM & API Refactoring",
    desc: "We upgrade deprecated Odoo decorators, removed fields, model renames, and breaking API changes across Odoo 10 to 20.",
  },
  {
    icon: Wrench,
    title: "XML Views, QWeb & Reports",
    desc: "Converts legacy attrs= / states= syntax, replaces <tree> with <list>, and fixes QWeb templates and PDF reports.",
  },
  {
    icon: ShieldCheck,
    title: "Security Rules & Testing",
    desc: "Updates ir.model.access / ir.rule definitions, verifies workflows on a neutralized staging copy, and hands over clean source code.",
  },
];

const CHECKLIST = [
  "Full compatibility audit of every custom & third-party module in your backup.",
  "Data preservation plan so existing tables and historical records stay intact.",
  "Clean Git-ready module code targeting your exact Odoo version (v11 to v20).",
  "End-to-end staging validation before switching production live.",
];

export default function ModuleMigrationPage({ onHome, onLogin, onSignup }: Props) {
  return (
    <div className="app-shell">
      <PublicHeader
        onHome={onHome}
        onModuleMigration={() => undefined}
        onLogin={onLogin}
        onSignup={onSignup}
        active="modules"
      />

      <main className="main-content">
        <section className="landing-section" style={{ paddingTop: 42 }}>
          <div className="landing-inner">
            <button className="btn btn-sm" onClick={onHome} style={{ marginBottom: 22 }}>
              <ArrowLeft size={14} /> Back to Home
            </button>

            <div className="module-layout">
              <div>
                <span className="label-mono">Custom & Third-Party Addons · v10 → v20</span>
                <h1 className="landing-title" style={{ textAlign: "left", margin: "6px 0 14px", maxWidth: "100%" }}>
                  Migration of <span className="landing-accent">Odoo Modules</span>
                </h1>
                <p className="landing-lead" style={{ textAlign: "left", margin: "0 0 28px", maxWidth: 680 }}>
                  Database upgrade tools migrate core Odoo tables — custom and third-party modules need their Python,
                  XML views, JavaScript assets, and access rules updated for the target version. Our Odoo engineering
                  team at Hedonist Solutions ports your modules cleanly so every workflow runs smoothly after your
                  upgrade.
                </p>

                <div className="module-feature-grid">
                  {SCOPE.map(({ icon: Icon, title, desc }) => (
                    <div key={title} className="card landing-card">
                      <span className="landing-icon-box" style={{ marginBottom: 14 }}>
                        <Icon size={20} />
                      </span>
                      <h3>{title}</h3>
                      <p>{desc}</p>
                    </div>
                  ))}
                </div>

                <div className="card" style={{ marginTop: 22 }}>
                  <span className="label-mono">What You Receive</span>
                  <h2 className="landing-h2" style={{ fontSize: 21, marginBottom: 14 }}>
                    End-to-end module porting checklist
                  </h2>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 11 }}>
                    {CHECKLIST.map((item) => (
                      <li key={item} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 15 }}>
                        <CheckCircle2 size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 4 }} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="card landing-cta-banner" style={{ marginTop: 22 }}>
                  <div>
                    <span className="label-mono">Need Module Migration?</span>
                    <h2 className="landing-h2" style={{ fontSize: 22, marginBottom: 6 }}>
                      Talk directly to our Odoo team
                    </h2>
                    <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 14.5 }}>
                      Send your module list or backup summary to{" "}
                      <a href="mailto:hello@hedonistsolutions.in" style={{ color: "var(--primary)", fontWeight: 600 }}>
                        hello@hedonistsolutions.in
                      </a>{" "}
                      for a clear timeline and estimate.
                    </p>
                  </div>
                  <a href="mailto:hello@hedonistsolutions.in?subject=Odoo%20Module%20Migration%20Inquiry" className="btn btn-primary btn-lg">
                    <Mail size={16} /> Contact Us
                  </a>
                </div>
              </div>

              {/* Sticky Contact Sidebar */}
              <aside className="module-sidebar">
                <div className="card" style={{ position: "sticky", top: 88 }}>
                  <span className="label-mono">Contact Us</span>
                  <h3 style={{ margin: "2px 0 8px", fontSize: 19 }}>Get help migrating your custom modules</h3>
                  <p style={{ margin: "0 0 18px", fontSize: 14, color: "var(--text-muted)", lineHeight: 1.6 }}>
                    Share your current Odoo version, target version, and module count. We will respond with an upgrade
                    plan.
                  </p>
                  <a
                    href="mailto:hello@hedonistsolutions.in?subject=Odoo%20Module%20Migration%20Inquiry"
                    className="btn btn-primary"
                    style={{ width: "100%", marginBottom: 10 }}
                  >
                    <Mail size={15} /> Email hello@hedonistsolutions.in
                  </a>
                  <a
                    href="https://hedonistsolutions.in"
                    target="_blank"
                    rel="noreferrer"
                    className="btn"
                    style={{ width: "100%", marginBottom: 16 }}
                  >
                    Visit Hedonist Solutions <ExternalLink size={14} />
                  </a>
                  <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14, fontSize: 13, color: "var(--text-muted)" }}>
                    Already ready to test your database?
                    <button
                      onClick={onSignup}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        background: "none",
                        border: "none",
                        color: "var(--primary)",
                        fontWeight: 600,
                        cursor: "pointer",
                        padding: 0,
                        marginTop: 6,
                      }}
                    >
                      Start Database Upgrade <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              </aside>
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
