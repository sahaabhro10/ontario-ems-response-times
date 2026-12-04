"""Command-line entry point: ``python -m ems [download|build|verify]``."""
from __future__ import annotations

import argparse
import sys

from . import download, export


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="ems", description=__doc__)
    sub = parser.add_subparsers(dest="cmd")
    sub.add_parser("download", help="refresh data/raw from the Ontario Data Catalogue")
    sub.add_parser("build", help="clean data, run every analysis, export JSON (default)")
    sub.add_parser("verify", help="check data/raw against SHA256SUMS")
    args = parser.parse_args(argv)

    if args.cmd == "download":
        download.download()
        return 0
    if args.cmd == "verify":
        ok = download.verify_checksums()
        print("raw data matches SHA256SUMS" if ok else "raw data does NOT match SHA256SUMS")
        return 0 if ok else 1
    export.run()
    return 0


if __name__ == "__main__":
    sys.exit(main())
