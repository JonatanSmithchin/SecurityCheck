from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ScanConfigModel(BaseModel):
    paths: list[str] = Field(default_factory=list)
    exclude: list[str] = Field(default_factory=list)
    file_types: list[str] = Field(default_factory=lambda: ["txt", "docx"])
    keywords: list[str] = Field(default_factory=list)
    max_file_size_mb: int = 50


class SoftwareRule(BaseModel):
    name: str
    expected_version: str | None = None
    expected_config: dict[str, Any] | None = None


class AppConfigModel(BaseModel):
    software_whitelist: list[SoftwareRule] = Field(default_factory=list)
    scan: ScanConfigModel = Field(default_factory=ScanConfigModel)


class SoftwareCheckRequest(BaseModel):
    software_list: list[SoftwareRule]


class SoftwareCheckResult(BaseModel):
    name: str
    installed: bool
    version: str | None = None
    compliant: bool
    config_ok: bool | None = None
    message: str | None = None


class SoftwareCheckResponse(BaseModel):
    results: list[SoftwareCheckResult]


class ScanStartRequest(BaseModel):
    paths: list[str] | None = None
    exclude: list[str] | None = None
    file_types: list[str] | None = None
    keywords: list[str] | None = None
    max_file_size_mb: int | None = None


class ScanMatch(BaseModel):
    file_path: str
    file_type: str
    keywords: list[str]


class ScanError(BaseModel):
    file_path: str
    error: str


class ScanSummary(BaseModel):
    total_files: int = 0
    scanned_files: int = 0
    skipped_files: int = 0
    matched_files: int = 0


class ScanJobStatus(BaseModel):
    job_id: str
    status: str
    summary: ScanSummary = Field(default_factory=ScanSummary)


class ScanResult(BaseModel):
    job_id: str
    status: str
    matches: list[ScanMatch] = Field(default_factory=list)
    errors: list[ScanError] = Field(default_factory=list)
    skipped: list[str] = Field(default_factory=list)
    summary: ScanSummary = Field(default_factory=ScanSummary)
