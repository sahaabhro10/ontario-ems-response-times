"""Download the raw CSVs from the Ontario Data Catalogue.

The files are small and committed to the repository so the analysis is reproducible
offline; run ``python -m ems download`` to refresh them. ``data/raw/SHA256SUMS``
records the exact bytes the published numbers were computed from.
"""
from __future__ import annotations

import hashlib
import urllib.request
from pathlib import Path

from .config import RAW_DIR, RAW_FILES

USER_AGENT = "ontario-ems-response-times/1.0 (+https://github.com)"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_checksums(raw_dir: Path = RAW_DIR) -> Path:
    lines = [f"{sha256(raw_dir / name)}  {name}" for name in sorted(RAW_FILES)]
    out = raw_dir / "SHA256SUMS"
    out.write_text("\n".join(lines) + "\n")
    return out


def verify_checksums(raw_dir: Path = RAW_DIR) -> bool:
    sums = raw_dir / "SHA256SUMS"
    if not sums.exists():
        return False
    for line in sums.read_text().splitlines():
        digest, name = line.split(maxsplit=1)
        if sha256(raw_dir / name) != digest:
            return False
    return True


def download(raw_dir: Path = RAW_DIR, timeout: int = 60) -> None:
    raw_dir.mkdir(parents=True, exist_ok=True)
    for name, url in RAW_FILES.items():
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 (fixed https URLs)
            data = resp.read()
        (raw_dir / name).write_bytes(data)
        print(f"downloaded {name} ({len(data):,} bytes)")
    print(f"wrote {write_checksums(raw_dir)}")
