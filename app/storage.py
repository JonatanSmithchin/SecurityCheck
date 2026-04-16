from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.models import AppConfigModel


class JsonStorage:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.results_dir = self.data_dir / "results"
        self.config_path = self.data_dir / "config.json"
        self.results_dir.mkdir(parents=True, exist_ok=True)

    def load_config(self) -> AppConfigModel:
        if not self.config_path.exists():
            config = AppConfigModel()
            self.save_config(config)
            return config
        return AppConfigModel.model_validate_json(self.config_path.read_text(encoding="utf-8"))

    def save_config(self, config: AppConfigModel) -> AppConfigModel:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.config_path.write_text(
            json.dumps(config.model_dump(mode="json"), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return config

    def save_result(self, name: str, payload: dict[str, Any]) -> Path:
        target = self.results_dir / f"{name}.json"
        target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return target
