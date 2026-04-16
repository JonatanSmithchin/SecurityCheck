from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.models import AppConfigModel, ScanStartRequest, SoftwareCheckRequest
from app.services.scanner import ScanJobManager, build_scan_config
from app.services.software import SoftwareChecker
from app.services.system_info import get_device_log, get_system_info
from app.storage import JsonStorage


def create_app(
    data_dir: Path | None = None,
    software_checker: SoftwareChecker | None = None,
) -> FastAPI:
    app = FastAPI(title="SecurityCheck API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "app://-",
            "file://",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    storage = JsonStorage(data_dir or Path("data"))
    checker = software_checker or SoftwareChecker()
    scanner = ScanJobManager(storage)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/config", response_model=AppConfigModel, response_model_exclude_none=True)
    def get_config() -> AppConfigModel:
        return storage.load_config()

    @app.put("/config", response_model=AppConfigModel, response_model_exclude_none=True)
    def save_config(payload: AppConfigModel) -> AppConfigModel:
        return storage.save_config(payload)

    @app.get("/system/info")
    def system_info() -> dict:
        payload = get_system_info()
        storage.save_result("system", payload)
        return payload

    @app.get("/system/device-log")
    def device_log() -> dict[str, list[dict[str, str]]]:
        return {"items": get_device_log()}

    @app.post("/software/check")
    def software_check(payload: SoftwareCheckRequest) -> dict:
        response = checker.check(payload.software_list)
        dumped = response.model_dump(mode="json")
        storage.save_result("software", dumped)
        return dumped

    @app.post("/scan/start")
    def scan_start(payload: ScanStartRequest) -> dict[str, str]:
        config = storage.load_config()
        scan_config = build_scan_config(config, payload.model_dump(mode="python"))
        job_id = scanner.start(scan_config)
        return {"job_id": job_id}

    @app.get("/scan/status/{job_id}")
    def scan_status(job_id: str) -> dict:
        try:
            return scanner.status(job_id).model_dump(mode="json")
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="job not found") from exc

    @app.get("/scan/result/{job_id}")
    def scan_result(job_id: str) -> dict:
        try:
            result = scanner.result(job_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="job not found") from exc
        if result.status != "completed":
            raise HTTPException(status_code=409, detail="job not completed")
        return result.model_dump(mode="json")

    return app


app = create_app()
