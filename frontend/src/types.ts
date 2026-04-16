export type SoftwareRule = {
  name: string;
  expected_version?: string;
  expected_config?: Record<string, string>;
};

export type AppConfig = {
  software_whitelist: SoftwareRule[];
  scan: {
    paths: string[];
    exclude: string[];
    file_types: string[];
    keywords: string[];
    max_file_size_mb: number;
  };
};

export type SystemInfo = {
  platform?: string;
  hostname?: string;
  ip?: string | null;
  mac?: string | null;
  os_install_time?: string | null;
  disk_serial_number?: string | null;
  machine?: string | null;
  release?: string | null;
  user?: string | null;
};

export type DeviceLogResponse = {
  items: Array<Record<string, string>>;
};

export type SoftwareCheckResult = {
  name: string;
  installed: boolean;
  version?: string | null;
  compliant: boolean;
  config_ok?: boolean | null;
  message?: string | null;
};

export type SoftwareCheckResponse = {
  results: SoftwareCheckResult[];
};

export type ScanJobStatus = {
  job_id: string;
  status: string;
  summary: {
    total_files: number;
    scanned_files: number;
    skipped_files: number;
    matched_files: number;
  };
};

export type ScanResult = ScanJobStatus & {
  matches: Array<{
    file_path: string;
    file_type: string;
    keywords: string[];
  }>;
  errors: Array<{
    file_path: string;
    error: string;
  }>;
  skipped: string[];
};

declare global {
  interface Window {
    securityCheckDesktop?: {
      getRuntime: () => Promise<{
        backendUrl: string;
        isDev: boolean;
        platform: string;
      }>;
    };
  }
}
