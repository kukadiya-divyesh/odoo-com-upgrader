import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb } from "lucide-react";
import { SEO_MIGRATION_PAGES, type SeoMigrationPage } from "../data/seoPages";

interface Props {
  page: SeoMigrationPage;
  onHome: () => void;
  onLogin: () => void;
  onSignup: () => void;
  onOpenPath: (path: string) => void;
}

export default function MigrationGuidePage({ page, onHome, onLogin, onSignup, onOpenPath }: Props) {
  const related = SEO_MIGRATION_PAGES.filter((p) => p.slug !== page.slug);

  return (
    <div className="app-shell">
      <header className="navbar">
        <button className="brand" onClick={onHome}>
          <img src="/logo-horizontal.svg" alt="Hedonist Solutions" className="brand-logo" />
          <span className="brand-divider" />
          <span className="brand-product">Odoo Upgrader</span>
        </button>

        <nav className="nav-links">
          <button className="btn btn-sm" onClick={onLogin}>
            Sign in
          </button>
          <button className="btn btn-primary btn-sm" onClick={onSignup}>
            Start Upgrade <ArrowRight size={14} />
          </button>
        </nav>
      </header>

      <main className="main-content">
        <section className="landing-section" style={{ paddingTop: 42 }}>
          <div className="landing-inner" style={{ maxWidth: 880 }}>
            <button className="btn btn-sm" onClick={onHome} style={{ marginBottom: 22 }}>
              <ArrowLeft size={14} /> Back to Home
            </button>

            <span className="label-mono">
              Odoo {page.source} → {page.target} · {page.hops.length} {page.hops.length === 1 ? "Step" : "Sequential Steps"}
            </span>
            <h1 className="landing-title" style={{ textAlign: "left", margin: "6px 0 14px", maxWidth: "100%" }}>
              {page.headline}
            </h1>
            <p className="landing-lead" style={{ textAlign: "left", margin: "0 0 24px", maxWidth: 740 }}>
              {page.summary}
            </p>

            <div className="version-pill-grid" style={{ justifyContent: "flex-start", marginBottom: 28 }}>
              {page.hops.map((hop) => (
                <span key={hop} className="version-pill">
                  {hop}
                </span>
              ))}
            </div>

            <div className="landing-cta-row" style={{ justifyContent: "flex-start", marginBottom: 40 }}>
              <button className="btn btn-primary btn-lg" onClick={onSignup}>
                Start {page.source} → {page.target} Upgrade <ArrowRight size={17} />
              </button>
              <button className="btn btn-lg" onClick={onLogin}>
                Sign in to Dashboard
              </button>
            </div>

            <div className="card" style={{ marginBottom: 20 }}>
              <span className="label-mono">Key Upgrade Checks</span>
              <h2 className="landing-h2" style={{ fontSize: 22, marginBottom: 16 }}>
                What changes between Odoo {page.source} and {page.target}
              </h2>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }}>
                {page.keyChanges.map((item) => (
                  <li key={item} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 15, color: "var(--text)" }}>
                    <CheckCircle2 size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 4 }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card" style={{ marginBottom: 28 }}>
              <span className="label-mono">Best Practices</span>
              <h2 className="landing-h2" style={{ fontSize: 22, marginBottom: 16 }}>
                Recommended checklist before going live
              </h2>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }}>
                {page.tips.map((tip) => (
                  <li key={tip} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 15, color: "var(--text-muted)" }}>
                    <Lightbulb size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 4 }} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <span className="label-mono">Other Popular Paths</span>
              <div className="version-pill-grid" style={{ justifyContent: "flex-start", marginTop: 10 }}>
                {related.map((r) => (
                  <a
                    key={r.slug}
                    href={r.path}
                    className="version-pill"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPath(r.path);
                    }}
                  >
                    Odoo {r.source} → {r.target}
                  </a>
                ))}
              </div>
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
