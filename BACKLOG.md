# BACKLOG — `expim-analytics`

| Срез | Задача | Статус | Критерий готовности |
|---|---|---|---|
| S0 | Каркас репозитория, контекстный слой и локальный гейт | Готово | Созданы `MAP.md`, `GLOSSARY.md`, `AGENTS.md`, `herdr-adapter.toml`, `scripts/verify.py`, `scripts/run.sh` |
| S1 | Задание №1: архитектура, ERD и SQL DDL | Готово | `docs/01-architecture.md` и `docs/schema.sql` покрывают все 5 пунктов, включая `FULL OUTER JOIN` непрямых расходов и мультитоварные заказы |
| S2 | Задание №2 (Backend): SQLite, FIFO-движок, SQL-отчёт и автотесты | Готово | `sql/management_report.sql`, FastAPI API, FIFO-пересчёт (вкл. заднее число), 8 автотестов (golden, периоды, регрессии P1, анти-fan-out мутация) |
| S3 | Задание №2 (Frontend): дашборд руководителя на React + Tailwind | Готово | Editorial UI (`frontend-design` + `critique` + `polish` + `aiforui-animate`), все 8 требований, drill-down, формы добавления, `frontend/dist` собран |
| S4 | Задание №3: интеграции, 40с→2с, CI/CD, ИИ и бизнес-улучшения | Готово | `docs/03-scaling-and-ops.md` закрывает все 5 разделов, включая реальный лог исправлений после независимого ревью |
| S5 | Независимое ревью кода, браузерная QA и финальный гейт | Готово | Все 5 P1 и 9 P2 находок ревьюера закрыты, UI проверен скриншотами в Chrome (Playwriter), `scripts/verify.py` зелёный |
