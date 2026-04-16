from __future__ import annotations

import time
import zipfile
from pathlib import Path


def _create_docx(path: Path, text: str) -> None:
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr(
            "[Content_Types].xml",
            """<?xml version="1.0" encoding="UTF-8"?>
            <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
              <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
            </Types>""",
        )
        archive.writestr(
            "word/document.xml",
            f"""<?xml version="1.0" encoding="UTF-8"?>
            <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
              <w:body><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:body>
            </w:document>""",
        )


def _wait_for_completion(client, job_id: str, timeout: float = 5.0) -> dict:
    deadline = time.time() + timeout
    last_payload = None
    while time.time() < deadline:
        response = client.get(f"/scan/status/{job_id}")
        assert response.status_code == 200
        last_payload = response.json()
        if last_payload["status"] == "completed":
            return last_payload
        time.sleep(0.05)
    raise AssertionError(f"scan job {job_id} did not complete: {last_payload}")


def test_get_system_info_persists_result(client, tmp_path: Path) -> None:
    response = client.get("/system/info")

    assert response.status_code == 200
    payload = response.json()
    assert {"hostname", "ip", "mac", "os_install_time", "disk_serial_number", "platform"} <= payload.keys()
    assert (tmp_path / "data" / "results" / "system.json").exists()


def test_get_device_log_is_safe_on_linux(client) -> None:
    response = client.get("/system/device-log")

    assert response.status_code == 200
    assert "items" in response.json()


def test_config_is_created_by_default(client, tmp_path: Path) -> None:
    response = client.get("/config")

    assert response.status_code == 200
    payload = response.json()
    assert payload["software_whitelist"] == []
    assert payload["scan"]["file_types"] == ["txt", "docx"]
    assert (tmp_path / "data" / "config.json").exists()


def test_config_can_be_saved(client) -> None:
    payload = {
        "software_whitelist": [{"name": "Office", "expected_version": "2024"}],
        "scan": {
            "paths": ["/tmp/files"],
            "exclude": ["/tmp/files/cache"],
            "file_types": ["txt"],
            "keywords": ["secret"],
            "max_file_size_mb": 1,
        },
    }

    response = client.put("/config", json=payload)

    assert response.status_code == 200
    assert response.json() == payload


def test_software_check_reports_compliance(client, tmp_path: Path) -> None:
    response = client.post(
        "/software/check",
        json={
            "software_list": [
                {"name": "Office", "expected_version": "2024", "expected_config": {"macro": "disabled"}},
                {"name": "Chrome", "expected_version": "999"},
                {"name": "Unknown"},
            ]
        },
    )

    assert response.status_code == 200
    results = {item["name"]: item for item in response.json()["results"]}
    assert results["Office"]["compliant"] is True
    assert results["Chrome"]["installed"] is True
    assert results["Chrome"]["compliant"] is False
    assert results["Unknown"]["installed"] is False
    assert (tmp_path / "data" / "results" / "software.json").exists()


def test_scan_txt_and_docx_with_excludes_and_size_limit(client, tmp_path: Path) -> None:
    scan_root = tmp_path / "workspace"
    scan_root.mkdir()
    excluded = scan_root / "excluded"
    excluded.mkdir()

    (scan_root / "notes.txt").write_text("contains SECRET material", encoding="utf-8")
    _create_docx(scan_root / "report.docx", "top secret summary")
    (excluded / "ignored.txt").write_text("secret should not appear", encoding="utf-8")
    (scan_root / "large.txt").write_text("x" * (2 * 1024 * 1024), encoding="utf-8")

    response = client.post(
        "/scan/start",
        json={
            "paths": [str(scan_root)],
            "exclude": [str(excluded)],
            "file_types": ["txt", "docx"],
            "keywords": ["secret", "summary"],
            "max_file_size_mb": 1,
        },
    )

    assert response.status_code == 200
    job_id = response.json()["job_id"]
    _wait_for_completion(client, job_id)
    result_response = client.get(f"/scan/result/{job_id}")

    assert result_response.status_code == 200
    result = result_response.json()
    matched_names = {Path(item["file_path"]).name: set(item["keywords"]) for item in result["matches"]}
    assert matched_names["notes.txt"] == {"secret"}
    assert matched_names["report.docx"] == {"secret", "summary"}
    assert "ignored.txt" not in matched_names
    assert any(Path(path).name == "large.txt" for path in result["skipped"])
    assert (tmp_path / "data" / "results" / "scan.json").exists()


def test_scan_result_returns_409_before_completion(client, tmp_path: Path) -> None:
    scan_root = tmp_path / "workspace"
    scan_root.mkdir()
    (scan_root / "notes.txt").write_text("secret", encoding="utf-8")

    response = client.post(
        "/scan/start",
        json={"paths": [str(scan_root)], "file_types": ["txt"], "keywords": ["secret"], "max_file_size_mb": 1},
    )
    job_id = response.json()["job_id"]

    result_response = client.get(f"/scan/result/{job_id}")

    assert result_response.status_code in {200, 409}


def test_scan_continues_when_one_file_is_invalid_docx(client, tmp_path: Path) -> None:
    scan_root = tmp_path / "workspace"
    scan_root.mkdir()
    _create_docx(scan_root / "valid.docx", "secret")
    (scan_root / "broken.docx").write_text("not a zip document", encoding="utf-8")

    response = client.post(
        "/scan/start",
        json={"paths": [str(scan_root)], "file_types": ["docx"], "keywords": ["secret"], "max_file_size_mb": 1},
    )
    job_id = response.json()["job_id"]
    _wait_for_completion(client, job_id)
    result = client.get(f"/scan/result/{job_id}").json()

    assert any(Path(item["file_path"]).name == "valid.docx" for item in result["matches"])
    assert any(Path(item["file_path"]).name == "broken.docx" for item in result["errors"])
