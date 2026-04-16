from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services.software import SoftwareChecker


@pytest.fixture
def inventory_provider():
    def _provider() -> dict[str, dict[str, object]]:
        return {
            "Office": {"version": "2024", "config": {"macro": "disabled"}},
            "Chrome": {"version": "123.0.0"},
        }

    return _provider


@pytest.fixture
def client(tmp_path: Path, inventory_provider) -> TestClient:
    app = create_app(data_dir=tmp_path / "data", software_checker=SoftwareChecker(inventory_provider))
    return TestClient(app)
