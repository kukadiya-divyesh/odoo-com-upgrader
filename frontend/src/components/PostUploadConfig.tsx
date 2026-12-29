import { AlertTriangle, Play, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { api, formatBytes } from "../api/client";
import type { MigrationRecord, UploadRecord } from "../types";

interface Props {
  upload: UploadRecord;
  onCancel: () => void;
  onStarted: (migration: MigrationRecord) => void;
}

export default function PostUploadConfig({ upload, onCancel, onStarted }: Props) {
  const initialSrc = upload.detected_version || "19";
  const srcNum = Math.min(19, Math.max(10, parseInt(initialSrc, 10) || 19));
  const validTargets = Array.from({ length: 20 - srcNum }, (_, i) => `${srcNum + i + 1}.0`);

  const [sourceVersion, setSourceVersion] = useState(`${srcNum}.0`);
  const [targetVersion, setTargetVersion] = useState(validTargets.includes("20.0") ? "20.0" : validTargets[validTargets.length - 1]);
  const [migrationType, setMigrationType] = useState<"testing" | "production">("testing");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSourceChange = (val: string) => {
    setSourceVersion(val);
    const s = parseInt(val, 10);
    const nextTargets = Array.from({ length: 20 - s }, (_, i) => `${s + i + 1}.0`);
    if (!nextTargets.includes(targetVersion)) {
      setTargetVersion(nextTargets[nextTargets.length - 1] || "20.0");
    }
  };

  const currentSrcNum = parseInt(sourceVersion, 10);
  const dynamicTargets = Array.from({ length: 20 - currentSrcNum }, (_, i) => `${currentSrcNum + i + 1}.0`);
  const stepsCount = Math.max(1, parseInt(targetVersion, 10) - currentSrcNum);

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    try {
      const m = await api.createMigration({
        upload_id: upload.id,
        source_version: sourceVersion,
        target_version: targetVersion,
        migration_type: migrationType,
      });
      onStarted(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start migration");
    } finally {
      setStarting(false);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 16, wordBreak: "break-all" }}>{upload.filename}</strong>
          <div style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 3 }}>
            Detected Odoo v{upload.detected_version || "?"} · {formatBytes(upload.file_size)} ·{" "}
            {upload.installed_modules_count} modules
          </div>
        </div>
        <button className="btn btn-sm" onClick={onCancel}>
          <X size={15} /> Change file
        </button>
      </div>

      {upload.is_enterprise && (
        <div className="banner-warning">
          <AlertTriangle size={19} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Enterprise modules detected.</strong> This service upgrades Odoo Community Edition.{" "}
            {upload.enterprise_modules.length} Enterprise module(s) will have their data preserved while their UI is
            safely disabled. We recommend running a <strong>Test Migration</strong> first to verify the output.
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 12 }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Current Version</label>
          <select className="select" value={sourceVersion} onChange={(e) => handleSourceChange(e.target.value)}>
            {Array.from({ length: 10 }, (_, i) => `${10 + i}.0`).map((v) => (
              <option key={v} value={v}>
                Odoo {v}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Target Version</label>
          <select className="select" value={targetVersion} onChange={(e) => setTargetVersion(e.target.value)}>
            {dynamicTargets.map((v) => (
              <option key={v} value={v}>
                Odoo {v}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
        Upgrade path:{" "}
        <span className="badge badge-primary" style={{ marginLeft: 4 }}>
          Odoo {sourceVersion} → {targetVersion} ({stepsCount} {stepsCount === 1 ? "step" : "steps"})
        </span>
      </div>

      <div className="option-grid">
        <button
          type="button"
          className={`option-card ${migrationType === "testing" ? "selected" : ""}`}
          onClick={() => setMigrationType("testing")}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 15 }}>Test Migration</strong>
            <span className="badge badge-success">Neutralized</span>
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>
            Safe trial upgrade with scheduled jobs, emails, and payments paused so you can review your upgraded database.
          </div>
        </button>

        <button
          type="button"
          className={`option-card ${migrationType === "production" ? "selected" : ""}`}
          onClick={() => setMigrationType("production")}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 15 }}>Production Migration</strong>
            <span className="badge badge-blue">
              <ShieldCheck size={12} /> Full Data
            </span>
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>
            Full database upgrade with all active configurations, emails, and scheduled actions preserved intact.
          </div>
        </button>
      </div>

      {error && (
        <div className="banner-warning" style={{ background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          {error}
        </div>
      )}

      <button className="btn btn-primary" onClick={handleStart} disabled={starting} style={{ padding: "12px 22px" }}>
        <Play size={16} />
        {starting
          ? "Starting migration..."
          : `Start ${migrationType === "testing" ? "Test" : "Production"} Migration`}
      </button>
    </div>
  );
}
