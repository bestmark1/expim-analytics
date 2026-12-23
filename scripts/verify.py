"""Локальный детерминированный гейт проверки репозитория expim-analytics."""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run_step(title: str, cmd: list[str], cwd: Path = ROOT) -> None:
    print(f"\n==> {title}")
    proc = subprocess.run(cmd, cwd=cwd)
    if proc.returncode != 0:
        print(f"FAIL: {title} (exit={proc.returncode})", file=sys.stderr)
        sys.exit(proc.returncode)
    print(f"OK: {title}")


def check_map_links() -> None:
    print("\n==> Проверка ссылок в MAP.md")
    map_path = ROOT / "MAP.md"
    if not map_path.exists():
        print("FAIL: MAP.md не найден", file=sys.stderr)
        sys.exit(1)

    text = map_path.read_text(encoding="utf-8")
    links = re.findall(r"\[[^\]]+\]\(([^)]+)\)", text)
    missing: list[str] = []
    for raw_link in links:
        if raw_link.startswith(("http://", "https://", "#")):
            continue
        target = ROOT / raw_link.split("#", 1)[0]
        if not target.exists():
            missing.append(raw_link)

    if missing:
        print(f"FAIL: Битые ссылки в MAP.md: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)
    print(f"OK: проверено ссылок — {len(links)}")


def main() -> None:
    check_map_links()

    py_targets = [
        p for p in ("backend", "tests", "scripts") if any((ROOT / p).glob("*.py"))
    ]
    if py_targets:
        run_step("Ruff lint", ["uv", "run", "ruff", "check", *py_targets])

    if any((ROOT / "tests").glob("test_*.py")):
        run_step("Pytest (FIFO, SQL, API, мутации)", ["uv", "run", "pytest", "-q"])

    frontend_pkg = ROOT / "frontend" / "package.json"
    frontend_modules = ROOT / "frontend" / "node_modules"
    if frontend_pkg.exists() and frontend_modules.exists():
        run_step(
            "Frontend TypeScript & Vite build",
            ["bun", "run", "--cwd", "frontend", "build"],
        )

    print("\nALL GATES PASSED")


if __name__ == "__main__":
    main()
