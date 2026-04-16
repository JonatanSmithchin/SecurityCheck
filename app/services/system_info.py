from __future__ import annotations

import os
import platform
import shutil
import socket
import subprocess
import time
import uuid
from pathlib import Path


def _first_ipv4() -> str | None:
    try:
        hostname = socket.gethostname()
        candidates = socket.gethostbyname_ex(hostname)[2]
        for candidate in candidates:
            if "." in candidate and not candidate.startswith("127."):
                return candidate
    except OSError:
        return None
    return None


def _mac_address() -> str:
    value = uuid.getnode()
    return ":".join(f"{(value >> shift) & 0xFF:02x}" for shift in range(40, -1, -8))


def _disk_serial() -> str | None:
    if platform.system() == "Windows":
        return None
    lsblk = shutil.which("lsblk")
    if not lsblk:
        return None
    try:
        result = subprocess.run(
            [lsblk, "-ndo", "SERIAL"],
            capture_output=True,
            check=False,
            text=True,
            timeout=5,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    for line in result.stdout.splitlines():
        line = line.strip()
        if line:
            return line
    return None


def _install_time() -> str | None:
    if platform.system() == "Windows":
        return None
    try:
        stat = Path("/").stat()
    except OSError:
        return None
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(stat.st_ctime))


def get_system_info() -> dict[str, str | None]:
    return {
        "platform": platform.system(),
        "hostname": socket.gethostname(),
        "ip": _first_ipv4(),
        "mac": _mac_address(),
        "os_install_time": _install_time(),
        "disk_serial_number": _disk_serial(),
        "machine": platform.machine(),
        "release": platform.release(),
        "user": os.getenv("USER") or os.getenv("USERNAME"),
    }


def get_device_log() -> list[dict[str, str]]:
    if platform.system() != "Windows":
        return []
    return []
