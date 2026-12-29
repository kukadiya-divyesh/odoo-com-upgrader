import { useEffect, useState } from "react";
import { api, getToken, setToken } from "./api/client";
import AuthPage from "./components/AuthPage";
import Dashboard from "./components/Dashboard";
import LandingPage from "./components/LandingPage";
import MigrationDetail from "./components/MigrationDetail";
import Navbar from "./components/Navbar";
import type { User } from "./types";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [publicView, setPublicView] = useState<"landing" | "login" | "register">("landing");
  const [tab, setTab] = useState<"dashboard" | "detail">("dashboard");
  const [activeMigrationId, setActiveMigrationId] = useState<string | null>(null);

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
    if (publicView === "landing") {
      return (
        <LandingPage
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
        />
      );
    }
    return (
      <AuthPage
        initialMode={publicView}
        onBack={() => setPublicView("landing")}
        onAuthenticated={(u) => {
          setUser(u);
          setTab("dashboard");
        }}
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
