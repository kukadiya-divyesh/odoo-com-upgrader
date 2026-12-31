import { CheckCircle2, Clock, CreditCard, Download, Loader2, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api, formatBytes, formatDuration } from "../api/client";
import type { BillingPricing, MigrationRecord, UploadRecord, User } from "../types";
import { openRazorpayCheckout } from "../utils/razorpay";
import PostUploadConfig from "./PostUploadConfig";
import UploadDropzone from "./UploadDropzone";

interface Props {
  user: User;
  onOpenMigration: (id: string) => void;
  onOpenWorkers?: () => void;
  onRefreshUser: () => void;
}

export default function Dashboard({ user, onOpenMigration, onOpenWorkers, onRefreshUser }: Props) {
  const [migrations, setMigrations] = useState<MigrationRecord[]>([]);
  const [pendingUpload, setPendingUpload] = useState<UploadRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [pricing, setPricing] = useState<BillingPricing | null>(null);
  const [buyingCredit, setBuyingCredit] = useState(false);
  const [billingMessage, setBillingMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadMigrations = async () => {
    try {
      const res = await api.listMigrations(20, 0);
      setMigrations(res.migrations);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMigrations();
    void api
      .getPricing()
      .then((p) => setPricing(p))
      .catch(() => undefined);
  }, []);

  const handleBuyCredit = async () => {
    setBuyingCredit(true);
    setBillingMessage(null);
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
      setBillingMessage({
        kind: "success",
        text: `Payment verified! 1 Production migration credit (${orderPayload.pricing.display_price}) added to your account.`,
      });
    } catch (err) {
      setBillingMessage({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not complete Razorpay payment.",
      });
    } finally {
      setBuyingCredit(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await api.deleteMigration(id);
    setMigrations((prev) => prev.filter((m) => m.id !== id));
  };

  const handleDownload = async (e: React.MouseEvent, m: MigrationRecord) => {
    e.stopPropagation();
    const baseName = m.filename.replace(/\.(zip|sql|dump)$/i, "");
    await api.downloadWithAuth(`/api/migrations/${m.id}/download`, `migrated_${m.target_version}_${baseName}.zip`);
  };

  const statusBadge = (status: string) => {
    if (status === "completed") {
      return (
        <span className="badge badge-success">
          <CheckCircle2 size={12} /> Completed
        </span>
      );
    }
    if (status === "failed" || status === "cancelled") {
      return (
        <span className="badge badge-danger">
          <XCircle size={12} /> {status}
        </span>
      );
    }
    return (
      <span className="badge badge-primary">
        <Loader2 size={12} className="spin" /> In progress
      </span>
    );
  };

  const priceLabel = pricing?.display_price || "$100 USD";

  return (
    <div className="container">
      <span className="label-mono">Odoo Community Edition · v9 → v20</span>
      <h1 className="page-title">Database Migrations</h1>
      <p className="page-subtitle">Upload your Odoo backup to upgrade seamlessly across any major version.</p>

      {/* Pricing & Credits Strip */}
      <div
        className="card"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          padding: "14px 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13.5 }}>
          <span className={`badge ${user.free_tests_remaining > 0 ? "badge-success" : "badge-warning"}`}>
            Free test runs left: {user.free_tests_remaining} / {user.free_tests_limit}
          </span>
          <span className="badge badge-blue">
            <ShieldCheck size={12} /> Production credits: {user.credits}
          </span>
          <span style={{ color: "var(--text-muted)" }}>
            Production price ({pricing?.is_india ? "India" : pricing?.country_code || "International"}):{" "}
            <strong style={{ color: "var(--text)" }}>{priceLabel}</strong>
          </span>
        </div>

        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => void handleBuyCredit()}
          disabled={buyingCredit || (pricing !== null && !pricing.razorpay_configured)}
          title={
            pricing && !pricing.razorpay_configured
              ? "Razorpay keys are not configured on the server yet"
              : "Purchase 1 Production migration credit with Razorpay"
          }
        >
          <CreditCard size={14} />
          {buyingCredit ? "Opening Razorpay..." : `Buy 1 Production Credit (${priceLabel})`}
        </button>

        {pricing && !pricing.razorpay_configured && (
          <div style={{ width: "100%", fontSize: 12.5, color: "var(--text-muted)" }}>
            Razorpay checkout will activate once <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> are
            set in server secrets. Free Test / Neutralized migrations remain available.
          </div>
        )}

        {billingMessage && (
          <div
            style={{
              width: "100%",
              fontSize: 13,
              padding: "8px 12px",
              borderRadius: 8,
              background: billingMessage.kind === "success" ? "var(--success-soft)" : "var(--danger-soft)",
              color: billingMessage.kind === "success" ? "var(--success)" : "var(--danger)",
            }}
          >
            {billingMessage.text}
          </div>
        )}
      </div>

      <div className="card">
        {pendingUpload ? (
          <PostUploadConfig
            user={user}
            pricing={pricing}
            upload={pendingUpload}
            onCancel={() => setPendingUpload(null)}
            onOpenWorkers={onOpenWorkers}
            onRefreshUser={onRefreshUser}
            onStarted={(m) => {
              setPendingUpload(null);
              onRefreshUser();
              onOpenMigration(m.id);
            }}
          />
        ) : (
          <UploadDropzone onUploaded={(u) => setPendingUpload(u)} />
        )}
      </div>

      <div className="card">
        <h2 style={{ fontFamily: "var(--display)", fontSize: 17, margin: "0 0 8px" }}>Recent Migrations</h2>
        {loading ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Loading...</p>
        ) : migrations.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 14, marginBottom: 0 }}>
            No migrations yet. Upload a backup above to get started.
          </p>
        ) : (
          migrations.map((m) => (
            <div key={m.id} className="migration-row" onClick={() => onOpenMigration(m.id)}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 14 }}>{m.filename}</strong>
                  <span className={`badge ${m.migration_type === "production" ? "badge-blue" : "badge-muted"}`}>
                    {m.migration_type === "production" ? "Production" : "Test"}
                  </span>
                  {statusBadge(m.status)}
                  {Boolean(m.summary?.schema_upgraded) && (
                    <span className="badge badge-success">Schema Upgraded</span>
                  )}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <span>
                    Odoo {m.source_version} → {m.target_version}
                  </span>
                  <span>· {formatBytes(m.file_size)}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Clock size={12} /> {formatDuration(m.duration_seconds)}
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                {m.result_available && (
                  <button className="btn btn-sm btn-primary" onClick={(e) => void handleDownload(e, m)}>
                    <Download size={14} /> Download DB ({formatBytes(m.result_size ?? m.file_size)})
                  </button>
                )}
                <button className="btn btn-sm btn-danger" onClick={(e) => void handleDelete(e, m.id)} title="Delete">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
