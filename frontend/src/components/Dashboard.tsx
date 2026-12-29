import { CheckCircle2, Clock, Download, Loader2, Trash2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api, formatBytes, formatDuration } from "../api/client";
import type { MigrationRecord, UploadRecord } from "../types";
import PostUploadConfig from "./PostUploadConfig";
import UploadDropzone from "./UploadDropzone";

interface Props {
  onOpenMigration: (id: string) => void;
  onRefreshUser: () => void;
}

export default function Dashboard({ onOpenMigration, onRefreshUser }: Props) {
  const [migrations, setMigrations] = useState<MigrationRecord[]>([]);
  const [pendingUpload, setPendingUpload] = useState<UploadRecord | null>(null);
  const [loading, setLoading] = useState(true);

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
  }, []);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await api.deleteMigration(id);
    setMigrations((prev) => prev.filter((m) => m.id !== id));
  };

  const handleDownload = async (e: React.MouseEvent, m: MigrationRecord) => {
    e.stopPropagation();
    await api.downloadWithAuth(`/api/migrations/${m.id}/download`, `migrated_${m.target_version}_${m.filename}`);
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

  return (
    <div className="container">
      <span className="label-mono">Odoo Community Edition · v10 → v20</span>
      <h1 className="page-title">Database Migrations</h1>
      <p className="page-subtitle">Upload your Odoo backup to upgrade seamlessly across any major version.</p>

      <div className="card">
        {pendingUpload ? (
          <PostUploadConfig
            upload={pendingUpload}
            onCancel={() => setPendingUpload(null)}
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
                  <button className="btn btn-sm" onClick={(e) => void handleDownload(e, m)}>
                    <Download size={14} /> Download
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
