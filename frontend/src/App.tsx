import { useEffect, useState } from "react";
import { api } from "./lib/api";
import type {
  AppConfig,
  DeviceLogResponse,
  ScanJobStatus,
  ScanResult,
  SoftwareCheckResponse,
  SystemInfo,
} from "./types";

const defaultConfig: AppConfig = {
  software_whitelist: [],
  scan: {
    paths: [],
    exclude: [],
    file_types: ["txt", "docx"],
    keywords: [],
    max_file_size_mb: 50,
  },
};

export function App() {
  const [config, setConfig] = useState<AppConfig>(defaultConfig);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [deviceLog, setDeviceLog] = useState<DeviceLogResponse["items"]>([]);
  const [softwareResults, setSoftwareResults] = useState<SoftwareCheckResponse["results"]>([]);
  const [scanStatus, setScanStatus] = useState<ScanJobStatus | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [statusLine, setStatusLine] = useState("准备就绪，等待载入本地配置。");
  const [isSaving, setIsSaving] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const [configResponse, infoResponse, devicesResponse] = await Promise.all([
          api.getConfig(),
          api.getSystemInfo(),
          api.getDeviceLog(),
        ]);
        if (cancelled) {
          return;
        }
        setConfig(configResponse);
        setSystemInfo(infoResponse);
        setDeviceLog(devicesResponse.items);
        setStatusLine("本地配置、系统信息与外设日志已完成加载。");
      } catch (error) {
        if (!cancelled) {
          setStatusLine(`初始化失败：${toMessage(error)}`);
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!jobId) {
      return;
    }

    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const status = await api.getScanStatus(jobId);
        if (cancelled) {
          return;
        }
        setScanStatus(status);
        setStatusLine(`扫描状态：${status.status}，已扫描 ${status.summary.scanned_files} 个文件。`);
        if (status.status === "completed") {
          window.clearInterval(timer);
          const result = await api.getScanResult(jobId);
          if (!cancelled) {
            setScanResult(result);
            setIsScanning(false);
            setStatusLine(`扫描完成，共命中 ${result.summary.matched_files} 个文件。`);
          }
        }
      } catch (error) {
        if (!cancelled) {
          setStatusLine(`扫描轮询失败：${toMessage(error)}`);
          setIsScanning(false);
        }
        window.clearInterval(timer);
      }
    }, 900);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [jobId]);

  async function handleSaveConfig() {
    setIsSaving(true);
    try {
      const saved = await api.saveConfig(config);
      setConfig(saved);
      setStatusLine("配置已保存到本地 data/config.json。");
    } catch (error) {
      setStatusLine(`保存配置失败：${toMessage(error)}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCheckSoftware() {
    setIsChecking(true);
    try {
      const response = await api.checkSoftware({
        software_whitelist: config.software_whitelist,
      });
      setSoftwareResults(response.results);
      setStatusLine(`软件检查完成，返回 ${response.results.length} 条记录。`);
    } catch (error) {
      setStatusLine(`软件检查失败：${toMessage(error)}`);
    } finally {
      setIsChecking(false);
    }
  }

  async function handleStartScan() {
    setIsScanning(true);
    setScanResult(null);
    try {
      const response = await api.startScan(config.scan);
      setJobId(response.job_id);
      setScanStatus({
        job_id: response.job_id,
        status: "pending",
        summary: {
          total_files: 0,
          scanned_files: 0,
          skipped_files: 0,
          matched_files: 0,
        },
      });
      setStatusLine("扫描任务已提交，正在轮询本地后端。");
    } catch (error) {
      setIsScanning(false);
      setStatusLine(`启动扫描失败：${toMessage(error)}`);
    }
  }

  function updateScanField<K extends keyof AppConfig["scan"]>(field: K, value: AppConfig["scan"][K]) {
    setConfig((current) => ({
      ...current,
      scan: {
        ...current.scan,
        [field]: value,
      },
    }));
  }

  function updateSoftwareText(value: string) {
    const software = value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, expectedVersion] = line.split(",").map((part) => part.trim());
        return {
          name,
          expected_version: expectedVersion || undefined,
        };
      });

    setConfig((current) => ({
      ...current,
      software_whitelist: software,
    }));
  }

  return (
    <div className="shell">
      <aside className="hero">
        <div className="hero__badge">SecurityCheck Desktop</div>
        <h1>本地安全检查工作台</h1>
        <p>
          用 Electron 承载界面，用 FastAPI 处理本地扫描。配置、结果和状态都留在本机，方便后续打包成独立桌面应用。
        </p>
        <div className="hero__status">
          <span className="hero__dot" />
          <span>{statusLine}</span>
        </div>
        <div className="metric-grid">
          <MetricCard label="系统平台" value={systemInfo?.platform || "未连接"} />
          <MetricCard label="主机名" value={systemInfo?.hostname || "未读取"} />
          <MetricCard label="最新任务" value={scanStatus?.status || "idle"} />
          <MetricCard label="命中文件" value={String(scanResult?.summary.matched_files || 0)} />
        </div>
      </aside>

      <main className="workspace">
        <section className="panel panel--wide">
          <div className="panel__head">
            <div>
              <p className="eyebrow">Configuration</p>
              <h2>扫描与白名单配置</h2>
            </div>
            <button className="button button--primary" onClick={handleSaveConfig} disabled={isSaving}>
              {isSaving ? "保存中..." : "保存配置"}
            </button>
          </div>

          <div className="form-grid">
            <Field
              label="扫描目录"
              hint="每行一个目录"
              value={config.scan.paths.join("\n")}
              onChange={(value) => updateScanField("paths", splitLines(value))}
            />
            <Field
              label="排除目录"
              hint="每行一个目录"
              value={config.scan.exclude.join("\n")}
              onChange={(value) => updateScanField("exclude", splitLines(value))}
            />
            <Field
              label="关键词"
              hint="每行一个关键词"
              value={config.scan.keywords.join("\n")}
              onChange={(value) => updateScanField("keywords", splitLines(value))}
            />
            <Field
              label="允许文件类型"
              hint="如 txt、docx"
              value={config.scan.file_types.join("\n")}
              onChange={(value) => updateScanField("file_types", splitLines(value))}
            />
          </div>

          <div className="form-grid form-grid--compact">
            <label className="input-group">
              <span>最大文件大小（MB）</span>
              <input
                type="number"
                min={1}
                value={config.scan.max_file_size_mb}
                onChange={(event) => updateScanField("max_file_size_mb", Number(event.target.value))}
              />
            </label>
            <label className="input-group input-group--span">
              <span>软件白名单</span>
              <textarea
                rows={5}
                value={config.software_whitelist.map((item) => [item.name, item.expected_version].filter(Boolean).join(", ")).join("\n")}
                onChange={(event) => updateSoftwareText(event.target.value)}
                placeholder={"Office, 2024\nChrome, 123.0.0"}
              />
            </label>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="eyebrow">System</p>
              <h2>系统与外设</h2>
            </div>
          </div>
          <dl className="info-list">
            <InfoRow label="IP" value={systemInfo?.ip || "未读取"} />
            <InfoRow label="MAC" value={systemInfo?.mac || "未读取"} />
            <InfoRow label="系统版本" value={systemInfo?.release || "未读取"} />
            <InfoRow label="安装时间" value={systemInfo?.os_install_time || "Windows 环境待补完"} />
            <InfoRow label="磁盘序列号" value={systemInfo?.disk_serial_number || "Windows 环境待补完"} />
          </dl>
          <div className="timeline">
            <div className="timeline__title">USB 历史</div>
            {deviceLog.length === 0 ? (
              <div className="timeline__empty">当前环境没有可展示的设备日志，Linux 下会走兼容兜底。</div>
            ) : (
              deviceLog.map((item, index) => <pre key={index}>{JSON.stringify(item, null, 2)}</pre>)
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="eyebrow">Compliance</p>
              <h2>软件白名单检查</h2>
            </div>
            <button className="button" onClick={handleCheckSoftware} disabled={isChecking}>
              {isChecking ? "检查中..." : "执行检查"}
            </button>
          </div>
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>软件</th>
                  <th>已安装</th>
                  <th>版本</th>
                  <th>合规</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                {softwareResults.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="table-empty">
                      还没有检查结果，先保存配置或直接执行一次检查。
                    </td>
                  </tr>
                ) : (
                  softwareResults.map((item) => (
                    <tr key={item.name}>
                      <td>{item.name}</td>
                      <td>{item.installed ? "是" : "否"}</td>
                      <td>{item.version || "-"}</td>
                      <td>
                        <span className={item.compliant ? "pill pill--good" : "pill pill--warn"}>
                          {item.compliant ? "合规" : "异常"}
                        </span>
                      </td>
                      <td>{item.message || "-"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel panel--wide">
          <div className="panel__head">
            <div>
              <p className="eyebrow">Scanning</p>
              <h2>文件涉密扫描</h2>
            </div>
            <button className="button button--primary" onClick={handleStartScan} disabled={isScanning}>
              {isScanning ? "扫描中..." : "启动扫描"}
            </button>
          </div>

          <div className="scan-strip">
            <div className="scan-strip__bar">
              <div
                className="scan-strip__fill"
                style={{
                  width: `${progressRatio(scanStatus)}%`,
                }}
              />
            </div>
            <div className="scan-strip__meta">
              <span>总文件 {scanStatus?.summary.total_files || 0}</span>
              <span>已扫描 {scanStatus?.summary.scanned_files || 0}</span>
              <span>已跳过 {scanStatus?.summary.skipped_files || 0}</span>
              <span>命中 {scanStatus?.summary.matched_files || 0}</span>
            </div>
          </div>

          <div className="results-grid">
            <div className="result-card">
              <h3>命中列表</h3>
              {scanResult?.matches.length ? (
                <div className="result-list">
                  {scanResult.matches.map((item) => (
                    <article key={item.file_path} className="result-item">
                      <header>
                        <strong>{item.file_path}</strong>
                        <span>{item.file_type}</span>
                      </header>
                      <p>{item.keywords.join(", ")}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-box">暂无命中结果。</div>
              )}
            </div>

            <div className="result-card">
              <h3>异常与跳过</h3>
              <div className="result-list">
                {scanResult?.errors.map((item) => (
                  <article key={`${item.file_path}-${item.error}`} className="result-item result-item--error">
                    <header>
                      <strong>{item.file_path || "作业级错误"}</strong>
                    </header>
                    <p>{item.error}</p>
                  </article>
                ))}
                {scanResult?.skipped.map((item) => (
                  <article key={item} className="result-item result-item--muted">
                    <header>
                      <strong>{item}</strong>
                    </header>
                    <p>已跳过，可能是文件类型不匹配或超过大小限制。</p>
                  </article>
                ))}
                {!scanResult?.errors.length && !scanResult?.skipped.length ? (
                  <div className="empty-box">暂无异常或跳过项。</div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function Field(props: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="input-group">
      <span>{props.label}</span>
      <textarea rows={6} value={props.value} onChange={(event) => props.onChange(event.target.value)} />
      <small>{props.hint}</small>
    </label>
  );
}

function MetricCard(props: { label: string; value: string }) {
  return (
    <div className="metric-card">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </div>
  );
}

function InfoRow(props: { label: string; value: string }) {
  return (
    <>
      <dt>{props.label}</dt>
      <dd>{props.value}</dd>
    </>
  );
}

function splitLines(value: string) {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function progressRatio(status: ScanJobStatus | null) {
  if (!status || status.summary.total_files === 0) {
    return 4;
  }
  return Math.max(
    4,
    Math.min(100, ((status.summary.scanned_files + status.summary.skipped_files) / status.summary.total_files) * 100),
  );
}

function toMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
