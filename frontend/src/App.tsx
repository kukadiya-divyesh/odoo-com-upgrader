import { useEffect, useState } from "react";
import { api, getToken, setToken } from "./api/client";
import AuthPage from "./components/AuthPage";
import Dashboard from "./components/Dashboard";
import LandingPage from "./components/LandingPage";
import MigrationDetail from "./components/MigrationDetail";
import MigrationGuidePage from "./components/MigrationGuidePage";
import ModuleMigrationPage from "./components/ModuleMigrationPage";
import Navbar from "./components/Navbar";
import { findSeoPageByPath } from "./data/seoPages";
import type { User } from "./types";

const DEFAULT_TITLE = "Odoo Community Database Migration (v10 to v20) | Hedonist Solutions";
const DEFAULT_DESC =
  "Migrate Odoo Community Edition databases online from Odoo 10, 11, 12, 13, 14, 15, 16, 17, 18, and 19 to Odoo 20. Fast Test & Production upgrades with automatic module inspection, live progress logs, and filestore carry-over — by Hedonist Solutions.";

function updateMeta(title: string, description: string, canonicalPath: string) {
  document.title = title;
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute("content", description);
  const canonEl = document.querySelector('link[rel="canonical"]');
  if (canonEl) canonEl.setAttribute("href", `https://odoo.hedonistsolutions.in${canonicalPath}`);
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [pathname, setPathname] = useState(window.location.pathname);
  const [publicView, setPublicView] = useState<"landing" | "login" | "register">("landing");
  const [tab, setTab] = useState<"dashboard" | "detail">("dashboard");
  const [activeMigrationId, setActiveMigrationId] = useState<string | null>(null);

  const navigatePath = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setPathname(nextPath);
    setPublicView("landing");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const clean = pathname.replace(/\/+$/, "") || "/";
    if (clean === "/module-migration" && !user) {
      updateMeta(
        "Migration of Odoo Modules (v10 to v20) | Hedonist Solutions",
        "Port custom and third-party Odoo modules cleanly from Odoo 10 to 20. Python ORM refactoring, XML view updates, access rules, and staging validation. Contact hello@hedonistsolutions.in.",
        "/module-migration"
      );
      return;
    }
    const guide = findSeoPageByPath(clean);
    if (guide && !user) {
      updateMeta(guide.title, guide.metaDescription, guide.path);
    } else {
      updateMeta(DEFAULT_TITLE, DEFAULT_DESC, "/");
    }
  }, [pathname, user]);

  const refreshUser = async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    }
  };

  useEffect(() => {
    if (!getToken()) {
      setBooting(false);
      return;
    }
    void refreshUser().finally(() => setBooting(false));
  }, []);

  if (booting) return null;

  if (!user) {
    if (publicView === "login" || publicView === "register") {
      return (
        <AuthPage
          initialMode={publicView}
          onBack={() => setPublicView("landing")}
          onAuthenticated={(u) => {
            setUser(u);
            setTab("dashboard");
            navigatePath("/");
          }}
        />
      );
    }

    const clean = pathname.replace(/\/+$/, "") || "/";
    if (clean === "/module-migration") {
      return (
        <ModuleMigrationPage
          onHome={() => navigatePath("/")}
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
        />
      );
    }

    const seoPage = findSeoPageByPath(clean);
    if (seoPage) {
      return (
        <MigrationGuidePage
          page={seoPage}
          onHome={() => navigatePath("/")}
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
          onOpenPath={navigatePath}
        />
      );
    }

    return (
      <LandingPage
        onLogin={() => setPublicView("login")}
        onSignup={() => setPublicView("register")}
        onOpenPath={navigatePath}
      />
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        user={user}
        activeTab={tab}
        onNavigate={() => {
          setTab("dashboard");
          setActiveMigrationId(null);
        }}
        onLogout={() => {
          setToken(null);
          setUser(null);
          setPublicView("landing");
          navigatePath("/");
        }}
      />

      <main className="main-content">
        {tab === "dashboard" && (
          <Dashboard
            onOpenMigration={(id) => {
              setActiveMigrationId(id);
              setTab("detail");
            }}
            onRefreshUser={() => void refreshUser()}
          />
        )}

        {tab === "detail" && activeMigrationId && (
          <MigrationDetail
            migrationId={activeMigrationId}
            onBack={() => setTab("dashboard")}
            onCompleted={() => void refreshUser()}
          />
        )}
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
