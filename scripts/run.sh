#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Установка Python-зависимостей (uv sync)"
uv sync --quiet

if [ ! -d "frontend/dist" ]; then
  echo "==> Сборка фронтенда (React + Vite + Tailwind)"
  if command -v bun >/dev/null 2>&1; then
    (cd frontend && bun install --silent && bun run build)
  else
    (cd frontend && npm install --silent && npm run build)
  fi
fi

PORT="${PORT:-8000}"
echo "==> Запуск EXPIM Management Analytics на http://127.0.0.1:${PORT}"
exec uv run uvicorn backend.app:app --host 127.0.0.1 --port "$PORT"
