from __future__ import annotations

import re
import threading
import uuid
import zipfile
from pathlib import Path

from app.models import AppConfigModel, ScanConfigModel, ScanError, ScanJobStatus, ScanMatch, ScanResult, ScanSummary
from app.storage import JsonStorage


class ScanJobManager:
    def __init__(self, storage: JsonStorage) -> None:
        self.storage = storage
        self._lock = threading.Lock()
        self._jobs: dict[str, ScanResult] = {}

    def start(self, request: ScanConfigModel) -> str:
        job_id = uuid.uuid4().hex
        initial = ScanResult(job_id=job_id, status="pending")
        with self._lock:
            self._jobs[job_id] = initial
        worker = threading.Thread(target=self._run_job, args=(job_id, request), daemon=True)
        worker.start()
        return job_id

    def status(self, job_id: str) -> ScanJobStatus:
        result = self.result(job_id)
        return ScanJobStatus(job_id=job_id, status=result.status, summary=result.summary)

    def result(self, job_id: str) -> ScanResult:
        with self._lock:
            if job_id not in self._jobs:
                raise KeyError(job_id)
            return self._jobs[job_id]

    def _set_result(self, job_id: str, result: ScanResult) -> None:
        with self._lock:
            self._jobs[job_id] = result

    def _run_job(self, job_id: str, request: ScanConfigModel) -> None:
        result = ScanResult(job_id=job_id, status="running")
        self._set_result(job_id, result)
        summary = ScanSummary()

        try:
            keywords = [keyword.lower() for keyword in request.keywords]
            paths = [Path(path) for path in request.paths]
            exclude = {Path(path).resolve() for path in request.exclude}
            allowed_types = {file_type.lower().lstrip(".") for file_type in request.file_types}
            max_bytes = request.max_file_size_mb * 1024 * 1024

            for root in paths:
                if not root.exists():
                    continue
                for file_path in root.rglob("*"):
                    if not file_path.is_file():
                        continue
                    resolved = file_path.resolve()
                    if any(parent in exclude for parent in [resolved, *resolved.parents]):
                        continue
                    summary.total_files += 1
                    suffix = file_path.suffix.lower().lstrip(".")
                    if suffix not in allowed_types:
                        summary.skipped_files += 1
                        result.skipped.append(str(file_path))
                        continue
                    if file_path.stat().st_size > max_bytes:
                        summary.skipped_files += 1
                        result.skipped.append(str(file_path))
                        continue
                    try:
                        text = self._extract_text(file_path, suffix)
                    except Exception as exc:  # noqa: BLE001
                        result.errors.append(ScanError(file_path=str(file_path), error=str(exc)))
                        continue
                    summary.scanned_files += 1
                    matched = sorted({keyword for keyword in keywords if keyword in text.lower()})
                    if matched:
                        result.matches.append(
                            ScanMatch(file_path=str(file_path), file_type=suffix, keywords=matched)
                        )
            summary.matched_files = len(result.matches)
            result.summary = summary
            result.status = "completed"
            self.storage.save_result("scan", result.model_dump(mode="json"))
        except Exception as exc:  # noqa: BLE001
            result.status = "failed"
            result.errors.append(ScanError(file_path="", error=str(exc)))
            result.summary = summary
        self._set_result(job_id, result)

    @staticmethod
    def _extract_text(file_path: Path, file_type: str) -> str:
        if file_type == "txt":
            return file_path.read_text(encoding="utf-8")
        if file_type == "docx":
            with zipfile.ZipFile(file_path) as archive:
                xml_data = archive.read("word/document.xml").decode("utf-8")
            return re.sub(r"<[^>]+>", " ", xml_data)
        raise ValueError(f"unsupported file type: {file_type}")


def build_scan_config(config: AppConfigModel, overrides: dict | None = None) -> ScanConfigModel:
    base = config.scan.model_dump(mode="python")
    merged = {**base, **{key: value for key, value in (overrides or {}).items() if value is not None}}
    return ScanConfigModel.model_validate(merged)
