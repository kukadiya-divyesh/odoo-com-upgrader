import type { HopManifest, MigrationLogItem, MigrationRecord, UploadRecord, User } from "../types";

const TOKEN_KEY = "ocu_access_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(options.body instanceof FormData) && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  register: (email: string, name: string, password: string) =>
    request<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, name, password }),
    }),
  login: (email: string, password: string) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<User>("/api/auth/me"),
  health: () => request<import("../types").HealthInfo>("/api/health"),
  wsToken: () => request<{ token: string; expires_in: number }>("/api/auth/ws-token", { method: "POST" }),
  downloadToken: () => request<{ token: string; expires_in: number }>("/api/auth/download-token", { method: "POST" }),

  listMigrations: (limit = 20, offset = 0) =>
    request<{ migrations: MigrationRecord[]; total: number }>(`/api/migrations?limit=${limit}&offset=${offset}`),
  getMigration: (id: string) => request<MigrationRecord>(`/api/migrations/${id}`),
  getMigrationLogs: (id: string) => request<{ logs: MigrationLogItem[]; total: number }>(`/api/migrations/${id}/logs`),
  createMigration: (payload: {
    upload_id: string;
    source_version?: string;
    target_version: string;
    migration_type: "testing" | "production";
    runner_mode?: "auto" | "docker" | "remote_worker" | "analysis_pipeline";
  }) =>
    request<MigrationRecord>("/api/migrations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  cancelMigration: (id: string) => request<{ id: string; cancel_requested: boolean }>(`/api/migrations/${id}/cancel`, { method: "POST" }),
  deleteMigration: (id: string) => request<{ deleted: boolean }>(`/api/migrations/${id}`, { method: "DELETE" }),

  getMatrix: () => request<{ hops: HopManifest[] }>("/api/matrix"),
  getHopScripts: (src: number, dst: number) =>
    request<{ manifest: HopManifest; files: Record<string, string> }>(`/api/matrix/hops/${src}/${dst}`),

  listWorkers: () =>
    request<{
      workers: import("../types").WorkerRecord[];
      tokens: import("../types").WorkerTokenRecord[];
      online_count: number;
    }>("/api/workers"),
  createWorkerToken: (name: string) =>
    request<{ id: string; name: string; prefix: string; token: string; created_at: string }>("/api/workers/tokens", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  revokeWorkerToken: (id: string) => request<{ deleted: boolean }>(`/api/workers/tokens/${id}`, { method: "DELETE" }),
  deleteWorker: (id: string) => request<{ deleted: boolean }>(`/api/workers/${id}`, { method: "DELETE" }),

  getPricing: () => request<import("../types").BillingPricing>("/api/billing/pricing"),
  listBillingOrders: () => request<{ orders: import("../types").BillingOrder[] }>("/api/billing/orders"),
  createRazorpayOrder: () =>
    request<{
      key_id: string;
      order: import("../types").BillingOrder;
      pricing: import("../types").BillingPricing;
    }>("/api/billing/create-order", { method: "POST" }),
  verifyRazorpayPayment: (payload: import("../types").RazorpayCheckoutResponse) =>
    request<{
      ok: boolean;
      already_processed: boolean;
      order: import("../types").BillingOrder;
      user: User;
    }>("/api/billing/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  /** Chunked 5 MiB upload matching OCU's /api/upload/init -> /chunk -> /complete protocol */
  async uploadBackup(file: File, onProgress: (pct: number, label: string) => void): Promise<UploadRecord> {
    onProgress(2, "Initializing upload...");
    const init = await request<{ upload_id: string; total_chunks: number; chunk_size: number }>("/api/upload/init", {
      method: "POST",
      body: JSON.stringify({ filename: file.name, file_size: file.size, upload_type: "backup" }),
    });

    const token = getToken();
    for (let i = 0; i < init.total_chunks; i++) {
      const start = i * init.chunk_size;
      const end = Math.min(file.size, start + init.chunk_size);
      const blob = file.slice(start, end);
      const form = new FormData();
      form.append("file", blob, `chunk_${i}`);

      const res = await fetch(`/api/upload/chunk/${init.upload_id}?chunk_index=${i}`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error(`Chunk ${i + 1} failed (HTTP ${res.status})`);
      const pct = Math.round(((i + 1) / init.total_chunks) * 90);
      onProgress(pct, `Uploading chunk ${i + 1} of ${init.total_chunks}...`);
    }

    onProgress(95, "Inspecting backup archive...");
    const completed = await request<UploadRecord>(`/api/upload/complete/${init.upload_id}`, {
      method: "POST",
    });
    onProgress(100, "Upload complete");
    return completed;
  },

  async downloadWithAuth(url: string, filename: string): Promise<void> {
    // Use short-lived download token for native browser streaming (safe for 5 GB+ archives)
    const { token } = await api.downloadToken();
    const sep = url.includes("?") ? "&" : "?";
    const link = document.createElement("a");
    link.href = `${url}${sep}token=${encodeURIComponent(token)}`;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  },
};

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}
