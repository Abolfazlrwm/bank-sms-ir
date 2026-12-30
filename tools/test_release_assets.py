from __future__ import annotations

import hashlib
import json
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from tools.release_assets import check_packages, download_release, package_paths, read_member


class ReleaseAssetTests(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.version = "1.2.3"
        self.paths = package_paths(self.root, self.version)
        self.payloads = [path.name.encode() for path in self.paths]
        self.assets = [
            {
                "name": path.name,
                "state": "uploaded",
                "id": index,
                "size": len(data),
                "digest": "sha256:" + hashlib.sha256(data).hexdigest(),
            }
            for index, (path, data) in enumerate(zip(self.paths, self.payloads, strict=True))
        ]
        self.release = {"tag_name": "v1.2.3", "draft": False, "prerelease": False, "assets": self.assets}

    def fetch(self, *payloads: bytes) -> None:
        responses = [json.dumps(self.release).encode(), *payloads]
        with patch("tools.release_assets.subprocess.check_output", side_effect=responses):
            download_release(self.root, self.version)

    def test_download_routes_packages_without_overwriting(self) -> None:
        self.fetch(*self.payloads)
        self.assertEqual([path.parent.name for path in self.paths], ["python", "python", "npm"])
        self.assertEqual([path.read_bytes() for path in self.paths], self.payloads)
        with self.assertRaises(FileExistsError):
            self.fetch()

    def test_wrong_tag_draft_or_prerelease_stops_before_download(self) -> None:
        for field, value in (("tag_name", "v1.2.4"), ("draft", True), ("prerelease", True)):
            with self.subTest(field=field), patch.dict(self.release, {field: value}), self.assertRaises(ValueError):
                self.fetch()

    def test_incomplete_release_stops_before_download(self) -> None:
        self.assets.pop()
        with self.assertRaisesRegex(ValueError, "Missing release asset"):
            self.fetch()

    def test_a_bad_digest_leaves_no_partial_download(self) -> None:
        self.payloads[-1] = b"x" * len(self.payloads[-1])
        with self.assertRaisesRegex(ValueError, "does not match"):
            self.fetch(*self.payloads)
        self.assertFalse(any(path.exists() for path in self.paths))

    def test_manifest_cannot_be_a_directory(self) -> None:
        package = self.root / "bad.tgz"
        with tarfile.open(package, "w:gz") as archive:
            member = tarfile.TarInfo("package/package.json")
            member.type = tarfile.DIRTYPE
            archive.addfile(member)
        with self.assertRaisesRegex(ValueError, "Expected a file"):
            read_member(package, "package/package.json")

    def test_unexpected_file_in_pypi_directory_is_rejected(self) -> None:
        self.fetch(*self.payloads)
        (self.root / "python" / "extra.tgz").touch()
        with self.assertRaisesRegex(ValueError, "extra.tgz"):
            check_packages(self.root, self.version)
