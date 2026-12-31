import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Loader2,
  StopCircle,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, formatBytes, formatDuration } from "../api/client";
import type { MigrationLogItem, MigrationRecord } from "../types";

const STAGES = [
  "Initializing migration",
  "Preparing environment",
  "Restoring backup",
  "Analyzing installed modules",
  "Upgrading Odoo database",
  "Running integrity checks",
  "Applying mode configuration",
  "Packaging upgraded backup",
  "Finalizing",
];

interface Props {
  migrationId: string;
  onBack: () => void;
  onCompleted: () => void;
}

export default function MigrationDetail({ migrationId, onBack, onCompleted }: Props) {
  const [migration, setMigration] = useState<MigrationRecord | null>(null);
  const [logs, setLogs] = useState<MigrationLogItem[]>([]);
  const [logsOpen, setLogsOpen] = useState(true);
  const [logFilter, setLogFilter] = useState<"all" | "warning" | "error">("all");
  const wsRef = useRef<WebSocket | null>(null);
  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRef = useRef(true);

  const loadSnapshot = async () => {
    const [m, l] = await Promise.all([api.getMigration(migrationId), api.getMigrationLogs(migrationId)]);
    setMigration(m);
    setLogs(l.logs);
    return m;
  };

  useEffect(() => {
    let active = true;
    let pollTimer: number | undefined;

    const init = async () => {
      const initial = await loadSnapshot();
      if (!active) return;

      const isTerminal = ["completed", "failed", "cancelled"].includes(initial.status);
      if (isTerminal) return;

      try {
        const { token } = await api.wsToken();
        const proto = window.location.protocol === "https:" ? "wss" : "ws";
        const ws = new WebSocket(
          `${proto}://${window.location.host}/ws/migrations/${migrationId}?token=${encodeURIComponent(token)}`
        );
        wsRef.current = ws;
        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data) as MigrationLogItem;
            setLogs((prev) => (prev.some((p) => p.id === msg.id) ? prev : [...prev, msg]));
            setMigration((prev) =>
              prev
                ? {
                    ...prev,
                    status: msg.status || prev.status,
                    current_stage: msg.stage_index ?? prev.current_stage,
                    status_message: msg.status_message || prev.status_message,
                  }
                : prev
            );
            if (msg.status === "completed" || msg.status === "failed" || msg.status === "cancelled") {
              void loadSnapshot();
              onCompleted();
            }
          } catch {
            /* ignore */
          }
        };
      } catch {
        /* fallback to polling */
      }

      pollTimer = window.setInterval(async () => {
        const latest = await api.getMigration(migrationId);
        if (!active) return;
        setMigration(latest);
        if (["completed", "failed", "cancelled"].includes(latest.status)) {
          window.clearInterval(pollTimer);
          await loadSnapshot();
          onCompleted();
        }
      }, 2000);
    };

    void init();
    return () => {
      active = false;
      if (pollTimer) window.clearInterval(pollTimer);
      wsRef.current?.close();
    };
  }, [migrationId]);

  useEffect(() => {
    if (logsOpen && autoScrollRef.current && logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logs, logsOpen]);

  if (!migration) {
    return (
      <div className="container">
        <button className="btn btn-sm" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Dashboard
        </button>
        <div className="card" style={{ marginTop: 16 }}>
          <Loader2 size={18} className="spin" /> Loading migration...
        </div>
      </div>
    );
  }

  const isRunning = !["completed", "failed", "cancelled"].includes(migration.status);
  const filteredLogs = logs.filter((l) => {
    if (logFilter === "error") return l.level === "error";
    if (logFilter === "warning") return l.level === "warning" || l.level === "error";
    return true;
  });

  return (
    <div className="container">
      <button className="btn btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
        <ArrowLeft size={15} /> Back to Dashboard
      </button>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <span className="label-mono">
              {migration.migration_type === "production" ? "Production Migration" : "Test Migration"}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ fontFamily: "var(--display)", margin: 0, fontSize: 21 }}>{migration.filename}</h1>
              {migration.status === "completed" && (
                <span className="badge badge-success">
                  <CheckCircle2 size={12} /> Completed
                </span>
              )}
              {migration.status === "failed" && (
                <span className="badge badge-danger">
                  <XCircle size={12} /> Failed
                </span>
              )}
              {isRunning && (
                <span className="badge badge-primary">
                  <Loader2 size={12} className="spin" /> In progress
                </span>
              )}
            </div>
            <div style={{ fontSize: 14, color: "var(--text-muted)", marginTop: 6 }}>{migration.status_message}</div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {isRunning && (
              <button className="btn btn-danger btn-sm" onClick={() => void api.cancelMigration(migration.id)}>
                <StopCircle size={15} /> Cancel
              </button>
            )}
            {migration.result_available && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  const baseName = migration.filename.replace(/\.(zip|sql|dump)$/i, "");
                  void api.downloadWithAuth(
                    `/api/migrations/${migration.id}/download`,
                    `migrated_${migration.target_version}_${baseName}.zip`
                  );
                }}
              >
                <Download size={15} /> Download Odoo Backup (.zip)
              </button>
            )}
            {(migration.kit_available || Boolean(migration.summary?.kit_available)) && (
              <button
                className="btn btn-sm"
                onClick={() => {
                  const baseName = migration.filename.replace(/\.(zip|sql|dump)$/i, "");
                  void api.downloadWithAuth(
                    `/api/migrations/${migration.id}/kit`,
                    `migration_kit_${migration.source_version}_to_${migration.target_version}_${baseName}.zip`
                  );
                }}
              >
                <Download size={14} /> Migration Kit (.zip)
              </button>
            )}
          </div>
        </div>

        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-label">Version Upgrade</div>
            <div className="stat-value">
              {migration.source_version} → {migration.target_version}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Duration</div>
            <div className="stat-value">{formatDuration(migration.duration_seconds)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Archive Size</div>
            <div className="stat-value">{formatBytes(migration.result_size ?? migration.file_size)}</div>
          </div>
        </div>

        {migration.status === "queued" && migration.runner_mode === "remote_worker" && (
          <div
            className="banner-warning"
            style={{
              marginTop: 14,
              background: "var(--primary-soft)",
              borderColor: "var(--primary-border)",
              color: "var(--primary-active)",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            Waiting for a connected migration worker server to claim this job. Start <code>worker_agent.py</code> from the{" "}
            <strong>Workers</strong> tab to begin executing live Odoo {migration.source_version} → {migration.target_version} hops and streaming logs here.
          </div>
        )}

        {migration.status === "queued" && migration.runner_mode === "docker" && (
          <div
            className="banner-warning"
            style={{
              marginTop: 14,
              background: "var(--primary-soft)",
              borderColor: "var(--primary-border)",
              color: "var(--primary-active)",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            Queued for the live Docker OpenUpgrade worker. Real module upgrade logs will stream below as soon as the worker claims this job (1 database runs at a time for peak PostgreSQL performance).
          </div>
        )}

        {migration.status === "completed" && (
          <div
            className="banner-warning"
            style={{
              marginTop: 14,
              background: migration.summary?.schema_upgraded
                ? "var(--success-soft)"
                : migration.summary?.odoo_restore_ready
                  ? "var(--primary-soft)"
                  : "var(--warning-soft)",
              borderColor: migration.summary?.schema_upgraded
                ? "var(--success-border)"
                : migration.summary?.odoo_restore_ready
                  ? "var(--primary-border)"
                  : "var(--warning-border)",
              color: migration.summary?.schema_upgraded
                ? "var(--success)"
                : migration.summary?.odoo_restore_ready
                  ? "var(--primary-active)"
                  : "var(--warning)",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            <div>
              <strong>
                {migration.summary?.schema_upgraded ? "Live schema upgraded & stored:" : "Archive check:"}
              </strong>{" "}
              {migration.summary?.dump_sql_included
                ? `root dump.sql (${formatBytes(Number(migration.summary.dump_sql_size || 0))}), manifest.json, and ${Number(migration.summary.filestore_files_carried || 0)} filestore file(s) included — ready for Odoo Restore Database.`
                : "No plain dump.sql was found in the uploaded file (if you uploaded a binary .dump, convert it with pg_restore on your server)."}
            </div>
            {Boolean(migration.summary?.schema_upgraded) && (
              <div style={{ marginTop: 6, color: "var(--text)", display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12.5 }}>
                <span>PG Profile: <strong>{String(migration.summary.pg_tuning_label || migration.summary.pg_tuning_profile || "standard")}</strong></span>
                <span>Trial Balance: <strong>DR {String(migration.summary.trial_balance_debit ?? "0.00")} / CR {String(migration.summary.trial_balance_credit ?? "0.00")} (diff {String(migration.summary.trial_balance_diff ?? "0.00")})</strong></span>
                <span>Open Invoices: <strong>{String(migration.summary.open_invoices ?? "—")}</strong></span>
                <span>Stock Qty: <strong>{String(migration.summary.stock_quant_sum ?? "—")}</strong></span>
                {migration.expires_at && (
                  <span>Stored until: <strong>{new Date(migration.expires_at).toLocaleDateString()}</strong></span>
                )}
              </div>
            )}
            {!migration.summary?.schema_upgraded && (
              <div style={{ marginTop: 4, color: "var(--text-muted)" }}>
                Note: Schema hops were not executed in Kit mode. Choose <strong>Real Server Upgrade (OpenUpgrade)</strong> for a live migrated database.
              </div>
            )}
          </div>
        )}

        <div className="stage-list">
          {STAGES.map((label, idx) => {
            const stageNum = idx + 1;
            const isDone = migration.status === "completed" || migration.current_stage > stageNum;
            const isActive = isRunning && migration.current_stage === stageNum;
            return (
              <div key={label} className={`stage-item ${isDone ? "done" : isActive ? "active" : ""}`}>
                {isDone ? (
                  <CheckCircle2 size={17} color="var(--success)" />
                ) : isActive ? (
                  <Loader2 size={17} color="var(--primary)" className="spin" />
                ) : (
                  <Circle size={17} color="#cbd5e1" />
                )}
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{label}</div>
                  {isActive && migration.status_message && <div className="stage-sub">{migration.status_message}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            className="btn btn-sm"
            onClick={() => setLogsOpen(!logsOpen)}
            style={{ border: "none", padding: 0, background: "none", fontSize: 15, fontWeight: 600 }}
          >
            Technical Logs ({logs.length}) {logsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {logsOpen && (
              <>
                <button className={`btn btn-sm ${logFilter === "all" ? "btn-primary" : ""}`} onClick={() => setLogFilter("all")}>
                  All
                </button>
                <button
                  className={`btn btn-sm ${logFilter === "warning" ? "btn-primary" : ""}`}
                  onClick={() => setLogFilter("warning")}
                >
                  Warnings
                </button>
                <button
                  className={`btn btn-sm ${logFilter === "error" ? "btn-primary" : ""}`}
                  onClick={() => setLogFilter("error")}
                >
                  Errors
                </button>
              </>
            )}
            <button
              className="btn btn-sm"
              onClick={() =>
                void api.downloadWithAuth(`/api/migrations/${migration.id}/logs/download`, `migration_${migration.id}_logs.txt`)
              }
            >
              <Download size={14} /> Download Logs
            </button>
          </div>
        </div>

        {logsOpen && (
          <div
            ref={logBoxRef}
            className="log-box"
            style={{ marginTop: 14 }}
            onScroll={(e) => {
              const el = e.currentTarget;
              autoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
          >
            {filteredLogs.length === 0 ? (
              <div style={{ color: "#94a3b8" }}>No log entries matching the selected filter.</div>
            ) : (
              filteredLogs.map((entry, idx) => (
                <div key={`${entry.id}-${idx}`} className="log-line">
                  <span className="log-ts">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                  <span className={`log-${entry.level}`}>{entry.message}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
