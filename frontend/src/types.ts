export interface User {
  id: string;
  email: string;
  name: string;
  credits: number;
  free_tests_limit: number;
  free_tests_used: number;
  free_tests_remaining: number;
  created_at: string;
}

export interface UploadRecord {
  id: string;
  filename: string;
  file_size: number;
  dump_format: string;
  detected_version: string | null;
  is_enterprise: boolean;
  upload_type: string;
  installed_modules_count: number;
  enterprise_modules: string[];
  filestore_count: number;
  created_at: string;
  expires_at: string | null;
}

export interface MigrationRecord {
  id: string;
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
  result_available: boolean;
  result_size: number | null;
  kit_available?: boolean;
  kit_size?: number | null;
  duration_seconds: number | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string | null;
}

export interface MigrationLogItem {
  id: number;
  type: string;
  level: "info" | "warning" | "error" | "success";
  message: string;
  stage: string | null;
  stage_index?: number;
  status?: string;
  status_message?: string;
  timestamp: string;
}

export interface HopManifest {
  hop: string;
  source_version: string;
  target_version: string;
  status: string;
  engine: string;
  hand_written_steps: number;
  removed_modules: string[];
  pre_startup_sql: string[];
  notes: string;
  runtime: { python?: string; postgres?: string; openupgrade?: string };
  source_runtime: { python?: string; postgres?: string; openupgrade?: string };
  has_scripts: {
    pre_startup_sql: boolean;
    pre_migration: boolean;
    post_migration: boolean;
    end_migration: boolean;
  };
}
