#!/usr/bin/env python3
"""Check that local resources referenced by the site exist in the repository."""

import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlparse


ROOT = Path(__file__).resolve().parents[1]
RESOURCE_FIELDS = {"url", "eleve"}
RESOURCE_LITERAL = re.compile(
    r"""["']((?:(?:donnees|backgrounds|images|fichiers)/[^"']+|fond\.jpg))["']"""
)


def content_resources(value, field=""):
    if isinstance(value, dict):
        for key, child in value.items():
            yield from content_resources(child, key)
    elif isinstance(value, list):
        for child in value:
            yield from content_resources(child, field)
    elif isinstance(value, str) and field in RESOURCE_FIELDS:
        yield value


def local_path(reference):
    parsed = urlparse(reference)
    if parsed.scheme or parsed.netloc or reference.startswith("#"):
        return None
    path = unquote(parsed.path).lstrip("/")
    return ROOT / path if path else None


def main():
    content_file = ROOT / "donnees" / "contenu.js"
    content_source = content_file.read_text(encoding="utf-8")
    json_source = content_source.split("window.CONTENU =", 1)[1].strip()
    content = json.loads(json_source.removesuffix(";").strip())

    references = list(content_resources(content))
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    references.extend(RESOURCE_LITERAL.findall(html))

    missing = sorted(
        {
            reference
            for reference in references
            if (path := local_path(reference)) is not None and not path.is_file()
        }
    )
    if missing:
        print("Local resources not found:")
        for reference in missing:
            print(f"  - {reference}")
        return 1

    checked = sum(local_path(reference) is not None for reference in references)
    print(f"Checked {checked} local resource references; all files exist.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
