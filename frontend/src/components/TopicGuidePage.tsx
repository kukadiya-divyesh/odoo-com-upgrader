import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink } from "lucide-react";
import { SEO_MIGRATION_PAGES, SEO_TOPIC_PAGES, type SeoTopicPage } from "../data/seoPages";
import MigrationDeliverables from "./MigrationDeliverables";
import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";

interface Props {
  page: SeoTopicPage;
  onHome: () => void;
  onLogin: () => void;
  onSignup: () => void;
  onOpenPath: (path: string) => void;
}

function getTargetVersionFromHub(slug: string): number | null {
  if (slug === "to-odoo-20") return 20;
  if (slug === "to-odoo-19") return 19;
  if (slug === "to-odoo-18") return 18;
  return null;
}

export default function TopicGuidePage({ page, onHome, onLogin, onSignup, onOpenPath }: Props) {
  const hubTarget = getTargetVersionFromHub(page.slug);
  const hubVersions = hubTarget
    ? SEO_MIGRATION_PAGES.filter((p) => p.targetMajor === hubTarget)
    : [];

  const relatedTopics = SEO_TOPIC_PAGES.filter((t) => t.slug !== page.slug).slice(0, 5);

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
              <span aria-current="page">{page.headline}</span>
            </nav>

            <div style={{ marginBottom: 16 }}>
              <button className="btn btn-sm" onClick={() => onOpenPath("/migrations")}>
                <ArrowLeft size={14} /> All Migration Paths
              </button>
            </div>

            <span className="label-mono" style={{ display: "block", marginBottom: 8 }}>
              {page.eyebrow}
            </span>
            <h1 className="landing-title seo-h1-left">{page.headline}</h1>
            <p className="landing-lead seo-lead-left">{page.summary}</p>

            <div className="landing-cta-row" style={{ justifyContent: "flex-start", marginBottom: 34 }}>
              <button className="btn btn-primary btn-lg" onClick={onSignup}>
                Start Free Test Migration <ArrowRight size={17} />
              </button>
              <button className="btn btn-lg" onClick={onLogin}>
                Sign in to Dashboard
              </button>
            </div>

            {hubTarget && hubVersions.length > 0 && (
              <div className="card" style={{ marginBottom: 22 }}>
                <span className="label-mono">Direct Paths to Odoo {hubTarget}.0</span>
                <h2 className="seo-h2" style={{ marginBottom: 14 }}>
                  Select your current Odoo Community version
                </h2>
                <div className="seo-matrix-grid">
                  {hubVersions.map((p) => (
                    <a
                      key={p.slug}
                      href={p.path}
                      className="seo-matrix-item"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenPath(p.path);
                      }}
                    >
                      <strong>
                        Odoo {p.sourceMajor} → {p.targetMajor}
                      </strong>
                      <span>
                        {p.hops.length} {p.hops.length === 1 ? "hop" : "hops"}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {page.sections.map((section) => (
              <section key={section.heading} className="card" style={{ marginBottom: 20 }}>
                <h2 className="seo-h2" style={{ marginBottom: 10 }}>
                  {section.heading}
                </h2>
                <p style={{ margin: "0 0 14px", fontSize: 15, color: "var(--text-muted)", lineHeight: 1.7 }}>
                  {section.body}
                </p>
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="seo-check-list">
                    {section.bullets.map((b) => (
                      <li key={b}>
                        <CheckCircle2 size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <MigrationDeliverables compact targetVersion={hubTarget ?? undefined} />

            {page.faqs.length > 0 && (
              <section className="card" style={{ marginBottom: 24 }}>
                <span className="label-mono">People Also Ask</span>
                <h2 className="seo-h2" style={{ marginBottom: 14 }}>
                  Frequently Asked Questions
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
            )}

            <section style={{ marginBottom: 24 }}>
              <span className="label-mono">Related Guides &amp; Version Paths</span>
              <div className="version-pill-grid" style={{ justifyContent: "flex-start", marginTop: 10 }}>
                {page.relatedPaths.map((rp) => {
                  const label = rp
                    .replace("/migrate/odoo-", "Odoo ")
                    .replace("-to-", " → ")
                    .replace("/migrate/", "")
                    .replace("/migrations", "All Migration Paths")
                    .replace("/module-migration", "Module Migration")
                    .replace(/-/g, " ");
                  return (
                    <a
                      key={rp}
                      href={rp}
                      className="version-pill"
                      style={{ textDecoration: "none", textTransform: "capitalize" }}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenPath(rp);
                      }}
                    >
                      {label}
                    </a>
                  );
                })}
                {relatedTopics.map((t) => (
                  <a
                    key={t.slug}
                    href={t.path}
                    className="version-pill"
                    style={{ textDecoration: "none" }}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPath(t.path);
                    }}
                  >
                    {t.headline}
                  </a>
                ))}
              </div>
            </section>

            <div className="card" style={{ background: "var(--surface-muted)" }}>
              <h3 className="seo-h3" style={{ marginBottom: 6 }}>
                Official Technical References
              </h3>
              <p style={{ margin: "0 0 10px", fontSize: 14, color: "var(--text-muted)" }}>
                External documentation helpful during complex Odoo Community upgrades:
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 14 }}>
                <a
                  href="https://oca.github.io/OpenUpgrade/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="seo-ext-link"
                >
                  OCA OpenUpgrade Docs <ExternalLink size={13} />
                </a>
                <a
                  href="https://www.odoo.com/documentation"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="seo-ext-link"
                >
                  Odoo Official Documentation <ExternalLink size={13} />
                </a>
                <a
                  href="https://hedonistsolutions.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="seo-ext-link"
                >
                  Hedonist Solutions <ExternalLink size={13} />
                </a>
              </div>
            </div>
          </div>
        </article>
      </main>

      <PublicFooter onOpenPath={onOpenPath} />
    </div>
  );
}
