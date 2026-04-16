from __future__ import annotations

from collections.abc import Callable

from app.models import SoftwareCheckResponse, SoftwareCheckResult, SoftwareRule

SoftwareInventoryProvider = Callable[[], dict[str, dict[str, object]]]


def default_inventory_provider() -> dict[str, dict[str, object]]:
    return {}


class SoftwareChecker:
    def __init__(self, inventory_provider: SoftwareInventoryProvider | None = None) -> None:
        self.inventory_provider = inventory_provider or default_inventory_provider

    def check(self, rules: list[SoftwareRule]) -> SoftwareCheckResponse:
        inventory = self.inventory_provider()
        results: list[SoftwareCheckResult] = []
        for rule in rules:
            entry = inventory.get(rule.name)
            if not entry:
                results.append(
                    SoftwareCheckResult(
                        name=rule.name,
                        installed=False,
                        compliant=False,
                        message="software not installed",
                    )
                )
                continue

            version = entry.get("version")
            version_ok = rule.expected_version in (None, "", version)
            config_ok = True
            if rule.expected_config:
                config_ok = all(entry.get("config", {}).get(key) == value for key, value in rule.expected_config.items())
            results.append(
                SoftwareCheckResult(
                    name=rule.name,
                    installed=True,
                    version=str(version) if version is not None else None,
                    compliant=bool(version_ok and config_ok),
                    config_ok=config_ok,
                    message=None if version_ok else "version mismatch",
                )
            )
        return SoftwareCheckResponse(results=results)
