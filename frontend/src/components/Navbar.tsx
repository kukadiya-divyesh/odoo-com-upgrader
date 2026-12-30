import { Download, LayoutDashboard, LogOut, Server, User as UserIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { User } from "../types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface Props {
  user: User;
  activeTab: "dashboard" | "detail" | "workers";
  onNavigate: () => void;
  onOpenWorkers: () => void;
  onLogout: () => void;
}

export default function Navbar({ user, activeTab, onNavigate, onOpenWorkers, onLogout }: Props) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  return (
    <header className="navbar">
      <button className="brand" onClick={onNavigate}>
        <img src="/logo-horizontal.svg" alt="Hedonist Solutions" className="brand-logo" />
        <span className="brand-divider" />
        <span className="brand-product">Odoo Upgrader</span>
      </button>

      <nav className="nav-links">
        {installPrompt && (
          <button className="nav-btn active" onClick={() => void handleInstall()} title="Install app">
            <Download size={15} />
            <span className="nav-label">Install</span>
          </button>
        )}
        <button className={`nav-btn ${activeTab === "dashboard" || activeTab === "detail" ? "active" : ""}`} onClick={onNavigate}>
          <LayoutDashboard size={15} />
          <span className="nav-label">Dashboard</span>
        </button>
        <button className={`nav-btn ${activeTab === "workers" ? "active" : ""}`} onClick={onOpenWorkers}>
          <Server size={15} />
          <span className="nav-label">Workers</span>
        </button>
        <span className="nav-btn nav-user" style={{ cursor: "default", color: "var(--text)" }}>
          <UserIcon size={15} color="var(--text-muted)" />
          <span>{user.name}</span>
        </span>
        <button className="nav-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
          <LogOut size={15} />
          <span className="nav-label">Sign out</span>
        </button>
      </nav>
    </header>
  );
}
