import { ArrowLeft, ArrowRight, Compass, Layers } from "lucide-react";
import { useState } from "react";
import {
  SEO_MIGRATION_PAGES,
  SEO_TOPIC_PAGES,
  SOURCE_VERSIONS,
  TARGET_HUB_VERSIONS,
} from "../data/seoPages";
import MigrationDeliverables from "./MigrationDeliverables";
import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";

interface Props {
  onHome: () => void;
  onLogin: () => void;
  onSignup: () => void;
  onOpenPath: (path: string) => void;
}

export default function MigrationDirectoryPage({ onHome, onLogin, onSignup, onOpenPath }: Props) {
  const [selectedSource, setSelectedSource] = useState<number | "all">("all");
  const [selectedTarget, setSelectedTarget] = useState<number | "all">("all");

  const filtered = SEO_MIGRATION_PAGES.filter((p) => {
    if (selectedSource !== "all" && p.sourceMajor !== selectedSource) return false;
    if (selectedTarget !== "all" && p.targetMajor !== selectedTarget) return false;
    return true;
  });

  const hubs = SEO_TOPIC_PAGES.filter((t) => t.category === "hub");
  const guides = SEO_TOPIC_PAGES.filter((t) => t.category === "guide");

  return (
    <div className="app-shell">
      <PublicHeader
        onHome={onHome}
        onModuleMigration={() => onOpenPath("/module-migration")}
        onMigrations={() => onOpenPath("/migrations")}
        onLogin={onLogin}
        onSignup={onSignup}
        active="migrations"
      />

      <main className="main-content">
        <section className="landing-section" style={{ paddingTop: 42 }}>
          <div className="landing-inner">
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
              <span aria-current="page">All Migration Paths</span>
            </nav>

            <div style={{ marginBottom: 16 }}>
              <button className="btn btn-sm" onClick={onHome}>
                <ArrowLeft size={14} /> Back to Home
              </button>
            </div>

            <span className="label-mono" style={{ display: "block", marginBottom: 8 }}>
              Odoo 9 → 20 Complete Matrix · All 66 Upgrade Paths
            </span>
            <h1 className="landing-title seo-h1-left">
              Odoo Community Migration Directory (v9 to v20)
            </h1>
            <p className="landing-lead seo-lead-left">
              Browse every online Odoo Community Edition upgrade path from <strong>Odoo 9.0 to Odoo 20.0</strong> —
              including Python 2.7 → 3.12+ legacy upgrades. Pick your source and target versions to review sequential
              hop chains, breaking schema changes, PostgreSQL requirements, and FAQs.
            </p>

            {/* Target Hubs */}
            <div style={{ marginTop: 32, marginBottom: 36 }}>
              <h2 className="seo-h2">Popular Target Version Hubs</h2>
              <div className="landing-grid-3">
                {hubs.map((hub) => (
                  <a
                    key={hub.slug}
                    href={hub.path}
                    className="card landing-card seo-link-card"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPath(hub.path);
                    }}
                  >
                    <span className="landing-icon-box" style={{ marginBottom: 12 }}>
                      <Layers size={19} />
                    </span>
                    <h3 className="seo-h3">{hub.headline}</h3>
                    <p>{hub.summary}</p>
                    <span className="seo-card-cta">
                      Explore target hub <ArrowRight size={14} />
                    </span>
                  </a>
                ))}
              </div>
            </div>

            {/* Filterable Matrix */}
            <div className="card" style={{ marginBottom: 36 }}>
              <div className="seo-filter-bar">
                <div>
                  <h2 className="seo-h2" style={{ marginBottom: 4 }}>
                    All {SEO_MIGRATION_PAGES.length} Version-to-Version Upgrade Guides
                  </h2>
                  <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
                    Filter by your current Odoo version or desired destination (18, 19, 20, or any intermediate release).
                  </p>
                </div>
                <div className="seo-filter-controls">
                  <select
                    aria-label="Filter by source Odoo version"
                    className="input"
                    value={selectedSource}
                    onChange={(e) =>
                      setSelectedSource(e.target.value === "all" ? "all" : Number(e.target.value))
                    }
                  >
                    <option value="all">From: Any version (v9–v19)</option>
                    {SOURCE_VERSIONS.map((v) => (
                      <option key={v} value={v}>
                        From: Odoo {v}.0
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by target Odoo version"
                    className="input"
                    value={selectedTarget}
                    onChange={(e) =>
                      setSelectedTarget(e.target.value === "all" ? "all" : Number(e.target.value))
                    }
                  >
                    <option value="all">To: Any version (v10–v20)</option>
                    {[...TARGET_HUB_VERSIONS, 17, 16, 15, 14, 13, 12, 11, 10].map((v) => (
                      <option key={v} value={v}>
                        To: Odoo {v}.0
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="seo-matrix-grid">
                {filtered.map((p) => (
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

            <MigrationDeliverables compact />

            {/* Topic Guides */}
            <div>
              <h2 className="seo-h2">Technical Migration Guides &amp; Troubleshooting</h2>
              <div className="landing-grid-3">
                {guides.map((g) => (
                  <a
                    key={g.slug}
                    href={g.path}
                    className="card landing-card seo-link-card"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPath(g.path);
                    }}
                  >
                    <span className="landing-icon-box" style={{ marginBottom: 12 }}>
                      <Compass size={19} />
                    </span>
                    <h3 className="seo-h3">{g.headline}</h3>
                    <p>{g.summary}</p>
                    <span className="seo-card-cta">
                      Read guide <ArrowRight size={14} />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter onOpenPath={onOpenPath} />
    </div>
  );
}
