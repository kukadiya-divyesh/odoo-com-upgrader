import { UploadCloud } from "lucide-react";
import { DragEvent, useRef, useState } from "react";
import { api } from "../api/client";
import type { UploadRecord } from "../types";

interface Props {
  onUploaded: (upload: UploadRecord) => void;
}

export default function UploadDropzone({ onUploaded }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setUploading(true);
    setProgress(0);
    setLabel("Preparing upload...");
    try {
      const record = await api.uploadBackup(file, (pct, msg) => {
        setProgress(pct);
        setLabel(msg);
      });
      onUploaded(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  return (
    <div>
      <div
        className={`dropzone ${dragging ? "drag" : ""}`}
        onClick={() => !uploading && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".zip,.sql,.dump"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = "";
          }}
        />
        <UploadCloud size={38} color="var(--primary)" />
        <div style={{ fontWeight: 600, fontSize: 15.5, marginTop: 12, color: "var(--text)" }}>
          {uploading ? label : "Drop your Odoo backup here or click to browse"}
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: 13.5, marginTop: 5 }}>
          Supports .zip, .sql, and .dump archives up to 10 GB
        </div>

        {uploading && (
          <div style={{ maxWidth: 380, margin: "16px auto 0" }}>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 6 }}>{progress}%</div>
          </div>
        )}
      </div>

      {error && (
        <div className="banner-warning" style={{ marginTop: 12, background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          {error}
        </div>
      )}
    </div>
  );
}
