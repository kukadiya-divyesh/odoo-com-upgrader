import { ExternalLink } from "lucide-react";

interface Props {
  onOpenPath?: (path: string) => void;
}

const TARGET_LINKS = [
  { label: "All Migration Paths (v9–v20)", path: "/migrations" },
  { label: "Migrate to Odoo 20", path: "/migrate/to-odoo-20" },
  { label: "Migrate to Odoo 19", path: "/migrate/to-odoo-19" },
  { label: "Migrate to Odoo 18", path: "/migrate/to-odoo-18" },
  { label: "Community to Latest (v20)", path: "/migrate/community-to-latest" },
];

const POPULAR_LINKS = [
  { label: "Odoo 9 → 20 Migration", path: "/migrate/odoo-9-to-20" },
  { label: "Odoo 10 → 20 Migration", path: "/migrate/odoo-10-to-20" },
  { label: "Odoo 11 → 20 Migration", path: "/migrate/odoo-11-to-20" },
  { label: "Odoo 10 → 19 Migration", path: "/migrate/odoo-10-to-19" },
  { label: "Odoo 11 → 19 Migration", path: "/migrate/odoo-11-to-19" },
  { label: "Odoo 15 → 20 Migration", path: "/migrate/odoo-15-to-20" },
  { label: "Odoo 19 → 20 Migration", path: "/migrate/odoo-19-to-20" },
];

const GUIDE_LINKS = [
  { label: "Custom Module Migration", path: "/module-migration" },
  { label: "OpenUpgrade Alternative", path: "/migrate/openupgrade-alternative" },
  { label: "Migration Checklist", path: "/migrate/odoo-community-migration-checklist" },
  { label: "Database & Filestore Guide", path: "/migrate/odoo-database-and-filestore-migration" },
  { label: "Community vs Enterprise", path: "/migrate/odoo-community-vs-enterprise-upgrade" },
  { label: "Common Upgrade Errors", path: "/migrate/fix-odoo-upgrade-errors" },
];

export default function PublicFooter({ onOpenPath }: Props) {
  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (onOpenPath) {
      e.preventDefault();
      onOpenPath(path);
    }
  };

  return (
    <footer className="seo-footer">
      <div className="seo-footer-inner">
        <div className="seo-footer-grid">
          <div>
            <div className="seo-footer-heading">Hedonist Odoo Upgrader</div>
            <p className="seo-footer-copy">
              Automated online Odoo Community Edition database migration platform for all 66 paths from Odoo 9.0 to
              20.0 — an OpenUpgrade &amp; upgrade.odoo.com alternative with live logs and restore-ready ZIPs.
            </p>
            <p className="seo-footer-copy" style={{ marginTop: 10 }}>
              Surat, Gujarat, India ·{" "}
              <a href="mailto:hello@hedonistsolutions.in">hello@hedonistsolutions.in</a>
            </p>
          </div>

          <nav aria-label="Target Version Hubs">
            <div className="seo-footer-heading">Target Versions</div>
            <ul className="seo-footer-list">
              {TARGET_LINKS.map((item) => (
                <li key={item.path}>
                  <a href={item.path} onClick={(e) => handleNav(e, item.path)}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Popular Upgrade Paths">
            <div className="seo-footer-heading">Popular Upgrades</div>
            <ul className="seo-footer-list">
              {POPULAR_LINKS.map((item) => (
                <li key={item.path}>
                  <a href={item.path} onClick={(e) => handleNav(e, item.path)}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Migration Guides and Resources">
            <div className="seo-footer-heading">Migration Guides</div>
            <ul className="seo-footer-list">
              {GUIDE_LINKS.map((item) => (
                <li key={item.path}>
                  <a href={item.path} onClick={(e) => handleNav(e, item.path)}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="seo-footer-bottom">
          <span>© {new Date().getFullYear()} Hedonist Solutions Pvt. Ltd. · All rights reserved.</span>
          <span className="seo-footer-ext">
            <a href="https://hedonistsolutions.in" target="_blank" rel="noopener noreferrer">
              hedonistsolutions.in <ExternalLink size={11} />
            </a>
            <a
              href="https://oca.github.io/OpenUpgrade/"
              target="_blank"
              rel="noopener noreferrer"
            >
              OCA OpenUpgrade <ExternalLink size={11} />
            </a>
            <a href="https://www.odoo.com/documentation" target="_blank" rel="noopener noreferrer">
              Odoo Docs <ExternalLink size={11} />
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
