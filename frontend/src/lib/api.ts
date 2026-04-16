import type {
  AppConfig,
  DeviceLogResponse,
  ScanJobStatus,
  ScanResult,
  SoftwareCheckResponse,
  SystemInfo,
} from "../types";

async function getBaseUrl() {
  if (window.securityCheckDesktop) {
    const runtime = await window.securityCheckDesktop.getRuntime();
    return runtime.backendUrl;
  }
  return "http://127.0.0.1:8765";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = await getBaseUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    headers: {
      "Content-Type": "application/json",
    },
    ...init,
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  getConfig() {
    return request<AppConfig>("/config");
  },
  saveConfig(payload: AppConfig) {
    return request<AppConfig>("/config", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  getSystemInfo() {
    return request<SystemInfo>("/system/info");
  },
  getDeviceLog() {
    return request<DeviceLogResponse>("/system/device-log");
  },
  checkSoftware(payload: Pick<AppConfig, "software_whitelist">) {
    return request<SoftwareCheckResponse>("/software/check", {
      method: "POST",
      body: JSON.stringify({ software_list: payload.software_whitelist }),
    });
  },
  startScan(payload: AppConfig["scan"]) {
    return request<{ job_id: string }>("/scan/start", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getScanStatus(jobId: string) {
    return request<ScanJobStatus>(`/scan/status/${jobId}`);
  },
  getScanResult(jobId: string) {
    return request<ScanResult>(`/scan/result/${jobId}`);
  },
};
