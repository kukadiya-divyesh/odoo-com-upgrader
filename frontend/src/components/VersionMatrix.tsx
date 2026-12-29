import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { HopManifest } from "../types";

export default function VersionMatrix() {
  const [hops, setHops] = useState<HopManifest[]>([]);
  const [selected, setSelected] = useState<{ src: number; dst: number }>({ src: 19, dst: 20 });
  const [scripts, setScripts] = useState<{ manifest: HopManifest; files: Record<string, string> } | null>(null);
  const [activeFile, setActiveFile] = useState<string>("");

  useEffect(() => {
    void api.getMatrix().then((res) => setHops(res.hops));
  }, []);

  useEffect(() => {
    void api.getHopScripts(selected.src, selected.dst).then((data) => {
      setScripts(data);
      const keys = Object.keys(data.files);
      setActiveFile(keys[0] || "");
    });
  }, [selected.src, selected.dst]);

  return (
    <div className="container">
      <h1 className="page-title">Odoo 10 → 20 Migration Matrix & Scripts</h1>
      <p className="page-subtitle">
        Every major upgrade runs sequentially one version at a time inside an isolated Python/PostgreSQL Docker runner.
      </p>

      <div className="card">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 10 }}>
          {hops.map((h) => {
            const [s, d] = h.hop.split("->").map((x) => parseInt(x, 10));
            const isSelected = selected.src === s && selected.dst === d;
            return (
              <button
                key={h.hop}
                className={`option-card ${isSelected ? "selected" : ""}`}
                onClick={() => setSelected({ src: s, dst: d })}
                style={{ padding: 12 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 14 }}>v{s} → v{d}</strong>
                  <span className={`badge ${h.status === "ready" ? "badge-success" : "badge-muted"}`}>
                    {h.status === "ready" ? "Ready" : "Template"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                  Py {h.runtime.python} · PG {h.runtime.postgres}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                  {h.engine}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {scripts && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>
                Hop v{selected.src}.0 → v{selected.dst}.0
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                {scripts.manifest.notes}
              </p>
            </div>
            <span className="badge badge-primary">
              {scripts.manifest.hand_written_steps} hand-written steps
            </span>
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            {Object.keys(scripts.files).length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
                Template manifest registered. Add <code>pre_startup.sql</code>, <code>pre_migration.py</code>,{" "}
                <code>post_migration.py</code>, and <code>end_migration.py</code> under{" "}
                <code>migration_engine/hops/v{selected.src}_to_v{selected.dst}/</code> or generate via{" "}
                <code>ast_diff_generator.py</code>.
              </p>
            ) : (
              Object.keys(scripts.files).map((fname) => (
                <button
                  key={fname}
                  className={`btn btn-sm ${activeFile === fname ? "btn-primary" : ""}`}
                  onClick={() => setActiveFile(fname)}
                >
                  {fname}
                </button>
              ))
            )}
          </div>

          {activeFile && scripts.files[activeFile] && (
            <div className="code-block" style={{ marginTop: 12 }}>
              {scripts.files[activeFile]}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
