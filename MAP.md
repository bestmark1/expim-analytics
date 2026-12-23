# Карта проекта `expim-analytics`

Навигация по тестовому заданию EXPIM: архитектура, прототип управленческой аналитики и план развития.

- [README.md](README.md) — обзор сдачи, запуск одной командой, контрольные цифры и навигация по 3 заданиям.
- [AGENTS.md](AGENTS.md) — краткие правила работы с репозиторием и таблица маршрутизации.
- [GLOSSARY.md](GLOSSARY.md) — единый источник формул управленческого учёта (FIFO, выручка, расходы МП, прибыль, маржа, остатки).
- [docs/01-architecture.md](docs/01-architecture.md) — **Задание №1**: архитектура (Mermaid), ERD, связь сущностей, интеграция Ozon/WB, модульность.
- [docs/schema.sql](docs/schema.sql) — **Задание №1**: SQL DDL целевой схемы БД (PostgreSQL) и адаптация для локального SQLite.
- [docs/03-scaling-and-ops.md](docs/03-scaling-and-ops.md) — **Задание №3**: интеграции, оптимизация отчёта с 40 с до <2 с, стабильность/CI-CD, работа с ИИ, улучшения продукта.
- [sql/management_report.sql](sql/management_report.sql) — **Задание №2**: SQL-запрос управленческой отчётности без fan-out дублирования.
- [backend/](backend/) — **Задание №2**: FastAPI API (`app.py`), SQLite-хранилище (`db.py`), FIFO-движок (`fifo.py`), отчёты и drill-down (`reporting.py`), схемы (`schemas.py`).
- [frontend/](frontend/) — **Задание №2**: веб-дашборд руководителя на React + TypeScript + Vite + Tailwind CSS.
- [tests/](tests/) — автотесты FIFO, golden-цифр EXPIM, фильтрации по периоду, заднечисленных поступлений, API, SQL и мутационные проверки.
- [scripts/verify.py](scripts/verify.py) и [scripts/run.sh](scripts/run.sh) — локальный гейт фабрики (`ruff`, `pytest`, проверка SQL, ссылок `MAP.md`) и скрипт быстрого запуска.
- [api/index.py](api/index.py), [vercel.json](vercel.json), [requirements.txt](requirements.txt) — конфигурация деплоя FastAPI + React на Vercel.
- [herdr-adapter.toml](herdr-adapter.toml) — описание поверхностей и гейта проверки.
- [BACKLOG.md](BACKLOG.md) и [HANDOFF.md](HANDOFF.md) — статусы срезов, результаты ревью и передача контекста.

Вне карты: `.git/`, `.venv/`, `frontend/node_modules/`, `frontend/dist/`, локальная runtime-БД `data/expim.db`, кэши.
