import { AlertTriangle, CreditCard, Play, Server, ShieldCheck, X, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { api, formatBytes } from "../api/client";
import type { BillingPricing, HealthInfo, MigrationRecord, UploadRecord, User } from "../types";
import { openRazorpayCheckout } from "../utils/razorpay";

interface Props {
  user: User;
  pricing?: BillingPricing | null;
  upload: UploadRecord;
  onCancel: () => void;
  onStarted: (migration: MigrationRecord) => void;
  onOpenWorkers?: () => void;
  onRefreshUser: () => void;
}

export default function PostUploadConfig({
  user,
  pricing: initialPricing,
  upload,
  onCancel,
  onStarted,
  onOpenWorkers,
  onRefreshUser,
}: Props) {
  const initialSrc = upload.detected_version || "19";
  const srcNum = Math.min(19, Math.max(10, parseInt(initialSrc, 10) || 19));
  const validTargets = Array.from({ length: 20 - srcNum }, (_, i) => `${srcNum + i + 1}.0`);

  const [sourceVersion, setSourceVersion] = useState(`${srcNum}.0`);
  const [targetVersion, setTargetVersion] = useState(
    validTargets.includes("19.0") ? "19.0" : validTargets[validTargets.length - 1]
  );
  const [migrationType, setMigrationType] = useState<"testing" | "production">("testing");
  const [runnerMode, setRunnerMode] = useState<"docker" | "remote_worker" | "analysis_pipeline">("docker");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [onlineWorkers, setOnlineWorkers] = useState<number>(0);
  const [pricing, setPricing] = useState<BillingPricing | null>(initialPricing ?? null);
  const [starting, setStarting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    void api
      .health()
      .then((h) => {
        setHealth(h);
        if (h.docker_runner_ready) {
          setRunnerMode("docker");
        } else {
          setRunnerMode("analysis_pipeline");
        }
      })
      .catch(() => setRunnerMode("analysis_pipeline"));

    void api
      .listWorkers()
      .then((res) => {
        setOnlineWorkers(res.online_count);
      })
      .catch(() => undefined);

    if (!initialPricing) {
      void api
        .getPricing()
        .then((p) => setPricing(p))
        .catch(() => undefined);
    }
  }, [initialPricing]);

  const liveMaxTarget = health?.live_max_target_version ?? 19;
  const fastThresholdBytes = (health?.fast_pg_threshold_gb ?? 5) * 1024 * 1024 * 1024;
  const isFastPg = upload.file_size <= fastThresholdBytes;
  const dockerReady = Boolean(health?.docker_runner_ready);

  const handleSourceChange = (val: string) => {
    setSourceVersion(val);
    const s = parseInt(val, 10);
    const maxV = runnerMode === "docker" ? liveMaxTarget : 20;
    const nextTargets = Array.from({ length: Math.max(0, maxV - s) }, (_, i) => `${s + i + 1}.0`);
    if (!nextTargets.includes(targetVersion)) {
      setTargetVersion(nextTargets[nextTargets.length - 1] || `${maxV}.0`);
    }
  };

  const currentSrcNum = parseInt(sourceVersion, 10);
  const dynamicTargets = Array.from({ length: 20 - currentSrcNum }, (_, i) => `${currentSrcNum + i + 1}.0`);
  const stepsCount = Math.max(1, parseInt(targetVersion, 10) - currentSrcNum);
  const targetBlockedInDocker = runnerMode === "docker" && parseInt(targetVersion, 10) > liveMaxTarget;

  const requireCredit = migrationType === "production" && (pricing?.require_credits ?? true);
  const testLimitReached = migrationType === "testing" && user.free_tests_remaining < 1;
  const needsPayment = requireCredit && user.credits < 1;
  const displayPrice = pricing?.display_price || "$100 USD";

  const handlePayWithRazorpay = async () => {
    setPaying(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const orderPayload = await api.createRazorpayOrder();
      const payment = await openRazorpayCheckout({
        keyId: orderPayload.key_id,
        order: orderPayload.order,
        pricing: orderPayload.pricing,
        user,
      });
      await api.verifyRazorpayPayment(payment);
      onRefreshUser();
      setSuccessMsg(`Payment verified! 1 Production credit (${orderPayload.pricing.display_price}) added — click Start to begin.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed or cancelled.");
    } finally {
      setPaying(false);
    }
  };

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const m = await api.createMigration({
        upload_id: upload.id,
        source_version: sourceVersion,
        target_version: targetVersion,
        migration_type: migrationType,
        runner_mode: runnerMode,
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
            {dynamicTargets.map((v) => {
              const vNum = parseInt(v, 10);
              const blocked = runnerMode === "docker" && vNum > liveMaxTarget;
              return (
                <option key={v} value={v} disabled={blocked}>
                  Odoo {v}{blocked ? " (Blocked upstream — OpenUpgrade PRs open)" : ""}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span>Upgrade path:</span>
        <span className="badge badge-primary">
          Odoo {sourceVersion} → {targetVersion} ({stepsCount} {stepsCount === 1 ? "step" : "steps"})
        </span>
        <span className={`badge ${isFastPg ? "badge-success" : "badge-warning"}`}>
          <Zap size={12} /> {isFastPg ? `Fast PG Tuning (≤ ${health?.fast_pg_threshold_gb ?? 5} GB)` : `Normal PG Mode (> ${health?.fast_pg_threshold_gb ?? 5} GB)`}
        </span>
      </div>

      <div className="option-grid">
        <button
          type="button"
          className={`option-card ${migrationType === "testing" ? "selected" : ""}`}
          onClick={() => setMigrationType("testing")}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 15 }}>Test Migration</strong>
            <span className={`badge ${user.free_tests_remaining > 0 ? "badge-success" : "badge-warning"}`}>
              {user.free_tests_remaining > 0
                ? `Free · ${user.free_tests_remaining}/${user.free_tests_limit} left`
                : "Limit reached (0 left)"}
            </span>
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>
            Up to {user.free_tests_limit} free neutralized trial upgrades with scheduled jobs, emails, and payments paused so you can review your upgraded database.
          </div>
        </button>

        <button
          type="button"
          className={`option-card ${migrationType === "production" ? "selected" : ""}`}
          onClick={() => setMigrationType("production")}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 15 }}>Production Migration</strong>
            <span className={`badge ${user.credits > 0 ? "badge-success" : "badge-blue"}`}>
              <ShieldCheck size={12} /> {user.credits > 0 ? "1 Credit Ready" : displayPrice}
            </span>
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>
            Full live database upgrade with all active configurations, emails, and scheduled actions preserved intact.
            {pricing && (
              <span style={{ display: "block", marginTop: 4, fontSize: 12 }}>
                Pricing: <strong>{pricing.india_price_display || "₹8,000"}</strong> in India ·{" "}
                <strong>{pricing.international_price_display || "$100 USD"}</strong> international.
              </span>
            )}
          </div>
        </button>
      </div>

      <div style={{ marginTop: 14, marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: "var(--text)" }}>Execution Engine</div>
        <div className="option-grid" style={{ margin: 0 }}>
          <button
            type="button"
            className={`option-card ${runnerMode === "docker" ? "selected" : ""}`}
            onClick={() => {
              setRunnerMode("docker");
              if (parseInt(targetVersion, 10) > liveMaxTarget) {
                setTargetVersion(`${liveMaxTarget}.0`);
              }
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Server size={14} /> Real Server Upgrade (OpenUpgrade)
              </strong>
              <span className={`badge ${dockerReady ? "badge-success" : "badge-warning"}`}>
                {dockerReady ? "Ready (v10–v19)" : "Unavailable"}
              </span>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 6 }}>
              Runs real Docker OpenUpgrade hops on our PostgreSQL server, streams live logs, stores the final upgraded backup ZIP in storage, and enables direct download.
            </div>
          </button>

          <button
            type="button"
            className={`option-card ${runnerMode === "analysis_pipeline" ? "selected" : ""}`}
            onClick={() => setRunnerMode("analysis_pipeline")}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <strong style={{ fontSize: 14 }}>Archive &amp; Migration Kit</strong>
              <span className="badge badge-muted">Instant</span>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 6 }}>
              Audits modules, packages an Odoo-restorable ZIP (root dump.sql + filestore), and generates hop scripts without altering schema.
            </div>
          </button>
        </div>

        {onlineWorkers > 0 && (
          <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 8 }}>
            {onlineWorkers} external worker(s) online.{" "}
            {onOpenWorkers && (
              <button
                type="button"
                onClick={onOpenWorkers}
                style={{ background: "none", border: "none", color: "var(--primary)", fontWeight: 600, cursor: "pointer", padding: 0 }}
              >
                Manage workers →
              </button>
            )}
          </div>
        )}
      </div>

      {successMsg && (
        <div
          className="banner-warning"
          style={{ background: "var(--success-soft)", borderColor: "var(--success)", color: "var(--success)" }}
        >
          {successMsg}
        </div>
      )}

      {error && (
        <div className="banner-warning" style={{ background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          {error}
        </div>
      )}

      {needsPayment ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handlePayWithRazorpay()}
            disabled={paying || (pricing !== null && !pricing.razorpay_configured)}
            style={{ padding: "12px 22px" }}
          >
            <CreditCard size={16} />
            {paying ? "Opening Razorpay Checkout..." : `Pay ${displayPrice} with Razorpay`}
          </button>
          {pricing && !pricing.razorpay_configured && (
            <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
              Razorpay payment keys are not configured on this server yet. Switch to <strong>Test Migration</strong> to
              run free right now.
            </span>
          )}
        </div>
      ) : testLimitReached ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <div
            className="banner-warning"
            style={{ width: "100%", marginBottom: 4 }}
          >
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              You have used all <strong>{user.free_tests_limit}</strong> free Test migrations. Select{" "}
              <strong>Production Migration</strong> ({displayPrice}) to run another upgrade.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setMigrationType("production")}
            style={{ padding: "12px 22px" }}
          >
            <CreditCard size={16} /> Switch to Production Migration ({displayPrice})
          </button>
        </div>
      ) : (
        <button
          className="btn btn-primary"
          onClick={handleStart}
          disabled={starting || targetBlockedInDocker || (runnerMode === "docker" && !dockerReady)}
          style={{ padding: "12px 22px" }}
        >
          <Play size={16} />
          {starting
            ? "Starting migration..."
            : runnerMode === "docker"
              ? `Start Real ${migrationType === "testing" ? "Test (Free)" : "Production"} Upgrade to Odoo ${targetVersion}`
              : `Start ${migrationType === "testing" ? "Test (Free)" : "Production"} Kit Build`}
        </button>
      )}
    </div>
  );
}
