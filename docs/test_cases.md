# 测试用例设计

本文先覆盖 `design.md` 的 MVP 与关键非功能需求，Windows 专属能力在 Linux 环境下只验证接口契约和兜底行为，不做平台调试。

## 一、范围

- 后端 API：`/system/info`、`/system/device-log`、`/software/check`
- 配置管理：`/config` 读写与结构校验
- 文件扫描：`/scan/start`、`/scan/status/{job_id}`、`/scan/result/{job_id}`
- 数据落盘：`data/config.json` 与 `data/results/*.json`

## 二、测试策略

- 单元测试：解析器、配置仓库、软件合规判断、扫描服务
- 接口测试：FastAPI 路由、状态码、响应结构
- 稳定性测试：单文件异常不影响整体扫描
- 平台兼容测试：非 Windows 环境下的安全降级行为

## 三、核心用例

| 编号 | 模块 | 场景 | 预期 |
| --- | --- | --- | --- |
| TC-SYS-001 | 系统信息 | 获取系统信息 | 返回主机名、IP、MAC、平台、安装时间、磁盘序列号字段，并写入 `system.json` |
| TC-SYS-002 | 外设日志 | Linux 调用设备日志接口 | 返回空列表或兼容结果，不抛异常 |
| TC-CONF-001 | 配置管理 | 首次读取配置 | 自动生成默认配置 |
| TC-CONF-002 | 配置管理 | 保存合法配置 | 返回成功，后续读取一致 |
| TC-CONF-003 | 配置管理 | 保存非法配置 | 返回 422 |
| TC-SW-001 | 软件检查 | 软件已安装且版本匹配 | `installed=true`、`compliant=true` |
| TC-SW-002 | 软件检查 | 软件缺失 | `installed=false`、`compliant=false` |
| TC-SW-003 | 软件检查 | 版本不符 | `installed=true`、`compliant=false` |
| TC-SCAN-001 | 文件扫描 | 启动异步扫描 | 返回 `job_id`，初始状态为 `pending/running` |
| TC-SCAN-002 | 文件扫描 | 扫描 txt 命中关键词 | 返回命中文件和关键词 |
| TC-SCAN-003 | 文件扫描 | 扫描 docx 命中关键词 | 返回命中文件和关键词 |
| TC-SCAN-004 | 文件扫描 | 文件超限 | 标记为跳过，不进入命中结果 |
| TC-SCAN-005 | 文件扫描 | 命中过滤目录 | 排除目录下文件不被扫描 |
| TC-SCAN-006 | 文件扫描 | 单文件解析异常 | 作业继续执行并记录错误 |
| TC-SCAN-007 | 文件扫描 | 作业未完成前取结果 | 返回 409 |
| TC-SCAN-008 | 文件扫描 | 作业完成后取结果 | 返回最终汇总并写入 `scan.json` |
