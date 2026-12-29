import { ArrowLeft } from "lucide-react";
import { FormEvent, useState } from "react";
import { api, setToken } from "../api/client";
import type { User } from "../types";

interface Props {
  initialMode?: "login" | "register";
  onBack?: () => void;
  onAuthenticated: (user: User) => void;
}

export default function AuthPage({ initialMode = "login", onBack, onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === "register"
          ? await api.register(email, name || "User", password)
          : await api.login(email, password);
      setToken(res.access_token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 24 }}>
        <div className="card" style={{ width: "100%", maxWidth: 430, padding: 32 }}>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="btn btn-sm"
              style={{ marginBottom: 18, padding: "6px 10px" }}
            >
              <ArrowLeft size={14} /> Back to home
            </button>
          )}
          <img src="/logo-horizontal.svg" alt="Hedonist Solutions" style={{ height: 32, marginBottom: 20, display: "block" }} />
          <span className="label-mono">Odoo Community Upgrade Portal</span>
          <h1 style={{ fontFamily: "var(--display)", fontSize: 23, fontWeight: 700, margin: "0 0 6px" }}>
            {mode === "register" ? "Create your account" : "Sign in to your account"}
          </h1>
          <p className="page-subtitle" style={{ marginBottom: 22, fontSize: 14 }}>
            Automated Odoo Community database migrations from v10 to v20.
          </p>

          {error && (
            <div className="banner-warning" style={{ background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {mode === "register" && (
              <div className="form-group">
                <label className="form-label">Full name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Work email</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required />
            </div>
            <div className="form-group">
              <label className="form-label">Password</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 6 characters" minLength={6} required />
            </div>
            <button className="btn btn-primary" style={{ width: "100%", marginTop: 8, padding: "12px 18px" }} disabled={loading}>
              {loading ? "Please wait..." : mode === "register" ? "Create account" : "Sign in"}
            </button>
          </form>

          <div style={{ marginTop: 18, textAlign: "center", fontSize: 13.5, color: "var(--text-muted)" }}>
            {mode === "register" ? "Already have an account?" : "New to Hedonist Solutions?"}{" "}
            <button
              onClick={() => {
                setMode(mode === "register" ? "login" : "register");
                setError(null);
              }}
              style={{ background: "none", border: "none", color: "var(--primary)", fontWeight: 600, cursor: "pointer" }}
            >
              {mode === "register" ? "Sign in" : "Create account"}
            </button>
          </div>
        </div>
      </div>

      <footer className="footer">
        <div className="footer-inner">
          <span>© {new Date().getFullYear()} Hedonist Solutions Pvt. Ltd.</span>
          <span>
            Need assistance? <a href="mailto:hello@hedonistsolutions.in">hello@hedonistsolutions.in</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
