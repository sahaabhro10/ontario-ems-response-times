"""Fail if any number quoted in the README differs from the pipeline output.

The README wraps every quoted figure in markers::

    <!--m:typical_last-->8 min 31 s<!--/m-->

This script compares the text between the markers with ``reports/metrics.json`` and
exits non-zero on any mismatch or unknown key. ``--fix`` rewrites the README in place.
It also checks that the website's copy of the metrics matches the report.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
METRICS = ROOT / "reports" / "metrics.json"
SITE_METRICS = ROOT / "site" / "public" / "data" / "metrics.json"
DOCS = [ROOT / "README.md", ROOT / "docs" / "METHODS.md"]
MARKER = re.compile(r"<!--m:(?P<key>[a-z0-9_]+)-->(?P<value>.*?)<!--/m-->", re.DOTALL)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fix", action="store_true", help="rewrite the docs with current values")
    args = parser.parse_args()

    metrics = json.loads(METRICS.read_text())
    problems = []

    if json.loads(SITE_METRICS.read_text()) != metrics:
        problems.append("site/public/data/metrics.json differs from reports/metrics.json")

    for doc in DOCS:
        if not doc.exists():
            continue
        text = doc.read_text()
        found = 0

        def repl(m: re.Match, doc: Path = doc) -> str:
            nonlocal found
            found += 1
            key, value = m["key"], m["value"]
            if key not in metrics:
                problems.append(f"{doc.name}: unknown metric key '{key}'")
                return m.group(0)
            if value != metrics[key]:
                if not args.fix:
                    problems.append(f"{doc.name}: {key} says '{value}', pipeline says '{metrics[key]}'")
                return f"<!--m:{key}-->{metrics[key]}<!--/m-->"
            return m.group(0)

        new = MARKER.sub(repl, text)
        if args.fix and new != text:
            doc.write_text(new)
            print(f"updated {doc.relative_to(ROOT)}")
        print(f"{doc.relative_to(ROOT)}: {found} quoted figures checked")

    if problems:
        print("\n".join(problems), file=sys.stderr)
        return 1
    print("all quoted figures match the pipeline output")
    return 0


if __name__ == "__main__":
    sys.exit(main())
