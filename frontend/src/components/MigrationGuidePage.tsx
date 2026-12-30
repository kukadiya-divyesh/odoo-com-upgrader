import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Lightbulb } from "lucide-react";
import {
  ODOO_VERSIONS,
  getRelatedMigrationPages,
  type SeoMigrationPage,
} from "../data/seoPages";
import MigrationDeliverables from "./MigrationDeliverables";
import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";

interface Props {
  page: SeoMigrationPage;
  onHome: () => void;
  onLogin: () => void;
  onSignup: () => void;
  onOpenPath: (path: string) => void;
}

export default function MigrationGuidePage({ page, onHome, onLogin, onSignup, onOpenPath }: Props) {
  const related = getRelatedMigrationPages(page);
  const srcMeta = ODOO_VERSIONS[page.sourceMajor];
  const dstMeta = ODOO_VERSIONS[page.targetMajor];
  const targetHubPath =
    page.targetMajor === 20 || page.targetMajor === 19 || page.targetMajor === 18
      ? `/migrate/to-odoo-${page.targetMajor}`
      : "/migrations";

  return (
    <div className="app-shell">
      <PublicHeader
        onHome={onHome}
        onModuleMigration={() => onOpenPath("/module-migration")}
        onMigrations={() => onOpenPath("/migrations")}
        onLogin={onLogin}
        onSignup={onSignup}
        active="guide"
      />

      <main className="main-content">
        <article className="landing-section" style={{ paddingTop: 42 }}>
          <div className="landing-inner" style={{ maxWidth: 920 }}>
            <nav aria-label="Breadcrumb" className="seo-breadcrumb">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onHome();
                }}
              >
                Home
              </a>
              <span>/</span>
              <a
                href="/migrations"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPath("/migrations");
                }}
              >
                Migrations
              </a>
              <span>/</span>
              <span aria-current="page">
                Odoo {page.sourceMajor} to {page.targetMajor}
              </span>
            </nav>

            <div style={{ marginBottom: 16 }}>
              <button className="btn btn-sm" onClick={() => onOpenPath("/migrations")}>
                <ArrowLeft size={14} /> All Migration Paths
              </button>
            </div>

            <span className="label-mono" style={{ display: "block", marginBottom: 8 }}>
              Odoo {page.source} → {page.target} · {page.hops.length}{" "}
              {page.hops.length === 1 ? "Step" : "Sequential Steps"}
            </span>
            <h1 className="landing-title seo-h1-left">{page.headline}</h1>
            <p className="landing-lead seo-lead-left">{page.summary}</p>

            <figure
              style={{
                margin: "0 0 24px",
                background: "#ffffff",
                border: "1px solid var(--border)",
                borderRadius: 14,
                overflow: "hidden",
              }}
            >
              <img
                src="/images/odoo-10-to-20-old-to-new.jpg"
                alt={`Old-to-new Odoo ${page.sourceMajor} to ${page.targetMajor} Community database migration diagram showing legacy backup upgraded to modern workspace`}
                style={{ display: "block", width: "100%", height: "auto" }}
              />
            </figure>

            {/* Runtime comparison */}
            <div className="seo-compare-grid">
              <div className="card seo-compare-card">
                <span className="label-mono">Source · Released {srcMeta.releaseYear}</span>
                <h2 className="seo-compare-title">Odoo {srcMeta.label} Community</h2>
                <ul className="seo-meta-list">
                  <li>
                    <strong>Runtime:</strong> {srcMeta.python}
                  </li>
                  <li>
                    <strong>PostgreSQL:</strong> {srcMeta.postgres}
                  </li>
                  <li>
                    <strong>Frontend:</strong> {srcMeta.jsFramework}
                  </li>
                </ul>
              </div>
              <div className="card seo-compare-card seo-compare-target">
                <span className="label-mono">Target · Released {dstMeta.releaseYear}</span>
                <h2 className="seo-compare-title">Odoo {dstMeta.label} Community</h2>
                <ul className="seo-meta-list">
                  <li>
                    <strong>Runtime:</strong> {dstMeta.python}
                  </li>
                  <li>
                    <strong>PostgreSQL:</strong> {dstMeta.postgres}
                  </li>
                  <li>
                    <strong>Frontend:</strong> {dstMeta.jsFramework}
                  </li>
                </ul>
              </div>
            </div>

            <div className="version-pill-grid" style={{ justifyContent: "flex-start", marginBottom: 26 }}>
              {page.hops.map((hop) => {
                const match = hop.match(/(\d+)\.0 → (\d+)\.0/);
                const hopPath = match ? `/migrate/odoo-${match[1]}-to-${match[2]}` : null;
                return hopPath && hopPath !== page.path ? (
                  <a
                    key={hop}
                    href={hopPath}
                    className="version-pill"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPath(hopPath);
                    }}
                  >
                    {hop}
                  </a>
                ) : (
                  <span key={hop} className="version-pill">
                    {hop}
                  </span>
                );
              })}
            </div>

            <div className="landing-cta-row" style={{ justifyContent: "flex-start", marginBottom: 34 }}>
              <button className="btn btn-primary btn-lg" onClick={onSignup}>
                Start {page.sourceMajor} → {page.targetMajor} Upgrade <ArrowRight size={17} />
              </button>
              <button className="btn btn-lg" onClick={onLogin}>
                Sign in to Dashboard
              </button>
            </div>

            <section className="card" style={{ marginBottom: 20 }}>
              <span className="label-mono">Key Upgrade Checks</span>
              <h2 className="seo-h2" style={{ marginBottom: 14 }}>
                What changes between Odoo {page.sourceMajor} and Odoo {page.targetMajor}
              </h2>
              <ul className="seo-check-list">
                {page.keyChanges.map((item) => (
                  <li key={item}>
                    <CheckCircle2 size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card" style={{ marginBottom: 20 }}>
              <span className="label-mono">Best Practices</span>
              <h2 className="seo-h2" style={{ marginBottom: 14 }}>
                Recommended checklist before going live on Odoo {page.targetMajor}
              </h2>
              <ul className="seo-check-list">
                {page.tips.map((tip) => (
                  <li key={tip} style={{ color: "var(--text-muted)" }}>
                    <Lightbulb size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>

            <MigrationDeliverables compact targetVersion={page.targetMajor} />

            <section className="card" style={{ marginBottom: 26 }}>
              <span className="label-mono">People Also Ask</span>
              <h2 className="seo-h2" style={{ marginBottom: 14 }}>
                Odoo {page.sourceMajor} to {page.targetMajor} Migration FAQ
              </h2>
              <div className="faq-list">
                {page.faqs.map((faq) => (
                  <div key={faq.q} className="seo-faq-block">
                    <h3 className="seo-h3">{faq.q}</h3>
                    <p>{faq.a}</p>
                  </div>
                ))}
              </div>
            </section>

            <section style={{ marginBottom: 24 }}>
              <span className="label-mono">Related Migration Paths</span>
              <h2 className="seo-h2" style={{ marginBottom: 12 }}>
                Explore more Odoo Community upgrade guides
              </h2>
              <div className="version-pill-grid" style={{ justifyContent: "flex-start", marginBottom: 14 }}>
                <a
                  href={targetHubPath}
                  className="version-pill"
                  style={{ textDecoration: "none", borderColor: "var(--primary-border)", color: "var(--primary)" }}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPath(targetHubPath);
                  }}
                >
                  All Upgrades to Odoo {page.targetMajor}
                </a>
                <a
                  href="/module-migration"
                  className="version-pill"
                  style={{ textDecoration: "none" }}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPath("/module-migration");
                  }}
                >
                  Custom Module Migration
                </a>
                <a
                  href="/migrate/odoo-community-migration-checklist"
                  className="version-pill"
                  style={{ textDecoration: "none" }}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPath("/migrate/odoo-community-migration-checklist");
                  }}
                >
                  Migration Checklist
                </a>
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
                    Odoo {r.sourceMajor} → {r.targetMajor}
                  </a>
                ))}
              </div>
              <p style={{ fontSize: 13.5, color: "var(--text-muted)", margin: 0 }}>
                Need custom addon refactoring for Odoo {page.targetMajor}? Contact{" "}
                <a href="mailto:hello@hedonistsolutions.in" style={{ color: "var(--primary)", fontWeight: 600 }}>
                  hello@hedonistsolutions.in
                </a>{" "}
                or review{" "}
                <a
                  href="https://oca.github.io/OpenUpgrade/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="seo-ext-link"
                >
                  OCA OpenUpgrade Docs <ExternalLink size={12} />
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </main>

      <PublicFooter onOpenPath={onOpenPath} />
    </div>
  );
}
