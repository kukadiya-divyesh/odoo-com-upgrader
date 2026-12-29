import { ArrowRight, ChevronDown, ExternalLink, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface Props {
  onHome: () => void;
  onModuleMigration: () => void;
  onMigrations?: () => void;
  onLogin: () => void;
  onSignup: () => void;
  active?: "home" | "modules" | "migrations" | "guide";
}

const OTHER_SERVICES = [
  { label: "ERP", href: "https://hedonistsolutions.in" },
  { label: "Odoo ERP Customization", href: "https://hedonistsolutions.in" },
  { label: "Smart Locker Systems", href: "https://hedonistsolutions.in" },
  { label: "RFID & Smart Inventory", href: "https://hedonistsolutions.in" },
  { label: "IoT Integrations", href: "https://hedonistsolutions.in" },
];

export default function PublicHeader({ onHome, onModuleMigration, onMigrations, onLogin, onSignup, active }: Props) {
  const [servicesOpen, setServicesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <header className="navbar public-navbar">
      <button className="brand" onClick={onHome}>
        <img src="/logo-horizontal.svg" alt="Hedonist Solutions" className="brand-logo" />
        <span className="brand-divider" />
        <span className="brand-product">Odoo Upgrader</span>
      </button>

      {/* Desktop navigation */}
      <nav className="nav-links public-desktop-nav">
        {onMigrations && (
          <button
            className={`nav-btn ${active === "migrations" ? "active" : ""}`}
            onClick={onMigrations}
          >
            All Migrations
          </button>
        )}
        <button
          className={`nav-btn ${active === "modules" ? "active" : ""}`}
          onClick={onModuleMigration}
        >
          Migration of Modules
        </button>

        <div className="nav-dropdown" ref={dropdownRef}>
          <button
            className="nav-btn"
            type="button"
            onClick={() => setServicesOpen((v) => !v)}
            aria-expanded={servicesOpen}
          >
            Other Services <ChevronDown size={14} />
          </button>
          {servicesOpen && (
            <div className="nav-dropdown-menu">
              {OTHER_SERVICES.map((svc) => (
                <a
                  key={svc.label}
                  href={svc.href}
                  target="_blank"
                  rel="noreferrer"
                  className="nav-dropdown-item"
                  onClick={() => setServicesOpen(false)}
                >
                  <span>{svc.label}</span>
                  <ExternalLink size={12} color="var(--text-muted)" />
                </a>
              ))}
            </div>
          )}
        </div>

        <a href="https://hedonistsolutions.in" target="_blank" rel="noreferrer" className="nav-btn" style={{ textDecoration: "none" }}>
          About Us
        </a>
        <a href="https://hedonistsolutions.in" target="_blank" rel="noreferrer" className="nav-btn" style={{ textDecoration: "none" }}>
          Contact Us
        </a>

        <button className="btn btn-sm" onClick={onLogin} style={{ marginLeft: 4 }}>
          Sign in
        </button>
        <button className="btn btn-primary btn-sm" onClick={onSignup}>
          Start Upgrade <ArrowRight size={14} />
        </button>
      </nav>

      {/* Mobile menu toggle */}
      <button
        className="nav-btn public-mobile-toggle"
        onClick={() => setMobileOpen((v) => !v)}
        aria-label="Toggle menu"
      >
        {mobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="public-mobile-drawer">
          {onMigrations && (
            <button
              className="mobile-drawer-link"
              onClick={() => {
                setMobileOpen(false);
                onMigrations();
              }}
            >
              All Migrations (v9–v20)
            </button>
          )}
          <button
            className="mobile-drawer-link"
            onClick={() => {
              setMobileOpen(false);
              onModuleMigration();
            }}
          >
            Migration of Modules
          </button>
          <div className="mobile-drawer-group">
            <div className="mobile-drawer-heading">Other Services</div>
            {OTHER_SERVICES.map((svc) => (
              <a
                key={svc.label}
                href={svc.href}
                target="_blank"
                rel="noreferrer"
                className="mobile-drawer-sublink"
              >
                {svc.label}
                <ExternalLink size={12} />
              </a>
            ))}
          </div>
          <a href="https://hedonistsolutions.in" target="_blank" rel="noreferrer" className="mobile-drawer-link">
            About Us
          </a>
          <a href="https://hedonistsolutions.in" target="_blank" rel="noreferrer" className="mobile-drawer-link">
            Contact Us
          </a>
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            <button
              className="btn"
              onClick={() => {
                setMobileOpen(false);
                onLogin();
              }}
            >
              Sign in
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setMobileOpen(false);
                onSignup();
              }}
            >
              Start Upgrade <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
