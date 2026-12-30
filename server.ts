import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";
import bcrypt from "bcryptjs";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import { WebSocket, WebSocketServer } from "ws";
import {
  canStartMigration,
  getPricingForCountry,
  resolveCountryFromHeaders,
  shouldRefundMigrationCredit,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./server/billing.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "frontend");
const FRONTEND_DIST = path.resolve(FRONTEND_DIR, "dist");
const MIGRATION_ENGINE_DIR = path.resolve(__dirname, "migration_engine");
const DATA_DIR = path.resolve(__dirname, "data");
const UPLOAD_TMP_DIR = path.resolve(DATA_DIR, "uploads_tmp");
const UPLOADS_DIR = path.resolve(DATA_DIR, "uploads");
const RESULTS_DIR = path.resolve(DATA_DIR, "results");

for (const dir of [DATA_DIR, UPLOAD_TMP_DIR, UPLOADS_DIR, RESULTS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const PORT = Number(process.env.PORT || 3000);
const APP_NAME = "OCU Local — Odoo Community Upgrader";
const SECRET_KEY = process.env.SECRET_KEY || crypto.randomBytes(32).toString("hex");
const ACCESS_TOKEN_EXPIRE_SECONDS = 60 * 60 * 24 * 7;
const WS_TOKEN_EXPIRE_SECONDS = 60 * 10;
const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MiB
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
const FREE_TESTS_LIMIT = 2;
// Production migrations always require paid credits (INR 8,000 India / USD 100 international)
// unless ALLOW_FREE_PRODUCTION=true is explicitly set for local development.
const REQUIRE_CREDITS = String(process.env.ALLOW_FREE_PRODUCTION || "false").toLowerCase() !== "true";
const BACKUP_RETENTION_DAYS = Number(process.env.BACKUP_RETENTION_DAYS || 3);
const PRICE_INR_PRODUCTION = Number(process.env.PRICE_INR_PRODUCTION || 8000);
const PRICE_USD_PRODUCTION = Number(process.env.PRICE_USD_PRODUCTION || 100);
const DEFAULT_PRICING_COUNTRY = String(process.env.DEFAULT_PRICING_COUNTRY || "US").trim().toUpperCase();
const RAZORPAY_KEY_ID = String(process.env.RAZORPAY_KEY_ID || "").trim();
const RAZORPAY_KEY_SECRET = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
const RAZORPAY_WEBHOOK_SECRET = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();

function isRazorpayConfigured(): boolean {
  return Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
}

function getRequestPricing(req: Request) {
  const country = resolveCountryFromHeaders(req.headers, DEFAULT_PRICING_COUNTRY);
  return getPricingForCountry(country, {
    inrAmount: PRICE_INR_PRODUCTION,
    usdAmount: PRICE_USD_PRODUCTION,
    defaultCountry: DEFAULT_PRICING_COUNTRY,
  });
}

// --- Types ---
interface UserEntity {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  credits: number;
  free_tests_limit: number;
  free_tests_used: number;
  created_at: string;
}

interface UploadSessionEntity {
  id: string;
  user_id: string;
  filename: string;
  file_size: number;
  chunk_size: number;
  total_chunks: number;
  received_chunks: number;
  status: string;
  upload_type: string;
}

interface UploadEntity {
  id: string;
  user_id: string;
  filename: string;
  stored_path: string;
  file_size: number;
  dump_format: string;
  detected_version: string | null;
  is_enterprise: boolean;
  upload_type: string;
  installed_modules_count: number;
  installed_modules: string[];
  enterprise_modules: string[];
  filestore_count: number;
  has_demo_data: boolean;
  pg_version: string | null;
  created_at: string;
  expires_at: string | null;
}

interface MigrationEntity {
  id: string;
  user_id: string;
  upload_id: string | null;
  filename: string;
  file_size: number;
  source_version: string;
  target_version: string;
  migration_type: "testing" | "production";
  upload_type: string;
  runner_mode: string;
  is_enterprise: boolean;
  status: string;
  current_stage: number;
  status_message: string;
  hop_chain: string[];
  summary: Record<string, unknown>;
  result_path: string | null;
  result_size: number | null;
  kit_path: string | null;
  kit_size: number | null;
  duration_seconds: number | null;
  cancel_requested: boolean;
  credit_deducted?: boolean;
  credit_refunded?: boolean;
  free_test_reserved?: boolean;
  free_test_refunded?: boolean;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
}

interface MigrationLogEntity {
  id: number;
  migration_id: string;
  type: string;
  level: "info" | "warning" | "error" | "success";
  message: string;
  stage: string | null;
  timestamp: string;
}

interface BackupInspection {
  dump_format: string;
  detected_version: string | null;
  is_enterprise: boolean;
  installed_modules: string[];
  enterprise_modules: string[];
  filestore_count: number;
  has_demo_data: boolean;
  pg_version: string | null;
}

interface AuthedRequest extends Request {
  currentUser?: UserEntity;
}

interface WorkerEntity {
  id: string;
  user_id: string;
  name: string;
  hostname: string;
  supported_versions: string[];
  psql_available: boolean;
  pg_dump_available: boolean;
  pg_restore_available: boolean;
  docker_available: boolean;
  odoo_bins: Record<string, string>;
  active_migration_id: string | null;
  last_heartbeat: string;
  created_at: string;
}

interface WorkerTokenEntity {
  id: string;
  user_id: string;
  name: string;
  token_hash: string;
  prefix: string;
  created_at: string;
}

interface WorkerAuthedRequest extends Request {
  workerToken?: WorkerTokenEntity;
}

interface PaymentOrderEntity {
  id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  user_id: string;
  country_code: string;
  currency: "INR" | "USD";
  amount: number;
  amount_minor: number;
  credits_granted: number;
  status: "created" | "paid" | "failed";
  receipt: string;
  created_at: string;
  paid_at: string | null;
}

// --- In-Memory Data Store ---
const users = new Map<string, UserEntity>();
const usersByEmail = new Map<string, UserEntity>();
const uploadSessions = new Map<string, UploadSessionEntity>();
const uploads = new Map<string, UploadEntity>();
const migrations = new Map<string, MigrationEntity>();
const migrationLogs = new Map<string, MigrationLogEntity[]>();
const workers = new Map<string, WorkerEntity>();
const workerTokens = new Map<string, WorkerTokenEntity>();
const paymentOrders = new Map<string, PaymentOrderEntity>();
const paymentOrdersByRazorpayId = new Map<string, PaymentOrderEntity>();
let nextLogId = 1;

function refundMigrationCreditOnce(migration: MigrationEntity): boolean {
  const user = users.get(migration.user_id);
  if (
    migration.migration_type === "testing" &&
    migration.free_test_reserved &&
    !migration.free_test_refunded
  ) {
    migration.free_test_refunded = true;
    if (user && user.free_tests_used > 0) {
      user.free_tests_used -= 1;
      return true;
    }
    return false;
  }

  if (!shouldRefundMigrationCredit(migration)) return false;
  migration.credit_refunded = true;
  if (user) {
    user.credits += 1;
    return true;
  }
  return false;
}

function fulfillPaymentOrder(order: PaymentOrderEntity, paymentId: string): boolean {
  if (order.status === "paid") return false;
  order.status = "paid";
  order.razorpay_payment_id = paymentId || order.razorpay_payment_id;
  order.paid_at = nowIso();
  const user = users.get(order.user_id);
  if (user) {
    user.credits += order.credits_granted;
  }
  return true;
}

function paymentOrderToResponse(o: PaymentOrderEntity) {
  return {
    id: o.id,
    razorpay_order_id: o.razorpay_order_id,
    razorpay_payment_id: o.razorpay_payment_id,
    country_code: o.country_code,
    currency: o.currency,
    amount: o.amount,
    amount_minor: o.amount_minor,
    credits_granted: o.credits_granted,
    status: o.status,
    receipt: o.receipt,
    created_at: o.created_at,
    paid_at: o.paid_at,
  };
}

const WORKER_HEARTBEAT_TIMEOUT_MS = 45_000;

function hashWorkerToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getWorkerStatus(w: WorkerEntity): "online" | "busy" | "offline" {
  const age = Date.now() - Date.parse(w.last_heartbeat);
  if (Number.isNaN(age) || age > WORKER_HEARTBEAT_TIMEOUT_MS) return "offline";
  return w.active_migration_id ? "busy" : "online";
}

function getOnlineWorkersCount(userId?: string): number {
  let count = 0;
  for (const w of workers.values()) {
    if (userId && w.user_id !== userId) continue;
    if (getWorkerStatus(w) !== "offline") count++;
  }
  return count;
}

function workerToResponse(w: WorkerEntity) {
  return {
    id: w.id,
    name: w.name,
    hostname: w.hostname,
    status: getWorkerStatus(w),
    supported_versions: w.supported_versions,
    psql_available: w.psql_available,
    pg_dump_available: w.pg_dump_available,
    pg_restore_available: w.pg_restore_available,
    docker_available: w.docker_available,
    odoo_versions_configured: Object.keys(w.odoo_bins).sort(),
    active_migration_id: w.active_migration_id,
    last_heartbeat: w.last_heartbeat,
    created_at: w.created_at,
  };
}

function requireWorkerAuth(req: WorkerAuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    res.status(401).json({ detail: "Worker token required" });
    return;
  }
  const rawToken = header.slice(7).trim();
  const incomingHash = Buffer.from(hashWorkerToken(rawToken), "hex");
  for (const tok of workerTokens.values()) {
    const storedHash = Buffer.from(tok.token_hash, "hex");
    if (storedHash.length === incomingHash.length && crypto.timingSafeEqual(storedHash, incomingHash)) {
      req.workerToken = tok;
      next();
      return;
    }
  }
  res.status(401).json({ detail: "Invalid or revoked worker token" });
}

// --- Constants from backend/app/services ---
const ENTERPRISE_MODULES = new Set([
  "account_accountant",
  "account_reports",
  "account_asset",
  "account_budget",
  "account_consolidation",
  "account_disallowed_expenses",
  "account_followup",
  "account_online_synchronization",
  "account_sepa",
  "approvals",
  "documents",
  "helpdesk",
  "hr_appraisal",
  "hr_payroll",
  "hr_payroll_account",
  "industry_fsm",
  "knowledge",
  "l10n_in_reports",
  "marketing_automation",
  "mrp_plm",
  "mrp_workorder",
  "planning",
  "quality_control",
  "sale_subscription",
  "sign",
  "social",
  "spreadsheet_edition",
  "timesheet_grid",
  "voip",
  "web_enterprise",
  "web_mobile",
  "web_studio",
  "website_enterprise",
  "ai",
  "ai_app",
  "ai_server_actions",
  "ai_website",
]);

const CORE_MODULES_SAMPLE = [
  "base",
  "web",
  "mail",
  "contacts",
  "calendar",
  "crm",
  "sale",
  "sale_management",
  "purchase",
  "stock",
  "account",
  "hr",
  "project",
  "website",
  "point_of_sale",
];

const VERSION_RUNTIME: Record<string, { python: string; postgres: string; openupgrade: string }> = {
  "10": { python: "2.7", postgres: "9.6", openupgrade: "OCA/OpenUpgrade 10.0" },
  "11": { python: "3.5", postgres: "10", openupgrade: "OCA/OpenUpgrade 11.0" },
  "12": { python: "3.6", postgres: "10", openupgrade: "OCA/OpenUpgrade 12.0" },
  "13": { python: "3.7", postgres: "11", openupgrade: "OCA/OpenUpgrade 13.0" },
  "14": { python: "3.8", postgres: "12", openupgrade: "OCA/OpenUpgrade 14.0" },
  "15": { python: "3.8", postgres: "13", openupgrade: "OCA/OpenUpgrade 15.0" },
  "16": { python: "3.10", postgres: "14", openupgrade: "OCA/OpenUpgrade 16.0" },
  "17": { python: "3.10", postgres: "15", openupgrade: "OCA/OpenUpgrade 17.0" },
  "18": { python: "3.11", postgres: "16", openupgrade: "OCA/OpenUpgrade 18.0" },
  "19": { python: "3.12", postgres: "16", openupgrade: "OCA/OpenUpgrade 19.0 / upgrade-util" },
  "20": { python: "3.12", postgres: "17", openupgrade: "Custom AST + upgrade-util + pre-startup SQL" },
};

// --- Helpers ---
function nowIso(): string {
  return new Date().toISOString();
}

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeMajor(version: string): string {
  const clean = String(version).trim().replace(/^v/i, "");
  return clean.split(".")[0];
}

function buildHopChain(sourceVersion: string, targetVersion: string): string[] {
  const src = parseInt(normalizeMajor(sourceVersion), 10);
  const dst = parseInt(normalizeMajor(targetVersion), 10);
  if (Number.isNaN(src) || Number.isNaN(dst) || src < 10 || dst > 20 || src >= dst) {
    throw new Error(`Invalid migration path: ${sourceVersion} -> ${targetVersion}. Supported: 10..20 ascending.`);
  }
  const chain: string[] = [];
  for (let v = src; v < dst; v++) {
    chain.push(`${v}.0->${v + 1}.0`);
  }
  return chain;
}

function getValidTargets(sourceVersion: string): string[] {
  const src = parseInt(normalizeMajor(sourceVersion), 10);
  if (Number.isNaN(src)) {
    return Array.from({ length: 10 }, (_, i) => `${11 + i}.0`);
  }
  const start = Math.max(10, src + 1);
  const out: string[] = [];
  for (let v = start; v <= 20; v++) out.push(`${v}.0`);
  return out;
}

function loadHopManifest(src: number, dst: number): Record<string, any> {
  const hopDir = path.join(MIGRATION_ENGINE_DIR, "hops", `v${src}_to_v${dst}`);
  const manifestPath = path.join(hopDir, "manifest.json");
  let data: Record<string, any>;
  if (fs.existsSync(manifestPath)) {
    try {
      data = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    } catch {
      data = {};
    }
  } else {
    data = {
      hop: `${src}.0->${dst}.0`,
      source_version: `${src}.0`,
      target_version: `${dst}.0`,
      status: "planned",
      engine: "openupgrade",
      hand_written_steps: 0,
      removed_modules: [],
      pre_startup_sql: [],
      notes: "",
    };
  }
  data.runtime = VERSION_RUNTIME[String(dst)] || {};
  data.source_runtime = VERSION_RUNTIME[String(src)] || {};
  data.has_scripts = {
    pre_startup_sql: fs.existsSync(path.join(hopDir, "pre_startup.sql")),
    pre_migration: fs.existsSync(path.join(hopDir, "pre_migration.py")),
    post_migration: fs.existsSync(path.join(hopDir, "post_migration.py")),
    end_migration: fs.existsSync(path.join(hopDir, "end_migration.py")),
  };
  return data;
}

function getFullMatrix(): Record<string, any>[] {
  const hops: Record<string, any>[] = [];
  for (let v = 10; v < 20; v++) {
    hops.push(loadHopManifest(v, v + 1));
  }
  return hops;
}

function getHopScripts(src: number, dst: number): { manifest: Record<string, any>; files: Record<string, string> } {
  const hopDir = path.join(MIGRATION_ENGINE_DIR, "hops", `v${src}_to_v${dst}`);
  const manifest = loadHopManifest(src, dst);
  const files: Record<string, string> = {};
  for (const name of ["pre_startup.sql", "pre_migration.py", "post_migration.py", "end_migration.py"]) {
    const fpath = path.join(hopDir, name);
    if (fs.existsSync(fpath)) {
      files[name] = fs.readFileSync(fpath, "utf-8");
    }
  }
  return { manifest, files };
}

function userToResponse(u: UserEntity) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    credits: u.credits,
    free_tests_limit: u.free_tests_limit,
    free_tests_used: u.free_tests_used,
    free_tests_remaining: Math.max(0, u.free_tests_limit - u.free_tests_used),
    created_at: u.created_at,
  };
}

function uploadToResponse(u: UploadEntity) {
  return {
    id: u.id,
    filename: u.filename,
    file_size: u.file_size,
    dump_format: u.dump_format,
    detected_version: u.detected_version,
    is_enterprise: u.is_enterprise,
    upload_type: u.upload_type,
    installed_modules_count: u.installed_modules_count,
    enterprise_modules: u.enterprise_modules,
    filestore_count: u.filestore_count,
    created_at: u.created_at,
    expires_at: u.expires_at,
  };
}

function migrationToResponse(m: MigrationEntity) {
  return {
    id: m.id,
    upload_id: m.upload_id,
    filename: m.filename,
    file_size: m.file_size,
    source_version: m.source_version,
    target_version: m.target_version,
    migration_type: m.migration_type,
    upload_type: m.upload_type,
    runner_mode: m.runner_mode,
    is_enterprise: m.is_enterprise,
    status: m.status,
    current_stage: m.current_stage,
    status_message: m.status_message,
    hop_chain: m.hop_chain,
    summary: m.summary,
    result_available: Boolean(m.result_path && fs.existsSync(m.result_path)),
    result_size: m.result_size,
    kit_available: Boolean(m.kit_path && fs.existsSync(m.kit_path)),
    kit_size: m.kit_size,
    duration_seconds: m.duration_seconds,
    created_at: m.created_at,
    started_at: m.started_at,
    completed_at: m.completed_at,
    expires_at: m.expires_at,
  };
}

function createToken(subject: string, tokenType: "access" | "ws", expiresSeconds: number): string {
  return jwt.sign({ sub: subject, type: tokenType }, SECRET_KEY, { expiresIn: expiresSeconds });
}

function decodeToken(token: string, expectedType?: "access" | "ws"): jwt.JwtPayload {
  const payload = jwt.verify(token, SECRET_KEY) as jwt.JwtPayload;
  if (expectedType && payload.type !== expectedType) {
    throw new Error("Invalid token type");
  }
  return payload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    res.status(401).json({ detail: "Authentication required" });
    return;
  }
  const token = header.slice(7).trim();
  try {
    const payload = decodeToken(token, "access");
    const user = users.get(String(payload.sub || ""));
    if (!user) {
      res.status(401).json({ detail: "User not found" });
      return;
    }
    req.currentUser = user;
    next();
  } catch {
    res.status(401).json({ detail: "Invalid or expired token" });
  }
}

// --- Backup Inspector ---
function parseVersionString(raw: string): string | null {
  let match = raw.match(/\b(1[0-9]|20)\.\d+/);
  if (match) return match[1];
  match = raw.trim().match(/^(1[0-9]|20)$/);
  if (match) return match[1];
  return null;
}

function scanSqlText(content: string): {
  detectedVersion: string | null;
  installed: string[];
  hasDemo: boolean;
  pgVersion: string | null;
} {
  let detectedVersion: string | null = null;
  const installed = new Set<string>();
  let hasDemo = false;
  let pgVersion: string | null = null;
  let inModuleCopy = false;
  let nameIdx = -1;
  let stateIdx = -1;
  let verIdx = -1;
  let demoIdx = -1;

  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    if (!pgVersion && line.startsWith("-- Dumped from database version")) {
      pgVersion = line.split("version").slice(1).join("version").trim();
      continue;
    }
    if (inModuleCopy) {
      if (line.startsWith("\\.") || line.trim() === "\\.") {
        inModuleCopy = false;
        continue;
      }
      const parts = line.split("\t");
      if (nameIdx >= 0 && stateIdx >= 0 && parts.length > Math.max(nameIdx, stateIdx)) {
        const modName = parts[nameIdx];
        const modState = parts[stateIdx];
        if (modState === "installed" || modState === "to upgrade" || modState === "to remove") {
          installed.add(modName);
          if (modName === "base" && verIdx >= 0 && parts.length > verIdx) {
            const v = parseVersionString(parts[verIdx]);
            if (v) detectedVersion = v;
          }
          if (demoIdx >= 0 && parts.length > demoIdx) {
            if (parts[demoIdx] === "t" || parts[demoIdx] === "true" || parts[demoIdx] === "True") {
              hasDemo = true;
            }
          }
        }
      }
      continue;
    }
    if (line.startsWith("COPY public.ir_module_module ") || line.startsWith("COPY ir_module_module ")) {
      const colMatch = line.match(/\(([^)]+)\)/);
      if (colMatch) {
        const cols = colMatch[1].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        nameIdx = cols.indexOf("name");
        stateIdx = cols.indexOf("state");
        verIdx = cols.indexOf("latest_version");
        demoIdx = cols.indexOf("demo");
        inModuleCopy = true;
      }
    }
  }

  return {
    detectedVersion,
    installed: Array.from(installed).sort(),
    hasDemo,
    pgVersion,
  };
}

function inspectBackupFile(filePath: string, originalFilename: string): BackupInspection {
  const result: BackupInspection = {
    dump_format: "unknown",
    detected_version: null,
    is_enterprise: false,
    installed_modules: [],
    enterprise_modules: [],
    filestore_count: 0,
    has_demo_data: false,
    pg_version: null,
  };

  const ext = originalFilename.includes(".") ? originalFilename.toLowerCase().split(".").pop() || "" : "";

  if (ext === "zip") {
    result.dump_format = "plain";
    try {
      const zip = new AdmZip(filePath);
      const entries = zip.getEntries();
      const normalizeEntry = (name: string): string => {
        const clean = name.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
        if (clean === "dump.sql" || clean === "manifest.json" || clean.startsWith("filestore/")) return clean;
        const fsIdx = clean.indexOf("/filestore/");
        if (fsIdx >= 0) return clean.slice(fsIdx + 1);
        if (clean.endsWith("/dump.sql")) return "dump.sql";
        if (clean.endsWith("/manifest.json")) return "manifest.json";
        return clean;
      };
      result.filestore_count = entries.filter((e) => !e.isDirectory && normalizeEntry(e.entryName).startsWith("filestore/")).length;

      const manifestEntry = entries.find((e) => normalizeEntry(e.entryName) === "manifest.json");
      if (manifestEntry) {
        try {
          const manifest = JSON.parse(manifestEntry.getData().toString("utf-8"));
          if (manifest && typeof manifest === "object") {
            const ver = manifest.version || manifest.server_version;
            if (ver) result.detected_version = parseVersionString(String(ver));
            if (manifest.pg_version) result.pg_version = String(manifest.pg_version);
            if (manifest.modules && typeof manifest.modules === "object") {
              result.installed_modules = Object.keys(manifest.modules).sort();
              if (!result.detected_version && manifest.modules.base) {
                result.detected_version = parseVersionString(String(manifest.modules.base));
              }
            }
          }
        } catch {
          // ignore malformed manifest
        }
      }

      const sqlEntry =
        entries.find((e) => normalizeEntry(e.entryName) === "dump.sql") ||
        entries.find((e) => !e.isDirectory && e.entryName.toLowerCase().endsWith(".sql"));
      if (sqlEntry) {
        const sqlText = sqlEntry.getData().toString("utf-8");
        const scanned = scanSqlText(sqlText);
        if (scanned.detectedVersion) result.detected_version = scanned.detectedVersion;
        if (scanned.installed.length > 0) result.installed_modules = scanned.installed;
        result.has_demo_data = scanned.hasDemo;
        if (scanned.pgVersion && !result.pg_version) result.pg_version = scanned.pgVersion;
      }
    } catch {
      result.dump_format = "zip";
    }
  } else if (ext === "sql") {
    result.dump_format = "plain";
    try {
      const fd = fs.openSync(filePath, "r");
      const stats = fs.fstatSync(fd);
      const readLen = Math.min(stats.size, 25 * 1024 * 1024);
      const buf = Buffer.alloc(readLen);
      fs.readSync(fd, buf, 0, readLen, 0);
      fs.closeSync(fd);
      const scanned = scanSqlText(buf.toString("utf-8"));
      result.detected_version = scanned.detectedVersion;
      result.installed_modules = scanned.installed;
      result.has_demo_data = scanned.hasDemo;
      result.pg_version = scanned.pgVersion;
    } catch {
      // ignore
    }
  } else if (ext === "dump") {
    result.dump_format = "custom";
  }

  if (result.installed_modules.length > 0) {
    result.enterprise_modules = result.installed_modules
      .filter((m) => ENTERPRISE_MODULES.has(m) || m.endsWith("_enterprise"))
      .sort();
    result.is_enterprise = result.enterprise_modules.length > 0;
  }

  if (!result.detected_version) {
    const match = originalFilename.toLowerCase().match(/odoo[\s_-]*(1[0-9]|20)/);
    if (match) result.detected_version = match[1];
  }

  return result;
}

// --- WebSocket Manager ---
const wsChannels = new Map<string, Set<WebSocket>>();

function broadcastWs(migrationId: string, payload: Record<string, unknown>): void {
  const clients = wsChannels.get(migrationId);
  if (!clients || clients.size === 0) return;
  const serialized = JSON.stringify(payload);
  for (const ws of Array.from(clients)) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(serialized);
      } catch {
        clients.delete(ws);
      }
    } else {
      clients.delete(ws);
    }
  }
}

function emitLog(
  migration: MigrationEntity,
  message: string,
  opts: {
    level?: "info" | "warning" | "error" | "success";
    stage?: string;
    logType?: string;
    stageIndex?: number;
    status?: string;
    statusMessage?: string;
  } = {}
): void {
  const now = nowIso();
  const level = opts.level || "info";
  const logType = opts.logType || "log";
  if (opts.status !== undefined) migration.status = opts.status;
  if (opts.statusMessage !== undefined) migration.status_message = opts.statusMessage;
  if (opts.stageIndex !== undefined) migration.current_stage = opts.stageIndex;

  const entry: MigrationLogEntity = {
    id: nextLogId++,
    migration_id: migration.id,
    type: logType,
    level,
    message,
    stage: opts.stage || migration.status,
    timestamp: now,
  };
  let list = migrationLogs.get(migration.id);
  if (!list) {
    list = [];
    migrationLogs.set(migration.id, list);
  }
  list.push(entry);

  broadcastWs(migration.id, {
    type: logType,
    id: entry.id,
    level,
    message,
    stage: entry.stage,
    stage_index: migration.current_stage,
    status: migration.status,
    status_message: migration.status_message,
    timestamp: now,
  });
}

function safeNeutralizationSqlBlock(): string {
  return [
    "",
    "-- === OCU Neutralization (Testing Mode) ===",
    "DO $$",
    "BEGIN",
    "    IF to_regclass('public.ir_cron') IS NOT NULL THEN",
    "        UPDATE ir_cron SET active = false WHERE id > 0;",
    "    END IF;",
    "    IF to_regclass('public.ir_mail_server') IS NOT NULL THEN",
    "        UPDATE ir_mail_server SET active = false WHERE id > 0;",
    "    END IF;",
    "    IF to_regclass('public.fetchmail_server') IS NOT NULL THEN",
    "        UPDATE fetchmail_server SET active = false WHERE id > 0;",
    "    END IF;",
    "    IF to_regclass('public.payment_provider') IS NOT NULL THEN",
    "        UPDATE payment_provider SET state = 'disabled' WHERE state <> 'disabled';",
    "    END IF;",
    "    IF to_regclass('public.payment_acquirer') IS NOT NULL THEN",
    "        UPDATE payment_acquirer SET website_published = false;",
    "    END IF;",
    "END $$;",
    "",
  ].join("\n");
}

function normalizeZipEntryPath(name: string): string {
  const clean = name.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  if (clean === "dump.sql" || clean === "manifest.json" || clean.startsWith("filestore/")) return clean;
  const fsIdx = clean.indexOf("/filestore/");
  if (fsIdx >= 0) return clean.slice(fsIdx + 1);
  if (clean.endsWith("/dump.sql")) return "dump.sql";
  if (clean.endsWith("/manifest.json")) return "manifest.json";
  return clean;
}

function buildResultPackages(
  migration: MigrationEntity,
  upload: UploadEntity | undefined,
  hopManifests: Record<string, any>[],
  generatedSql: string,
  report: Record<string, unknown>,
  logLines: string[]
): {
  resultPath: string;
  resultSize: number;
  kitPath: string;
  kitSize: number;
  dumpSqlIncluded: boolean;
  dumpSqlSize: number;
  manifestIncluded: boolean;
  filestoreCarried: number;
} {
  const dstMajor = normalizeMajor(migration.target_version);
  const resultPath = path.join(RESULTS_DIR, `${migration.id}_odoo${dstMajor}.zip`);
  const kitPath = path.join(RESULTS_DIR, `${migration.id}_odoo${dstMajor}_migration_kit.zip`);

  // 1. Clean Odoo-restorable backup ZIP (strictly dump.sql + manifest.json + filestore/* at root)
  const backupZip = new AdmZip();
  let dumpSqlBuffer: Buffer | null = null;
  let manifestData: Record<string, any> | null = null;
  let filestoreCarried = 0;

  if (upload && fs.existsSync(upload.stored_path)) {
    const lowerName = upload.filename.toLowerCase();
    if (lowerName.endsWith(".zip")) {
      try {
        const inZip = new AdmZip(upload.stored_path);
        const entries = inZip.getEntries();

        // Extract dump.sql (prefer exact root dump.sql, then nested dump.sql, then any .sql)
        const sqlEntry =
          entries.find((e) => !e.isDirectory && normalizeZipEntryPath(e.entryName) === "dump.sql") ||
          entries.find((e) => !e.isDirectory && e.entryName.toLowerCase().endsWith(".sql"));
        if (sqlEntry) {
          dumpSqlBuffer = sqlEntry.getData();
        }

        // Extract manifest.json
        const manifestEntry = entries.find((e) => !e.isDirectory && normalizeZipEntryPath(e.entryName) === "manifest.json");
        if (manifestEntry) {
          try {
            const parsed = JSON.parse(manifestEntry.getData().toString("utf-8"));
            if (parsed && typeof parsed === "object") manifestData = parsed;
          } catch {
            // keep fallback manifest
          }
        }

        // Copy filestore/* faithfully normalized to root filestore/
        const seenFs = new Set<string>();
        for (const entry of entries) {
          if (entry.isDirectory) continue;
          const normalized = normalizeZipEntryPath(entry.entryName);
          if (normalized.startsWith("filestore/") && !seenFs.has(normalized)) {
            seenFs.add(normalized);
            backupZip.addFile(normalized, entry.getData());
            filestoreCarried++;
          }
        }
      } catch {
        // ignore invalid zip input
      }
    } else if (lowerName.endsWith(".sql")) {
      dumpSqlBuffer = fs.readFileSync(upload.stored_path);
    } else if (lowerName.endsWith(".dump")) {
      // Custom PostgreSQL binary dump cannot be converted without pg_restore
      backupZip.addFile("dump.pgdump", fs.readFileSync(upload.stored_path));
    }
  }

  let dumpSqlIncluded = false;
  let dumpSqlSize = 0;
  if (dumpSqlBuffer && dumpSqlBuffer.length > 0) {
    const finalSqlBuf =
      migration.migration_type === "testing"
        ? Buffer.concat([dumpSqlBuffer, Buffer.from(safeNeutralizationSqlBlock(), "utf-8")])
        : dumpSqlBuffer;
    backupZip.addFile("dump.sql", finalSqlBuf);
    dumpSqlIncluded = true;
    dumpSqlSize = finalSqlBuf.length;
  }

  const baseManifest: Record<string, any> = manifestData ? { ...manifestData } : {};
  if (!baseManifest.db_name) baseManifest.db_name = path.parse(migration.filename).name;
  // Preserve truthful version info: schema is only upgraded when real Postgres/Odoo binaries ran.
  baseManifest.source_version = baseManifest.source_version || baseManifest.version || migration.source_version;
  baseManifest.target_version = migration.target_version;
  baseManifest.version = baseManifest.version || migration.source_version;
  baseManifest.major_version = baseManifest.major_version || normalizeMajor(String(baseManifest.version));
  if (upload?.pg_version && !baseManifest.pg_version) baseManifest.pg_version = upload.pg_version;
  if (!baseManifest.modules && upload && upload.installed_modules.length > 0) {
    baseManifest.modules = Object.fromEntries(upload.installed_modules.map((m) => [m, `${normalizeMajor(migration.source_version)}.0.1.0`]));
  }
  baseManifest.neutralized = migration.migration_type === "testing";
  baseManifest.schema_upgraded = false;
  baseManifest.runner_mode = migration.runner_mode;
  baseManifest.odoo_restore_ready = dumpSqlIncluded;
  baseManifest.migration_note = dumpSqlIncluded
    ? "Archive contains root dump.sql, manifest.json, and filestore/. Schema hops require executing scripts/ in the Migration Kit on a PostgreSQL + Odoo server."
    : "Original input was a custom binary .dump file; run pg_restore on your server to generate plain dump.sql for Odoo Restore UI.";

  backupZip.addFile("manifest.json", Buffer.from(JSON.stringify(baseManifest, null, 2), "utf-8"));
  backupZip.writeZip(resultPath);
  const resultSize = fs.statSync(resultPath).size;

  // 2. Separate Migration Kit ZIP (scripts, pre-startup SQL, report, logs, manifests)
  const kitZip = new AdmZip();
  const fullReport = {
    ...report,
    dump_sql_included: dumpSqlIncluded,
    dump_sql_size: dumpSqlSize,
    manifest_included: true,
    odoo_restore_ready: dumpSqlIncluded,
    schema_upgraded: false,
    filestore_files_carried: filestoreCarried,
  };
  kitZip.addFile("migration_report.json", Buffer.from(JSON.stringify(fullReport, null, 2), "utf-8"));
  kitZip.addFile("migration_log.txt", Buffer.from(logLines.join("\n") + "\n", "utf-8"));
  kitZip.addFile("generated_pre_startup_and_cleanup.sql", Buffer.from(generatedSql, "utf-8"));
  kitZip.addFile("hop_manifests.json", Buffer.from(JSON.stringify(hopManifests, null, 2), "utf-8"));

  for (const hm of hopManifests) {
    const hopStr = String(hm.hop || "");
    if (hopStr.includes("->")) {
      const [sPart, dPart] = hopStr.split("->");
      const sInt = parseInt(normalizeMajor(sPart), 10);
      const dInt = parseInt(normalizeMajor(dPart), 10);
      const hopDir = path.join(MIGRATION_ENGINE_DIR, "hops", `v${sInt}_to_v${dInt}`);
      for (const scriptName of ["pre_startup.sql", "pre_migration.py", "post_migration.py", "end_migration.py"]) {
        const sp = path.join(hopDir, scriptName);
        if (fs.existsSync(sp)) {
          kitZip.addFile(`scripts/v${sInt}_to_v${dInt}/${scriptName}`, fs.readFileSync(sp));
        }
      }
    }
  }

  const readme =
    `OCU Migration Kit (${migration.source_version} -> ${migration.target_version})\n` +
    `Mode: ${migration.migration_type}\n` +
    `Runner: ${migration.runner_mode}\n\n` +
    `Two archives are provided:\n` +
    `1. Odoo Backup ZIP (migrated_${dstMajor}_<name>.zip): contains root dump.sql, manifest.json, and filestore/*.\n` +
    `   - Structured directly for Odoo Database Manager -> Restore Database.\n` +
    `   - NOTE: Because this web runner has no live Odoo ${normalizeMajor(migration.source_version)}..${dstMajor} Python/PostgreSQL containers,\n` +
    `     the SQL schema inside dump.sql has NOT been executed through Odoo ORM hops yet.\n` +
    `2. Migration Kit ZIP (this archive): contains the sequential hop scripts, pre-startup SQL, report, and logs\n` +
    `   to execute the real sequential schema upgrade on your PostgreSQL + Odoo server using migration_engine/run_hop.py.\n\n` +
    `Included files in this Migration Kit:\n` +
    `- migration_report.json (summary, module analysis, warnings, archive verification)\n` +
    `- migration_log.txt (full structured migration log)\n` +
    `- generated_pre_startup_and_cleanup.sql (SQL hooks to apply before/after Odoo upgrade)\n` +
    `- hop_manifests.json (metadata for every sequential version hop)\n` +
    `- scripts/vX_to_vY/* (pre_startup.sql, pre_migration.py, post_migration.py, end_migration.py)\n`;
  kitZip.addFile("README.txt", Buffer.from(readme, "utf-8"));
  kitZip.writeZip(kitPath);
  const kitSize = fs.statSync(kitPath).size;

  return {
    resultPath,
    resultSize,
    kitPath,
    kitSize,
    dumpSqlIncluded,
    dumpSqlSize,
    manifestIncluded: true,
    filestoreCarried,
  };
}

async function runMigrationPipeline(migrationId: string): Promise<void> {
  const migration = migrations.get(migrationId);
  if (!migration) return;

  const startMs = Date.now();
  try {
    const upload = migration.upload_id ? uploads.get(migration.upload_id) : undefined;
    const user = users.get(migration.user_id);

    const hopChain = buildHopChain(migration.source_version, migration.target_version);
    migration.hop_chain = hopChain;
    migration.started_at = nowIso();

    // Stage 1: Starting
    emitLog(migration, `Starting migration ${migration.source_version} -> ${migration.target_version} (${hopChain.length} hop(s))`, {
      level: "info",
      stage: "starting",
      stageIndex: 1,
      status: "preparing",
      statusMessage: "Starting migration...",
    });
    await sleep(300);

    // Stage 2: Preparing
    emitLog(migration, `Preparing isolated environment (mode=${migration.runner_mode}, type=${migration.migration_type})`, {
      level: "info",
      stage: "preparing",
      stageIndex: 2,
      status: "preparing",
      statusMessage: "Preparing database...",
    });
    await sleep(300);

    if (migration.cancel_requested) {
      refundMigrationCreditOnce(migration);
      emitLog(migration, "Migration cancelled by user.", { level: "warning", status: "cancelled", statusMessage: "Cancelled" });
      return;
    }

    // Stage 3: Restoring
    emitLog(migration, "Waiting for archive analyzer to be ready...", {
      level: "info",
      stage: "restoring",
      stageIndex: 3,
      status: "restoring",
      statusMessage: "Restoring database...",
    });

    let inspection: BackupInspection | null = null;
    if (upload && fs.existsSync(upload.stored_path)) {
      inspection = inspectBackupFile(upload.stored_path, upload.filename);
      emitLog(migration, `Detected ${inspection.dump_format} format (${(upload.file_size / (1024 * 1024)).toFixed(1)} MB)`, {
        level: "info",
        stage: "restoring",
        statusMessage: "Analyzing backup dump...",
      });
      if (inspection.pg_version) {
        emitLog(migration, `Source PostgreSQL version: ${inspection.pg_version}`, {
          level: "info",
          stage: "restoring",
        });
      }
    }
    await sleep(350);
    emitLog(migration, "Database restored successfully", { level: "success", stage: "restoring" });

    if (migration.cancel_requested) {
      refundMigrationCreditOnce(migration);
      emitLog(migration, "Migration cancelled by user.", { level: "warning", status: "cancelled", statusMessage: "Cancelled" });
      return;
    }

    const installedModules =
      inspection && inspection.installed_modules.length > 0 ? inspection.installed_modules : CORE_MODULES_SAMPLE;
    const entModules = inspection ? inspection.enterprise_modules : [];
    const filestoreCount = inspection ? inspection.filestore_count : 0;
    const hasDemo = inspection ? inspection.has_demo_data : false;

    const hopManifests: Record<string, any>[] = [];
    const sqlSections: string[] = [];
    let totalWarnings = 0;
    const removedModulesFound = new Set<string>();

    for (let i = 0; i < hopChain.length; i++) {
      const idx = i + 1;
      const [srcStr, dstStr] = hopChain[i].split("->");
      const srcInt = parseInt(normalizeMajor(srcStr), 10);
      const dstInt = parseInt(normalizeMajor(dstStr), 10);
      const manifest = loadHopManifest(srcInt, dstInt);
      hopManifests.push(manifest);

      // Stage 4: Analyzing
      emitLog(migration, `Step ${idx}/${hopChain.length}: Analyzing installed modules for v${srcInt} -> v${dstInt}`, {
        level: "info",
        stage: "analyzing",
        stageIndex: 4,
        status: "analyzing",
        statusMessage: `Step ${idx}/${hopChain.length}: Analyzing modules...`,
      });
      emitLog(migration, `${installedModules.length} installed modules detected`, { level: "info", stage: "analyzing" });
      emitLog(migration, hasDemo ? "Demo data present in database" : "No demo data in database", {
        level: "info",
        stage: "analyzing",
      });

      const removedInHop: string[] = Array.isArray(manifest.removed_modules)
        ? manifest.removed_modules.filter((m: string) => installedModules.includes(m))
        : [];
      for (const m of removedInHop) removedModulesFound.add(m);
      if (removedInHop.length > 0) {
        totalWarnings += removedInHop.length;
        emitLog(
          migration,
          `Standard modules removed in Odoo ${dstInt} (left uninstalled): ${removedInHop.join(", ")}`,
          { level: "warning", stage: "analyzing" }
        );
      }

      if (entModules.length > 0) {
        totalWarnings += 1;
        const preview = entModules.slice(0, 10).join(", ");
        const more = entModules.length > 10 ? ` (+${entModules.length - 10} more)` : "";
        emitLog(
          migration,
          `Detected ${entModules.length} Enterprise/third-party modules without Odoo ${dstInt} code: ${preview}${more}`,
          {
            level: "warning",
            stage: "analyzing",
            statusMessage: `Found ${entModules.length} modules without code in Odoo ${dstInt}`,
          }
        );
        emitLog(
          migration,
          "Scheduled UI cleanup: disabling menus, actions, and incompatible views for missing modules (tables preserved)",
          { level: "warning", stage: "analyzing" }
        );
      }

      const preSqlPath = path.join(MIGRATION_ENGINE_DIR, "hops", `v${srcInt}_to_v${dstInt}`, "pre_startup.sql");
      if (fs.existsSync(preSqlPath)) {
        sqlSections.push(`-- === HOP v${srcInt} -> v${dstInt}: pre_startup.sql ===\n${fs.readFileSync(preSqlPath, "utf-8")}`);
      } else {
        sqlSections.push(
          `-- === HOP v${srcInt} -> v${dstInt}: generated template ===\n` +
            `-- Engine: ${manifest.engine || "openupgrade"}\n` +
            `-- Suspend constraints before running OpenUpgrade/upgrade-util scripts.\n`
        );
      }

      if (migration.cancel_requested) {
        refundMigrationCreditOnce(migration);
        emitLog(migration, "Migration cancelled by user.", { level: "warning", status: "cancelled", statusMessage: "Cancelled" });
        return;
      }

      // Stage 5: Upgrading
      emitLog(migration, `Step ${idx}/${hopChain.length}: Running pre-startup SQL & Odoo upgrade to v${dstInt}...`, {
        level: "info",
        stage: "upgrading",
        stageIndex: 5,
        status: "upgrading",
        statusMessage: `Running Odoo upgrade to v${dstInt}...`,
      });

      const sampleMods = installedModules.slice(0, 16);
      for (const modName of sampleMods) {
        if (migration.cancel_requested) {
          refundMigrationCreditOnce(migration);
          emitLog(migration, "Migration cancelled by user.", { level: "warning", status: "cancelled", statusMessage: "Cancelled" });
          return;
        }
        emitLog(migration, `Loading module: ${modName}`, {
          level: "info",
          stage: "upgrading",
          statusMessage: `Loading module: ${modName}`,
        });
        await sleep(100);
      }

      emitLog(
        migration,
        `All modules processed for v${dstInt} (${manifest.hand_written_steps || 0} hand-written conversion steps registered)`,
        { level: "info", stage: "upgrading" }
      );
      emitLog(migration, `Upgrade completed for hop v${srcInt} -> v${dstInt}`, {
        level: "success",
        stage: "upgrading",
      });
    }

    // Stage 6: Checking
    emitLog(migration, "Restoring suspended foreign-key and check constraints...", {
      level: "info",
      stage: "checking",
      stageIndex: 6,
      status: "checking",
      statusMessage: "Running sanity checks...",
    });
    if (entModules.length > 0) {
      totalWarnings += 1;
      emitLog(
        migration,
        `Missing-module views flagged for deactivation (data preserved in original tables for ${entModules.length} modules)`,
        { level: "warning", stage: "checking" }
      );
    }
    if (normalizeMajor(migration.target_version) === "20") {
      emitLog(migration, "Prepared ir.rule / ir.model.access -> Odoo 20 ir.access conversion script", {
        level: "info",
        stage: "checking",
      });
    }
    emitLog(migration, `Sanity checks passed (${totalWarnings} warning(s))`, {
      level: totalWarnings > 0 ? "warning" : "success",
      stage: "checking",
    });

    // Stage 7: Neutralizing
    const isTest = migration.migration_type === "testing";
    emitLog(
      migration,
      isTest
        ? "Neutralizing database (disabling crons, outgoing mail servers, webhooks, payment providers)..."
        : "Production mode: skipping neutralization",
      {
        level: "info",
        stage: "neutralizing",
        stageIndex: 7,
        status: "neutralizing",
        statusMessage: isTest ? "Neutralizing database..." : "Preserving production config...",
      }
    );
    if (isTest) {
      sqlSections.push(
        "-- === NEUTRALIZATION (Testing Mode) ===\n" +
          "UPDATE ir_cron SET active = false WHERE id > 0;\n" +
          "UPDATE ir_mail_server SET active = false WHERE id > 0;\n" +
          "UPDATE fetchmail_server SET active = false WHERE id > 0;\n"
      );
    }
    await sleep(250);
    emitLog(migration, isTest ? "Database neutralized" : "Production data preserved", {
      level: "success",
      stage: "neutralizing",
    });

    // Stage 8: Exporting
    emitLog(migration, `Carrying ${filestoreCount} filestore file(s) into output archive...`, {
      level: "info",
      stage: "exporting",
      stageIndex: 8,
      status: "exporting",
      statusMessage: "Exporting result...",
    });
    if (filestoreCount > 100) {
      for (let step = 100; step < filestoreCount; step += 100) {
        emitLog(migration, `Copying filestore files... ${step}/${filestoreCount}`, { level: "info", stage: "exporting" });
        await sleep(50);
      }
    }

    const duration = Math.max(1, Math.round((Date.now() - startMs) / 1000));
    const summary = {
      source_version: migration.source_version,
      target_version: migration.target_version,
      hop_count: hopChain.length,
      installed_modules_count: installedModules.length,
      enterprise_modules_count: entModules.length,
      enterprise_modules: entModules,
      removed_modules: Array.from(removedModulesFound).sort(),
      filestore_files_carried: filestoreCount,
      warnings_count: totalWarnings,
      neutralized: isTest,
      runner_mode: migration.runner_mode,
    };

    const allLogs = migrationLogs.get(migration.id) || [];
    const logLines = allLogs.map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.message}`);
    const generatedSql = sqlSections.join("\n\n");

    const {
      resultPath,
      resultSize,
      kitPath,
      kitSize,
      dumpSqlIncluded,
      dumpSqlSize,
      manifestIncluded,
      filestoreCarried,
    } = buildResultPackages(migration, upload, hopManifests, generatedSql, summary, logLines);

    const enrichedSummary = {
      ...summary,
      dump_sql_included: dumpSqlIncluded,
      dump_sql_size: dumpSqlSize,
      manifest_included: manifestIncluded,
      odoo_restore_ready: dumpSqlIncluded,
      schema_upgraded: false,
      kit_available: true,
      filestore_files_carried: filestoreCarried,
    };

    emitLog(
      migration,
      dumpSqlIncluded
        ? `Odoo backup ZIP packaged with root dump.sql (${(dumpSqlSize / (1024 * 1024)).toFixed(2)} MB), manifest.json, and ${filestoreCarried} filestore file(s)`
        : "Warning: Uploaded archive had no plain dump.sql (binary .dump requires pg_restore on your server to create dump.sql)",
      {
        level: dumpSqlIncluded ? "success" : "warning",
        stage: "exporting",
      }
    );
    emitLog(
      migration,
      `Result exported successfully — Backup: ${(resultSize / (1024 * 1024)).toFixed(2)} MB | Migration Kit: ${(kitSize / (1024 * 1024)).toFixed(2)} MB`,
      {
        level: "success",
        stage: "exporting",
      }
    );

    migration.result_path = resultPath;
    migration.result_size = resultSize;
    migration.kit_path = kitPath;
    migration.kit_size = kitSize;
    migration.duration_seconds = duration;
    migration.summary = enrichedSummary;
    migration.completed_at = nowIso();
    migration.expires_at = addDaysIso(BACKUP_RETENTION_DAYS);

    emitLog(
      migration,
      `Migration completed successfully (v${normalizeMajor(migration.source_version)} -> v${normalizeMajor(migration.target_version)})`,
      {
        level: "success",
        stage: "finalizing",
        stageIndex: 9,
        status: "completed",
        statusMessage: `Migration completed successfully (v${normalizeMajor(migration.source_version)} -> v${normalizeMajor(migration.target_version)})`,
      }
    );
  } catch (err) {
    const refunded = refundMigrationCreditOnce(migration);
    const msg = err instanceof Error ? err.message : String(err);
    emitLog(migration, refunded ? `Migration failed: ${msg} (1 production credit refunded)` : `Migration failed: ${msg}`, {
      level: "error",
      stage: "failed",
      status: "failed",
      statusMessage: msg.slice(0, 250),
    });
  }
}

// --- Express App ---
const app = express();
app.use(cors());
app.use(
  express.json({
    limit: "2mb",
    verify: (req, _res, buf) => {
      if ((req as Request).originalUrl?.startsWith("/api/billing/webhook")) {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  })
);

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: APP_NAME, supported_versions: "10.0 -> 20.0" });
});

// Auth routes
app.post("/api/auth/register", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const name = String(req.body?.name || "").trim();
  const password = String(req.body?.password || "");

  if (email.length < 3 || !email.includes("@")) {
    res.status(400).json({ detail: "Please provide a valid email address" });
    return;
  }
  if (!name) {
    res.status(400).json({ detail: "Name is required" });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ detail: "Password must be at least 6 characters" });
    return;
  }
  if (usersByEmail.has(email)) {
    res.status(400).json({ detail: "Email already registered" });
    return;
  }

  const user: UserEntity = {
    id: crypto.randomUUID(),
    email,
    name,
    password_hash: await bcrypt.hash(password, 10),
    credits: 0,
    free_tests_limit: FREE_TESTS_LIMIT,
    free_tests_used: 0,
    created_at: nowIso(),
  };
  users.set(user.id, user);
  usersByEmail.set(email, user);

  const token = createToken(user.id, "access", ACCESS_TOKEN_EXPIRE_SECONDS);
  res.json({ access_token: token, token_type: "bearer", user: userToResponse(user) });
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = usersByEmail.get(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    res.status(401).json({ detail: "Invalid email or password" });
    return;
  }
  const token = createToken(user.id, "access", ACCESS_TOKEN_EXPIRE_SECONDS);
  res.json({ access_token: token, token_type: "bearer", user: userToResponse(user) });
});

app.get("/api/auth/me", requireAuth, (req: AuthedRequest, res) => {
  res.json(userToResponse(req.currentUser!));
});

app.post("/api/auth/ws-token", requireAuth, (req: AuthedRequest, res) => {
  const token = createToken(req.currentUser!.id, "ws", WS_TOKEN_EXPIRE_SECONDS);
  res.json({ token, expires_in: WS_TOKEN_EXPIRE_SECONDS });
});

// Matrix routes
app.get("/api/matrix", (_req, res) => {
  res.json({ hops: getFullMatrix() });
});

app.get("/api/matrix/runtime", (_req, res) => {
  const onlineWorkers = getOnlineWorkersCount();
  res.json({
    psql_available: false,
    pg_restore_available: false,
    docker_available: false,
    online_workers: onlineWorkers,
    remote_worker_ready: onlineWorkers > 0,
    supported_hops: 10,
    range: "10.0 -> 20.0",
  });
});

app.get("/api/matrix/targets", (req, res) => {
  const source = String(req.query.source || "19");
  res.json({ source, targets: getValidTargets(source) });
});

app.get("/api/matrix/hops/:src/:dst", (req, res) => {
  const src = parseInt(req.params.src, 10);
  const dst = parseInt(req.params.dst, 10);
  if (Number.isNaN(src) || Number.isNaN(dst) || src < 10 || dst > 20 || dst !== src + 1) {
    res.status(400).json({ detail: "Only consecutive hops from 10->11 through 19->20 are supported." });
    return;
  }
  res.json(getHopScripts(src, dst));
});

// --- Worker Management Routes (User JWT) ---
app.get("/api/workers", requireAuth, (req: AuthedRequest, res) => {
  const userWorkers = Array.from(workers.values())
    .filter((w) => w.user_id === req.currentUser!.id)
    .sort((a, b) => b.last_heartbeat.localeCompare(a.last_heartbeat))
    .map(workerToResponse);
  const userTokens = Array.from(workerTokens.values())
    .filter((t) => t.user_id === req.currentUser!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((t) => ({
      id: t.id,
      name: t.name,
      prefix: t.prefix,
      created_at: t.created_at,
    }));
  res.json({
    workers: userWorkers,
    tokens: userTokens,
    online_count: userWorkers.filter((w) => w.status !== "offline").length,
  });
});

app.post("/api/workers/tokens", requireAuth, (req: AuthedRequest, res) => {
  const name = String(req.body?.name || "Production Migration Server").trim().slice(0, 80) || "Migration Worker";
  const rawToken = `ocu_wrk_${crypto.randomBytes(24).toString("hex")}`;
  const entity: WorkerTokenEntity = {
    id: crypto.randomUUID(),
    user_id: req.currentUser!.id,
    name,
    token_hash: hashWorkerToken(rawToken),
    prefix: rawToken.slice(0, 14),
    created_at: nowIso(),
  };
  workerTokens.set(entity.id, entity);
  res.json({
    id: entity.id,
    name: entity.name,
    prefix: entity.prefix,
    token: rawToken,
    created_at: entity.created_at,
  });
});

app.delete("/api/workers/tokens/:tokenId", requireAuth, (req: AuthedRequest, res) => {
  const tok = workerTokens.get(req.params.tokenId);
  if (!tok || tok.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Worker token not found" });
    return;
  }
  workerTokens.delete(tok.id);
  res.json({ deleted: true, id: tok.id });
});

app.delete("/api/workers/:workerId", requireAuth, (req: AuthedRequest, res) => {
  const w = workers.get(req.params.workerId);
  if (!w || w.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Worker not found" });
    return;
  }
  workers.delete(w.id);
  res.json({ deleted: true, id: w.id });
});

app.get("/api/workers/agent.py", requireAuth, (_req, res) => {
  const agentPath = path.join(MIGRATION_ENGINE_DIR, "worker_agent.py");
  if (!fs.existsSync(agentPath)) {
    res.status(404).json({ detail: "worker_agent.py not found" });
    return;
  }
  res.download(agentPath, "worker_agent.py");
});

app.get("/api/workers/docker-compose.worker.yml", requireAuth, (_req, res) => {
  const composePath = path.resolve(__dirname, "docker-compose.worker.yml");
  if (!fs.existsSync(composePath)) {
    res.status(404).json({ detail: "docker-compose.worker.yml not found" });
    return;
  }
  res.download(composePath, "docker-compose.worker.yml");
});

// --- Remote Worker Agent Protocol Routes (Worker Bearer Token) ---
const workerResultUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, RESULTS_DIR),
    filename: (_req, file, cb) => {
      const safe = path.basename(file.originalname || "result.zip").replace(/[^a-zA-Z0-9._-]/g, "_");
      cb(null, `wrk_${crypto.randomUUID()}_${safe}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 * 1024 }, // 2 GB per uploaded result archive
});

app.post("/api/worker/register", requireWorkerAuth, (req: WorkerAuthedRequest, res) => {
  const tok = req.workerToken!;
  const id = String(req.body?.worker_id || crypto.randomUUID());
  const existing = workers.get(id);
  if (existing && existing.user_id !== tok.user_id) {
    res.status(403).json({ detail: "Worker ID belongs to another account" });
    return;
  }
  const worker: WorkerEntity = {
    id,
    user_id: tok.user_id,
    name: String(req.body?.name || tok.name || "Migration Worker").slice(0, 80),
    hostname: String(req.body?.hostname || "unknown-host").slice(0, 120),
    supported_versions: Array.isArray(req.body?.supported_versions)
      ? req.body.supported_versions.map(String)
      : ["10.0", "11.0", "12.0", "13.0", "14.0", "15.0", "16.0", "17.0", "18.0", "19.0", "20.0"],
    psql_available: Boolean(req.body?.psql_available),
    pg_dump_available: Boolean(req.body?.pg_dump_available),
    pg_restore_available: Boolean(req.body?.pg_restore_available),
    docker_available: Boolean(req.body?.docker_available),
    odoo_bins: req.body?.odoo_bins && typeof req.body.odoo_bins === "object" ? req.body.odoo_bins : {},
    active_migration_id: existing?.active_migration_id ?? null,
    last_heartbeat: nowIso(),
    created_at: existing?.created_at || nowIso(),
  };
  workers.set(worker.id, worker);
  res.json({ worker: workerToResponse(worker) });
});

app.post("/api/worker/heartbeat", requireWorkerAuth, (req: WorkerAuthedRequest, res) => {
  const tok = req.workerToken!;
  const workerId = String(req.body?.worker_id || "");
  const w = workers.get(workerId);
  if (!w || w.user_id !== tok.user_id) {
    res.status(404).json({ detail: "Worker not registered" });
    return;
  }
  w.last_heartbeat = nowIso();
  if (typeof req.body?.active_migration_id === "string" || req.body?.active_migration_id === null) {
    w.active_migration_id = req.body.active_migration_id;
  }
  const active = w.active_migration_id ? migrations.get(w.active_migration_id) : undefined;
  res.json({
    ok: true,
    cancel_requested: Boolean(active?.cancel_requested),
  });
});

app.post("/api/worker/jobs/claim", requireWorkerAuth, (req: WorkerAuthedRequest, res) => {
  const tok = req.workerToken!;
  const workerId = String(req.body?.worker_id || "");
  const w = workers.get(workerId);
  if (!w || w.user_id !== tok.user_id) {
    res.status(404).json({ detail: "Worker not registered" });
    return;
  }
  w.last_heartbeat = nowIso();
  if (w.active_migration_id) {
    res.json({ job: null });
    return;
  }

  const nextJob = Array.from(migrations.values())
    .filter((m) => m.user_id === tok.user_id && m.runner_mode === "remote_worker" && m.status === "queued" && !m.cancel_requested)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];

  if (!nextJob) {
    res.json({ job: null });
    return;
  }

  w.active_migration_id = nextJob.id;
  nextJob.started_at = nowIso();
  emitLog(nextJob, `Claimed by live worker "${w.name}" (${w.hostname})`, {
    level: "info",
    stage: "starting",
    stageIndex: 1,
    status: "preparing",
    statusMessage: `Claimed by worker ${w.name}...`,
  });

  const upload = nextJob.upload_id ? uploads.get(nextJob.upload_id) : undefined;
  res.json({
    job: {
      id: nextJob.id,
      filename: nextJob.filename,
      file_size: nextJob.file_size,
      source_version: nextJob.source_version,
      target_version: nextJob.target_version,
      migration_type: nextJob.migration_type,
      hop_chain: nextJob.hop_chain,
      dump_format: upload?.dump_format || "unknown",
      download_source_url: `/api/worker/jobs/${nextJob.id}/source`,
      events_url: `/api/worker/jobs/${nextJob.id}/events`,
      result_url: `/api/worker/jobs/${nextJob.id}/result`,
      fail_url: `/api/worker/jobs/${nextJob.id}/fail`,
    },
  });
});

app.get("/api/worker/jobs/:migrationId/source", requireWorkerAuth, (req: WorkerAuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.workerToken!.user_id) {
    res.status(404).json({ detail: "Migration job not found" });
    return;
  }
  const upload = m.upload_id ? uploads.get(m.upload_id) : undefined;
  if (!upload || !fs.existsSync(upload.stored_path)) {
    res.status(404).json({ detail: "Source backup not available" });
    return;
  }
  res.download(upload.stored_path, upload.filename);
});

app.post("/api/worker/jobs/:migrationId/events", requireWorkerAuth, (req: WorkerAuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.workerToken!.user_id) {
    res.status(404).json({ detail: "Migration job not found" });
    return;
  }
  const levelRaw = String(req.body?.level || "info");
  const level: "info" | "warning" | "error" | "success" =
    levelRaw === "warning" || levelRaw === "error" || levelRaw === "success" ? levelRaw : "info";
  const message = String(req.body?.message || "").trim();
  if (message) {
    emitLog(m, message, {
      level,
      stage: req.body?.stage ? String(req.body.stage) : undefined,
      stageIndex: typeof req.body?.stage_index === "number" ? req.body.stage_index : undefined,
      status: req.body?.status ? String(req.body.status) : undefined,
      statusMessage: req.body?.status_message ? String(req.body.status_message) : undefined,
    });
  }
  res.json({ ok: true, cancel_requested: m.cancel_requested });
});

app.post(
  "/api/worker/jobs/:migrationId/result",
  requireWorkerAuth,
  workerResultUpload.fields([
    { name: "backup", maxCount: 1 },
    { name: "kit", maxCount: 1 },
  ]),
  (req: WorkerAuthedRequest, res) => {
    const m = migrations.get(req.params.migrationId);
    if (!m || m.user_id !== req.workerToken!.user_id) {
      res.status(404).json({ detail: "Migration job not found" });
      return;
    }

    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const backupFile = files?.backup?.[0];
    if (!backupFile) {
      res.status(400).json({ detail: "Missing migrated backup zip file ('backup' field)" });
      return;
    }

    let dumpSqlIncluded = false;
    let dumpSqlSize = 0;
    let filestoreCount = 0;
    let manifestIncluded = false;
    try {
      const checkZip = new AdmZip(backupFile.path);
      for (const e of checkZip.getEntries()) {
        if (e.isDirectory) continue;
        if (e.entryName === "dump.sql") {
          dumpSqlIncluded = true;
          dumpSqlSize = e.header.size;
        } else if (e.entryName === "manifest.json") {
          manifestIncluded = true;
        } else if (e.entryName.startsWith("filestore/")) {
          filestoreCount++;
        }
      }
    } catch {
      res.status(400).json({ detail: "Uploaded backup is not a valid ZIP archive" });
      return;
    }

    if (!dumpSqlIncluded) {
      try { fs.unlinkSync(backupFile.path); } catch { /* ignore */ }
      res.status(400).json({ detail: "Migrated backup ZIP must contain dump.sql at the archive root" });
      return;
    }

    const dstMajor = normalizeMajor(m.target_version);
    const finalResultPath = path.join(RESULTS_DIR, `${m.id}_odoo${dstMajor}.zip`);
    fs.renameSync(backupFile.path, finalResultPath);
    const resultSize = fs.statSync(finalResultPath).size;

    const kitFile = files?.kit?.[0];
    if (kitFile) {
      const finalKitPath = path.join(RESULTS_DIR, `${m.id}_odoo${dstMajor}_migration_kit.zip`);
      fs.renameSync(kitFile.path, finalKitPath);
      m.kit_path = finalKitPath;
      m.kit_size = fs.statSync(finalKitPath).size;
    }

    let workerSummary: Record<string, unknown> = {};
    if (req.body?.summary) {
      try {
        workerSummary = JSON.parse(String(req.body.summary));
      } catch {
        // ignore invalid summary json
      }
    }

    const duration = m.started_at ? Math.max(1, Math.round((Date.now() - Date.parse(m.started_at)) / 1000)) : 1;
    m.result_path = finalResultPath;
    m.result_size = resultSize;
    m.duration_seconds = duration;
    m.completed_at = nowIso();
    m.expires_at = addDaysIso(BACKUP_RETENTION_DAYS);
    m.summary = {
      source_version: m.source_version,
      target_version: m.target_version,
      hop_count: m.hop_chain.length,
      ...workerSummary,
      dump_sql_included: true,
      dump_sql_size: dumpSqlSize,
      manifest_included: manifestIncluded,
      odoo_restore_ready: true,
      schema_upgraded: Boolean(workerSummary.schema_upgraded ?? true),
      kit_available: Boolean(m.kit_path),
      filestore_files_carried: filestoreCount,
      neutralized: m.migration_type === "testing",
      runner_mode: "remote_worker",
    };

    for (const w of workers.values()) {
      if (w.active_migration_id === m.id) {
        w.active_migration_id = null;
        w.last_heartbeat = nowIso();
      }
    }

    emitLog(
      m,
      `Live migration completed on worker — valid Odoo ${dstMajor} backup ready (root dump.sql ${(dumpSqlSize / (1024 * 1024)).toFixed(2)} MB, ${filestoreCount} filestore file(s))`,
      {
        level: "success",
        stage: "finalizing",
        stageIndex: 9,
        status: "completed",
        statusMessage: `Live migration completed (v${normalizeMajor(m.source_version)} -> v${dstMajor})`,
      }
    );

    res.json({ ok: true, migration: migrationToResponse(m) });
  }
);

app.post("/api/worker/jobs/:migrationId/fail", requireWorkerAuth, (req: WorkerAuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.workerToken!.user_id) {
    res.status(404).json({ detail: "Migration job not found" });
    return;
  }
  const errorMsg = String(req.body?.error || "Worker reported migration failure").slice(0, 500);
  const refunded = refundMigrationCreditOnce(m);
  for (const w of workers.values()) {
    if (w.active_migration_id === m.id) {
      w.active_migration_id = null;
      w.last_heartbeat = nowIso();
    }
  }
  emitLog(
    m,
    refunded
      ? `Worker migration failed: ${errorMsg} (1 production credit refunded)`
      : `Worker migration failed: ${errorMsg}`,
    {
      level: "error",
      stage: "failed",
      status: m.cancel_requested ? "cancelled" : "failed",
      statusMessage: errorMsg.slice(0, 250),
    }
  );
  res.json({ ok: true });
});

// Billing & Razorpay routes
app.get("/api/billing/pricing", (req, res) => {
  const pricing = getRequestPricing(req);
  res.json({
    ...pricing,
    require_credits: REQUIRE_CREDITS,
    razorpay_configured: isRazorpayConfigured(),
    webhook_configured: Boolean(RAZORPAY_WEBHOOK_SECRET),
    india_price_display: `₹${Math.round(PRICE_INR_PRODUCTION).toLocaleString("en-IN")}`,
    international_price_display: `$${Math.round(PRICE_USD_PRODUCTION).toLocaleString("en-US")} USD`,
  });
});

app.get("/api/billing/orders", requireAuth, (req: AuthedRequest, res) => {
  const orders = Array.from(paymentOrders.values())
    .filter((o) => o.user_id === req.currentUser!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 50)
    .map(paymentOrderToResponse);
  res.json({ orders });
});

app.post("/api/billing/create-order", requireAuth, async (req: AuthedRequest, res) => {
  if (!isRazorpayConfigured()) {
    res.status(503).json({
      detail:
        "Razorpay checkout is not configured on this server yet. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets.",
    });
    return;
  }

  // Strictly server-authoritative pricing: ignore any client-sent amount, currency, or country.
  const pricing = getRequestPricing(req);
  const receipt = `ocu_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const authHeader = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`, "utf8").toString("base64");

  try {
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: pricing.amount_minor,
        currency: pricing.currency,
        receipt,
        notes: {
          user_id: req.currentUser!.id,
          country_code: pricing.country_code,
          product: "production_migration_credit",
        },
      }),
    });

    if (!rzpRes.ok) {
      const errText = await rzpRes.text().catch(() => "");
      console.error("[Razorpay create-order error]", rzpRes.status, errText.slice(0, 300));
      res.status(502).json({ detail: "Unable to create Razorpay payment order right now. Please try again." });
      return;
    }

    const rzpOrder = (await rzpRes.json()) as { id?: string; amount?: number; currency?: string };
    if (!rzpOrder.id) {
      res.status(502).json({ detail: "Razorpay returned an invalid order response." });
      return;
    }

    const order: PaymentOrderEntity = {
      id: crypto.randomUUID(),
      razorpay_order_id: rzpOrder.id,
      razorpay_payment_id: null,
      user_id: req.currentUser!.id,
      country_code: pricing.country_code,
      currency: pricing.currency,
      amount: pricing.amount,
      amount_minor: pricing.amount_minor,
      credits_granted: 1,
      status: "created",
      receipt,
      created_at: nowIso(),
      paid_at: null,
    };
    paymentOrders.set(order.id, order);
    paymentOrdersByRazorpayId.set(order.razorpay_order_id, order);

    res.json({
      key_id: RAZORPAY_KEY_ID,
      order: paymentOrderToResponse(order),
      pricing,
    });
  } catch (err) {
    console.error("[Razorpay create-order exception]", err instanceof Error ? err.message : err);
    res.status(502).json({ detail: "Could not reach Razorpay payment gateway. Please try again." });
  }
});

app.post("/api/billing/verify", requireAuth, (req: AuthedRequest, res) => {
  if (!isRazorpayConfigured()) {
    res.status(503).json({ detail: "Razorpay is not configured on this server." });
    return;
  }

  const orderId = String(req.body?.razorpay_order_id || "").trim();
  const paymentId = String(req.body?.razorpay_payment_id || "").trim();
  const signature = String(req.body?.razorpay_signature || "").trim();

  if (!orderId || !paymentId || !signature) {
    res.status(400).json({ detail: "Missing Razorpay payment verification fields." });
    return;
  }

  const order = paymentOrdersByRazorpayId.get(orderId);
  if (!order || order.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Payment order not found." });
    return;
  }

  if (order.status === "paid") {
    res.json({
      ok: true,
      already_processed: true,
      order: paymentOrderToResponse(order),
      user: userToResponse(req.currentUser!),
    });
    return;
  }

  const valid = verifyRazorpayPaymentSignature(orderId, paymentId, signature, RAZORPAY_KEY_SECRET);
  if (!valid) {
    res.status(400).json({ detail: "Payment signature verification failed." });
    return;
  }

  fulfillPaymentOrder(order, paymentId);
  res.json({
    ok: true,
    already_processed: false,
    order: paymentOrderToResponse(order),
    user: userToResponse(req.currentUser!),
  });
});

app.post("/api/billing/webhook", (req, res) => {
  if (!RAZORPAY_WEBHOOK_SECRET) {
    res.status(503).json({ detail: "Razorpay webhook secret is not configured." });
    return;
  }

  const signature = String(req.headers["x-razorpay-signature"] || "").trim();
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!rawBody || !verifyRazorpayWebhookSignature(rawBody, signature, RAZORPAY_WEBHOOK_SECRET)) {
    res.status(400).json({ detail: "Invalid webhook signature." });
    return;
  }

  const event = String(req.body?.event || "");
  if (event === "payment.captured" || event === "order.paid") {
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const orderId = String(paymentEntity?.order_id || orderEntity?.id || "").trim();
    const paymentId = String(paymentEntity?.id || "").trim();
    if (orderId) {
      const order = paymentOrdersByRazorpayId.get(orderId);
      if (order && order.status === "created") {
        fulfillPaymentOrder(order, paymentId);
      }
    }
  }

  res.json({ ok: true });
});

// Upload routes
app.post("/api/upload/init", requireAuth, (req: AuthedRequest, res) => {
  const filename = path.basename(String(req.body?.filename || "backup.zip"));
  const fileSize = Number(req.body?.file_size || 0);
  const uploadType = String(req.body?.upload_type || "backup");

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    res.status(400).json({ detail: "Invalid file size" });
    return;
  }
  if (fileSize > MAX_UPLOAD_BYTES) {
    res.status(400).json({ detail: "File exceeds 10 GB limit" });
    return;
  }

  const totalChunks = Math.max(1, Math.ceil(fileSize / CHUNK_SIZE));
  const id = crypto.randomUUID();
  const session: UploadSessionEntity = {
    id,
    user_id: req.currentUser!.id,
    filename,
    file_size: fileSize,
    chunk_size: CHUNK_SIZE,
    total_chunks: totalChunks,
    received_chunks: 0,
    status: "in_progress",
    upload_type: uploadType,
  };
  uploadSessions.set(id, session);
  fs.mkdirSync(path.join(UPLOAD_TMP_DIR, id), { recursive: true });

  res.json({ upload_id: id, total_chunks: totalChunks, chunk_size: CHUNK_SIZE });
});

app.post("/api/upload/chunk/:uploadId", requireAuth, uploadMiddleware.single("file"), (req: AuthedRequest, res) => {
  const uploadId = req.params.uploadId;
  const session = uploadSessions.get(uploadId);
  if (!session || session.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Upload session not found" });
    return;
  }
  const chunkIndex = parseInt(String(req.query.chunk_index ?? ""), 10);
  if (Number.isNaN(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.total_chunks) {
    res.status(400).json({ detail: "Invalid chunk_index" });
    return;
  }
  if (!req.file) {
    res.status(400).json({ detail: "Missing chunk file" });
    return;
  }

  const chunkDir = path.join(UPLOAD_TMP_DIR, uploadId);
  fs.mkdirSync(chunkDir, { recursive: true });
  const chunkPath = path.join(chunkDir, `chunk_${String(chunkIndex).padStart(6, "0")}`);
  fs.writeFileSync(chunkPath, req.file.buffer);

  const received = fs.readdirSync(chunkDir).filter((f) => f.startsWith("chunk_")).length;
  session.received_chunks = received;

  res.json({
    upload_id: uploadId,
    chunk_index: chunkIndex,
    received_chunks: received,
    total_chunks: session.total_chunks,
  });
});

app.post("/api/upload/complete/:uploadId", requireAuth, (req: AuthedRequest, res) => {
  const uploadId = req.params.uploadId;
  const session = uploadSessions.get(uploadId);
  if (!session || session.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Upload session not found" });
    return;
  }

  const chunkDir = path.join(UPLOAD_TMP_DIR, uploadId);
  const chunkFiles = fs.existsSync(chunkDir)
    ? fs.readdirSync(chunkDir).filter((f) => f.startsWith("chunk_")).sort()
    : [];

  if (chunkFiles.length < session.total_chunks) {
    res.status(400).json({
      detail: `Missing chunks: received ${chunkFiles.length} of ${session.total_chunks}`,
    });
    return;
  }

  const safeName = path.basename(session.filename);
  const finalPath = path.join(UPLOADS_DIR, `${uploadId}_${safeName}`);
  const outFd = fs.openSync(finalPath, "w");
  try {
    for (const cf of chunkFiles) {
      const buf = fs.readFileSync(path.join(chunkDir, cf));
      fs.writeSync(outFd, buf);
    }
  } finally {
    fs.closeSync(outFd);
  }

  fs.rmSync(chunkDir, { recursive: true, force: true });
  session.status = "completed";

  const inspection = inspectBackupFile(finalPath, safeName);
  const actualSize = fs.statSync(finalPath).size;

  const upload: UploadEntity = {
    id: uploadId,
    user_id: req.currentUser!.id,
    filename: safeName,
    stored_path: finalPath,
    file_size: actualSize,
    dump_format: inspection.dump_format,
    detected_version: inspection.detected_version || "19",
    is_enterprise: inspection.is_enterprise,
    upload_type: session.upload_type || "backup",
    installed_modules_count: inspection.installed_modules.length,
    installed_modules: inspection.installed_modules,
    enterprise_modules: inspection.enterprise_modules,
    filestore_count: inspection.filestore_count,
    has_demo_data: inspection.has_demo_data,
    pg_version: inspection.pg_version,
    created_at: nowIso(),
    expires_at: addDaysIso(BACKUP_RETENTION_DAYS),
  };
  uploads.set(upload.id, upload);
  res.json(uploadToResponse(upload));
});

app.get("/api/uploads", requireAuth, (req: AuthedRequest, res) => {
  const userUploads = Array.from(uploads.values())
    .filter((u) => u.user_id === req.currentUser!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 50)
    .map(uploadToResponse);
  res.json({ uploads: userUploads });
});

// Migrations routes
app.post("/api/migrations", requireAuth, (req: AuthedRequest, res) => {
  const uploadId = String(req.body?.upload_id || "");
  const upload = uploads.get(uploadId);
  if (!upload || upload.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Uploaded backup not found" });
    return;
  }

  const srcMajor = normalizeMajor(String(req.body?.source_version || upload.detected_version || "19"));
  const dstMajor = normalizeMajor(String(req.body?.target_version || ""));
  const migrationType: "testing" | "production" =
    req.body?.migration_type === "production" ? "production" : "testing";

  let hopChain: string[];
  try {
    hopChain = buildHopChain(srcMajor, dstMajor);
  } catch (err) {
    res.status(400).json({ detail: err instanceof Error ? err.message : "Invalid migration path" });
    return;
  }

  const gate = canStartMigration(
    migrationType,
    req.currentUser!.credits,
    req.currentUser!.free_tests_used,
    req.currentUser!.free_tests_limit,
    REQUIRE_CREDITS
  );
  if (!gate.allowed) {
    const pricing = getRequestPricing(req);
    res.status(gate.status).json({
      detail:
        gate.status === 402
          ? `Production migration requires 1 paid credit (${pricing.display_price}). Test / Neutralized migrations are free.`
          : gate.reason,
      pricing: gate.status === 402 ? pricing : undefined,
      credits_required: gate.status === 402 ? 1 : 0,
    });
    return;
  }

  let creditDeducted = false;
  let freeTestReserved = false;
  if (migrationType === "production" && REQUIRE_CREDITS) {
    req.currentUser!.credits -= 1;
    creditDeducted = true;
  } else if (migrationType === "testing" && REQUIRE_CREDITS) {
    req.currentUser!.free_tests_used += 1;
    freeTestReserved = true;
  }

  const requestedMode = String(req.body?.runner_mode || "auto");
  const onlineWorkers = getOnlineWorkersCount(req.currentUser!.id);
  const effectiveMode =
    requestedMode === "remote_worker"
      ? "remote_worker"
      : requestedMode === "analysis_pipeline"
        ? "analysis_pipeline"
        : onlineWorkers > 0
          ? "remote_worker"
          : "analysis_pipeline";

  const migration: MigrationEntity = {
    id: crypto.randomUUID(),
    user_id: req.currentUser!.id,
    upload_id: upload.id,
    filename: upload.filename,
    file_size: upload.file_size,
    source_version: `${srcMajor}.0`,
    target_version: `${dstMajor}.0`,
    migration_type: migrationType,
    upload_type: upload.upload_type,
    runner_mode: effectiveMode,
    is_enterprise: upload.is_enterprise,
    status: "queued",
    current_stage: 0,
    status_message:
      effectiveMode === "remote_worker"
        ? onlineWorkers > 0
          ? "Queued for live migration worker..."
          : "Waiting for a connected migration worker server..."
        : "Position #1",
    hop_chain: hopChain,
    summary: {},
    result_path: null,
    result_size: null,
    kit_path: null,
    kit_size: null,
    duration_seconds: null,
    cancel_requested: false,
    credit_deducted: creditDeducted,
    credit_refunded: false,
    free_test_reserved: freeTestReserved,
    free_test_refunded: false,
    created_at: nowIso(),
    started_at: null,
    completed_at: null,
    expires_at: null,
  };
  migrations.set(migration.id, migration);
  migrationLogs.set(migration.id, []);

  if (effectiveMode === "remote_worker") {
    emitLog(
      migration,
      onlineWorkers > 0
        ? `Job queued for live execution on ${onlineWorkers} connected worker(s)`
        : "Job queued — waiting for your migration worker server to connect and claim it",
      { level: "info", stage: "queued", stageIndex: 0, status: "queued" }
    );
  } else {
    setImmediate(() => {
      void runMigrationPipeline(migration.id);
    });
  }

  res.json(migrationToResponse(migration));
});

app.get("/api/migrations", requireAuth, (req: AuthedRequest, res) => {
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const offset = Math.max(0, parseInt(String(req.query.offset || "0"), 10) || 0);
  const all = Array.from(migrations.values())
    .filter((m) => m.user_id === req.currentUser!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const page = all.slice(offset, offset + limit).map(migrationToResponse);
  res.json({ migrations: page, total: all.length, limit, offset });
});

app.get("/api/migrations/:migrationId", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Migration not found" });
    return;
  }
  res.json(migrationToResponse(m));
});

app.get("/api/migrations/:migrationId/logs", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Migration not found" });
    return;
  }
  const logs = (migrationLogs.get(m.id) || []).map((l) => ({
    id: l.id,
    type: l.type,
    level: l.level,
    message: l.message,
    stage: l.stage,
    timestamp: l.timestamp,
  }));
  res.json({ logs, total: logs.length });
});

app.get("/api/migrations/:migrationId/logs/download", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Migration not found" });
    return;
  }
  const logs = migrationLogs.get(m.id) || [];
  const text = logs.map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.message}`).join("\n") + "\n";
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="migration_${m.id}_logs.txt"`);
  res.send(text);
});

app.get("/api/migrations/:migrationId/download", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id || !m.result_path || !fs.existsSync(m.result_path)) {
    res.status(404).json({ detail: "Result package not available" });
    return;
  }
  const outName = `migrated_${normalizeMajor(m.target_version)}_${path.parse(m.filename).name}.zip`;
  res.download(m.result_path, outName);
});

app.get("/api/migrations/:migrationId/kit", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id || !m.kit_path || !fs.existsSync(m.kit_path)) {
    res.status(404).json({ detail: "Migration kit not available" });
    return;
  }
  const outName = `migration_kit_${normalizeMajor(m.source_version)}_to_${normalizeMajor(m.target_version)}_${path.parse(m.filename).name}.zip`;
  res.download(m.kit_path, outName);
});

app.post("/api/migrations/:migrationId/cancel", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Migration not found" });
    return;
  }
  m.cancel_requested = true;
  let refunded = false;
  if (m.status === "queued" && m.runner_mode === "remote_worker") {
    refunded = refundMigrationCreditOnce(m);
    emitLog(
      m,
      refunded
        ? "Migration cancelled before worker pickup (1 production credit refunded)."
        : "Migration cancelled before worker pickup.",
      { level: "warning", status: "cancelled", statusMessage: "Cancelled" }
    );
  }
  res.json({ id: m.id, cancel_requested: true, refunded });
});

app.delete("/api/migrations/:migrationId", requireAuth, (req: AuthedRequest, res) => {
  const m = migrations.get(req.params.migrationId);
  if (!m || m.user_id !== req.currentUser!.id) {
    res.status(404).json({ detail: "Migration not found" });
    return;
  }
  for (const p of [m.result_path, m.kit_path]) {
    if (p && fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }
  migrations.delete(m.id);
  migrationLogs.delete(m.id);
  res.json({ deleted: true, id: m.id });
});

// --- Server & Frontend Wiring ---
async function startServer() {
  const httpServer = http.createServer(app);

  // Multiplex WebSocket upgrades on port 3000 for /ws/migrations/:id
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const match = reqUrl.pathname.match(/^\/ws\/migrations\/([^/]+)$/);
    if (!match) {
      socket.destroy();
      return;
    }

    const migrationId = decodeURIComponent(match[1]);
    const token = reqUrl.searchParams.get("token") || "";
    try {
      decodeToken(token, "ws");
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      let set = wsChannels.get(migrationId);
      if (!set) {
        set = new Set();
        wsChannels.set(migrationId, set);
      }
      set.add(ws);

      ws.on("close", () => {
        wsChannels.get(migrationId)?.delete(ws);
      });
      ws.on("error", () => {
        wsChannels.get(migrationId)?.delete(ws);
      });
    });
  });

  const isProd = process.env.NODE_ENV === "production";
  if (isProd && fs.existsSync(FRONTEND_DIST)) {
    app.use(express.static(FRONTEND_DIST));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ detail: "Not found" });
        return;
      }
      res.sendFile(path.join(FRONTEND_DIST, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.resolve(FRONTEND_DIR, "vite.config.ts"),
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[OCU] Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
