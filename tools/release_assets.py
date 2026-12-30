"""Check the files that will be installed and published, without importing either package."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import tarfile
import zipfile
from email.parser import BytesHeaderParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = "Abolfazlrwm/bank-sms-ir"
PACKAGE = "bank-sms-ir"


def package_paths(folder: Path, version: str) -> tuple[Path, Path, Path]:
    if not re.fullmatch(r"[0-9]+[.][0-9]+[.][0-9]+", version):
        raise ValueError(f"Expected a stable release version, got {version!r}")
    return (
        folder / "python" / f"bank_sms_ir-{version}-py3-none-any.whl",
        folder / "python" / f"bank_sms_ir-{version}.tar.gz",
        folder / "npm" / f"{PACKAGE}-{version}.tgz",
    )


def download_release(folder: Path, version: str) -> None:
    paths = package_paths(folder, version)
    tag = f"v{version}"
    api = f"repos/{REPOSITORY}/releases"
    release = json.loads(subprocess.check_output(["gh", "api", f"{api}/tags/{tag}"]))
    if release["tag_name"] != tag or release["draft"] or release["prerelease"]:
        raise ValueError(f"Expected a published, stable GitHub release for {tag}")

    assets = {asset["name"]: asset for asset in release["assets"] if asset["state"] == "uploaded"}
    for path in paths:
        if path.name not in assets:
            raise ValueError(f"Missing release asset: {path.name}")
        if path.exists():
            raise FileExistsError(path)

    verified = {}
    for path in paths:
        asset = assets[path.name]
        data = subprocess.check_output(
            ["gh", "api", f"{api}/assets/{asset['id']}", "-H", "Accept: application/octet-stream"]
        )
        if len(data) != asset["size"] or f"sha256:{hashlib.sha256(data).hexdigest()}" != asset.get("digest"):
            raise ValueError(f"Release asset does not match GitHub metadata: {path.name}")
        verified[path] = data

    for path, data in verified.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as output:
            output.write(data)


def read_member(package: Path, name: str) -> bytes:
    with tarfile.open(package, "r:gz") as archive:
        member = archive.extractfile(name)
        if member is None:
            raise ValueError(f"Expected a file at {name} in {package.name}")
        return member.read()


def check_packages(folder: Path, version: str) -> None:
    wheel, sdist, npm = package_paths(folder, version)
    files = {path for subdir in ("python", "npm") for path in (folder / subdir).rglob("*") if path.is_file()}
    unexpected = files ^ {wheel, sdist, npm}
    if unexpected:
        raise ValueError(f"Missing or unexpected distributions: {sorted(map(str, unexpected))}")

    with zipfile.ZipFile(wheel) as archive:
        wheel_metadata = archive.read(f"bank_sms_ir-{version}.dist-info/METADATA")
    source_metadata = read_member(sdist, f"bank_sms_ir-{version}/PKG-INFO")
    for path, data in ((wheel, wheel_metadata), (sdist, source_metadata)):
        metadata = BytesHeaderParser().parsebytes(data)
        if metadata["Name"] != PACKAGE or metadata["Version"] != version:
            raise ValueError(f"Wrong package name or version in {path.name}")

    manifest = json.loads(read_member(npm, "package/package.json"))
    if manifest["name"] != PACKAGE or manifest["version"] != version:
        raise ValueError(f"Wrong package name or version in {npm.name}")
    if manifest["repository"]["url"] != f"git+https://github.com/{REPOSITORY}.git":
        raise ValueError(f"Wrong repository for npm provenance in {npm.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from-github", action="store_true", help="Check the published GitHub assets")
    args = parser.parse_args()
    version = json.loads((ROOT / "js/package.json").read_text(encoding="utf-8"))["version"]
    folder = ROOT / "artifacts"
    if args.from_github:
        download_release(folder, version)
    check_packages(folder, version)
    for path in package_paths(folder, version):
        print(f"    {hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}")
