"""One release number across the three SDKs and the release notes."""

from __future__ import annotations

import json
import re
from pathlib import Path

from bank_sms_ir import __version__

ROOT = Path(__file__).resolve().parents[2]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_sdk_versions_match_the_latest_changelog_heading() -> None:
    manifest = json.loads(read("js/package.json"))
    lock = json.loads(read("js/package-lock.json"))
    assert manifest["version"] == lock["version"] == lock["packages"][""]["version"] == __version__
    assert f'version = "{__version__}"' in read("python/pyproject.toml").splitlines()
    assert f'export const VERSION = "{__version__}";' in read("js/src/index.ts").splitlines()
    declaration = next(line for line in read("kotlin/build.gradle.kts").splitlines() if line.startswith("version = "))
    assert declaration.endswith(f'?: "{__version__}"')
    versions = re.findall(r"^## \[(\d+\.\d+\.\d+)\]", read("CHANGELOG.md"), flags=re.MULTILINE)
    assert versions and versions[0] == __version__
