import { Check, Copy, Download, KeyRound, RefreshCw, Server, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { WorkerRecord, WorkerTokenRecord } from "../types";

export default function WorkersPanel() {
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [tokens, setTokens] = useState<WorkerTokenRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tokenName, setTokenName] = useState("Production Odoo VPS");
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const serverUrl = window.location.origin;

  const load = async () => {
    try {
      const res = await api.listWorkers();
      setWorkers(res.workers);
      setTokens(res.tokens);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCreateToken = async () => {
    setError(null);
    try {
      const res = await api.createWorkerToken(tokenName.trim() || "Migration Worker");
      setNewToken(res.token);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create token");
    }
  };

  const handleCopy = (label: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(label);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const runCmd = `python3 worker_agent.py --server "${serverUrl}" --token "${newToken || "<YOUR_WORKER_TOKEN>"}"`;

  return (
    <div className="container">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <span className="label-mono">Live Migration Infrastructure</span>
          <h1 className="page-title">Migration Worker Servers</h1>
          <p className="page-subtitle">
            Connect your PostgreSQL + Odoo/OpenUpgrade server to run real sequential migrations (v10 → v20) with live logs and Odoo-restorable backups.
          </p>
        </div>
        <button className="btn btn-sm" onClick={() => void load()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div
          className="banner-warning"
          style={{ background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)" }}
        >
          {error}
        </div>
      )}

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Connected Workers ({workers.length})</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn btn-sm"
              onClick={() => void api.downloadWithAuth("/api/workers/agent.py", "worker_agent.py")}
            >
              <Download size={14} /> Download worker_agent.py
            </button>
            <button
              className="btn btn-sm"
              onClick={() => void api.downloadWithAuth("/api/workers/docker-compose.worker.yml", "docker-compose.worker.yml")}
            >
              <Download size={14} /> Download docker-compose.worker.yml
            </button>
          </div>
        </div>

        {loading ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Loading workers...</p>
        ) : workers.length === 0 ? (
          <div style={{ color: "var(--text-muted)", fontSize: 14, lineHeight: 1.6 }}>
            <Server size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />
            No worker server connected yet. Generate a token below and start <code>worker_agent.py</code> on your server with PostgreSQL and Odoo/OpenUpgrade installed.
          </div>
        ) : (
          workers.map((w) => (
            <div key={w.id} className="migration-row" style={{ cursor: "default" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 14 }}>{w.name}</strong>
                  <span
                    className={`badge ${
                      w.status === "online" ? "badge-success" : w.status === "busy" ? "badge-primary" : "badge-muted"
                    }`}
                  >
                    {w.status}
                  </span>
                  {w.psql_available && w.pg_dump_available && <span className="badge badge-blue">PostgreSQL Ready</span>}
                  {w.docker_available && <span className="badge badge-muted">Docker</span>}
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 4 }}>
                  Host: {w.hostname} · Odoo bins:{" "}
                  {w.odoo_versions_configured.length > 0 ? w.odoo_versions_configured.join(", ") : "pre-startup SQL only"} · Last seen:{" "}
                  {new Date(w.last_heartbeat).toLocaleTimeString()}
                </div>
              </div>
              <button
                className="btn btn-sm btn-danger"
                onClick={() => void api.deleteWorker(w.id).then(() => load())}
                title="Remove worker"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h2 style={{ margin: "0 0 8px", fontSize: 17 }}>Worker API Tokens</h2>
        <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "var(--text-muted)" }}>
          Workers connect outbound over HTTPS — no open firewall ports needed on your migration VPS.
        </p>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          <input
            className="input"
            style={{ maxWidth: 280 }}
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            placeholder="Worker label (e.g. EU Odoo VPS)"
          />
          <button className="btn btn-primary btn-sm" onClick={() => void handleCreateToken()}>
            <KeyRound size={14} /> Generate Token
          </button>
        </div>

        {newToken && (
          <div
            className="banner-warning"
            style={{
              background: "var(--success-soft)",
              borderColor: "var(--success-border)",
              color: "var(--text)",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--success)" }}>
              Save this token now — it will not be shown again:
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <code style={{ fontFamily: "var(--mono)", fontSize: 12.5, wordBreak: "break-all" }}>{newToken}</code>
              <button className="btn btn-sm" onClick={() => handleCopy("token", newToken)}>
                {copied === "token" ? <Check size={13} /> : <Copy size={13} />} {copied === "token" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Run on your migration server:</div>
          <div className="code-block" style={{ position: "relative", paddingRight: 80, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
            {runCmd}
            <button
              className="btn btn-sm"
              style={{ position: "absolute", top: 8, right: 8 }}
              onClick={() => handleCopy("cmd", runCmd)}
            >
              {copied === "cmd" ? <Check size={13} /> : <Copy size={13} />} {copied === "cmd" ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        {tokens.length > 0 && (
          <div style={{ marginTop: 16 }}>
            {tokens.map((t) => (
              <div key={t.id} className="migration-row" style={{ cursor: "default" }}>
                <div>
                  <strong style={{ fontSize: 13.5 }}>{t.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
                    {t.prefix}... · Created {new Date(t.created_at).toLocaleDateString()}
                  </div>
                </div>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => void api.revokeWorkerToken(t.id).then(() => load())}
                >
                  <Trash2 size={13} /> Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2 style={{ margin: "0 0 8px", fontSize: 17 }}>Quick Setup (3 Steps)</h2>
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: "var(--text-muted)", lineHeight: 1.75 }}>
          <li>
            Download <code>worker_agent.py</code> (and optionally <code>docker-compose.worker.yml</code>) onto your Linux server with PostgreSQL and your Odoo/OpenUpgrade versions.
          </li>
          <li>
            Set <code>PGHOST</code>, <code>PGUSER</code>, <code>PGPASSWORD</code>, and per-version <code>ODOO_BIN_11</code>..<code>ODOO_BIN_20</code> (or <code>ODOO_RUNNER_IMAGE_11</code>..<code>ODOO_RUNNER_IMAGE_20</code>).
          </li>
          <li>
            Start the agent with your token. Once it shows <strong>online</strong> above, choose <strong>Live Server Migration</strong> when uploading any backup to stream real logs and download a genuinely migrated Odoo ZIP.
          </li>
        </ol>
      </div>
    </div>
  );
}
