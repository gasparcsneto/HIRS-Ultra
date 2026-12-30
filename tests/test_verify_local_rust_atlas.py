import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from scripts import verify_local_rust_atlas as verifier


class LocalRustAtlasProofTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        cls.repository = Path(folder.name)
        verifier.git(cls.repository, "init", "--quiet")
        (cls.repository / "catalog").mkdir()
        cls.blobs = (
            b'{"release":"0.89.0","nodes":["atual"]}\n',
            b'{"ontology_release":"0.89.0","nodes":{"atual":"estado"}}\n',
            b'{"ontology_release":"0.89.0","indicators":{}}\n',
        )
        for path, blob in zip(verifier.CATALOGUES, cls.blobs, strict=True):
            (cls.repository / path).write_bytes(blob)
        verifier.git(cls.repository, "add", "catalog")
        verifier.git(
            cls.repository, "-c", "user.name=Teste", "-c", "user.email=test@example.invalid",
            "-c", "commit.gpgSign=false", "commit", "--quiet", "-m", "Catálogo sintético",
        )
        cls.sha = verifier.git(cls.repository, "rev-parse", "HEAD").strip().decode()

    def run_checker(self, binary, sha=None):
        return subprocess.run(
            [sys.executable, str(Path(verifier.__file__).resolve()), "--repository", str(self.repository),
             "--sha", self.sha if sha is None else sha, "--binary", str(binary)],
            capture_output=True, text=True,
        )

    def test_compares_complete_committed_blobs_without_executing_artifact(self):
        binary = self.repository / "leitura-apenas"
        content = b"#!/bin/sh\nexit 73\n" + b"\x00".join(self.blobs)
        binary.write_bytes(content)
        binary.chmod(0o700)
        (self.repository / verifier.CATALOGUES[0]).write_bytes(b'{"release":"outra"}')
        self.addCleanup((self.repository / verifier.CATALOGUES[0]).write_bytes, self.blobs[0])
        result = self.run_checker(binary)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), {
            "sha": self.sha, "atlas_release": "0.89.0", "artifact_sha256": hashlib.sha256(content).hexdigest(),
            "embedded_catalogues": {path: hashlib.sha256(blob).hexdigest()
                                    for path, blob in zip(verifier.CATALOGUES, self.blobs, strict=True)},
        })

    def test_rejects_older_altered_and_incomplete_catalogues(self):
        cases = {
            "older": tuple(blob.replace(b"0.89.0", b"0.85.0") for blob in self.blobs),
            "same-release": (self.blobs[0].replace(b"atual", b"outro"), *self.blobs[1:]),
            "classes-absent": (self.blobs[0], self.blobs[2]),
            "guides-absent": self.blobs[:2],
            "release-only": (b"0.89.0",),
        }
        for filename, parts in cases.items():
            with self.subTest(filename=filename):
                binary = self.repository / filename
                binary.write_bytes(b"\x00".join(parts))
                result = self.run_checker(binary)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, "")
                self.assertIn("ausente ou divergente", result.stderr)

    def test_reads_the_named_commit_with_local_replacement_refs_present(self):
        ontology = self.repository / verifier.CATALOGUES[0]
        replacement_blob = self.blobs[0].replace(b"atual", b"outro")
        ontology.write_bytes(replacement_blob)
        self.addCleanup(ontology.write_bytes, self.blobs[0])
        verifier.git(self.repository, "add", verifier.CATALOGUES[0])
        verifier.git(
            self.repository, "-c", "user.name=Teste", "-c", "user.email=test@example.invalid",
            "-c", "commit.gpgSign=false", "commit", "--quiet", "-m", "Outro catálogo sintético",
        )
        replacement = verifier.git(self.repository, "rev-parse", "HEAD").strip().decode()
        verifier.git(self.repository, "replace", self.sha, replacement)
        self.addCleanup(verifier.git, self.repository, "replace", "-d", self.sha)

        binary = self.repository / "original"
        binary.write_bytes(b"\x00".join(self.blobs))
        self.assertEqual(self.run_checker(binary).returncode, 0)
        binary.write_bytes(b"\x00".join((replacement_blob, *self.blobs[1:])))
        result = self.run_checker(binary)
        self.assertEqual(result.returncode, 1)
        self.assertIn(verifier.CATALOGUES[0], result.stderr)

    def test_rejects_invalid_sha_and_invalid_artifact(self):
        empty = self.repository / "empty"
        empty.touch()
        link = self.repository / "link"
        link.symlink_to(empty)
        for binary, sha in ((empty, ""), (empty, "0" * 40), (empty, None),
                            (link, None), (self.repository / "missing", None), (self.repository, None)):
            with self.subTest(binary=binary, sha=sha):
                result = self.run_checker(binary, sha)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, "")


if __name__ == "__main__":
    unittest.main()
