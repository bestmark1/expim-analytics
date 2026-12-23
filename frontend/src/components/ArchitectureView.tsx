import { useEffect, useState } from "react";
import { Database, Layers, GitBranch, Plug, ShieldCheck, Copy, Check } from "lucide-react";

const ENTITIES = [
  {
    name: "products + marketplace_sku_mappings",
    role: "Единый мастер-каталог и маппинг внешних SKU",
    detail:
      "Один внутренний product_id связывается с разными кодами площадок: Ozon (sku / offer_id) и Wildberries (nm_id / barcode).",
  },
  {
    name: "purchase_receipts + stock_batches",
    role: "Закупки и партии FIFO",
    detail:
      "Каждая строка поступления фиксирует дату, количество и цену закупки. Один товар может закупаться многократно по разным ценам.",
  },
  {
    name: "sales + returns + expenses",
    role: "Нормализованный учётный реестр",
    detail:
      "Продажи (с external_order_line_id для мультитоварных заказов), возвраты (is_sellable: в сток или брак) и расходы (прямые на sale_id и дневные: реклама, хранение, штрафы).",
  },
  {
    name: "fifo_allocations",
    role: "Пересчитываемая FIFO-проекция",
    detail:
      "Связывает каждую продажу с конкретными партиями по (purchase_date ASC, batch.id ASC). Не мутирует сырые события — безопасно пересчитывается при правках задним числом.",
  },
  {
    name: "mp_raw_events + sync_runs",
    role: "Неизменяемый Staging & аудит интеграций",
    detail:
      "Хранит сырой JSONB с SHA-256 payload_hash и mapping_status (mapped/unmapped). Обеспечивает идемпотентность и историю ретроспективных правок Ozon/WB.",
  },
  {
    name: "domain_events + closed_periods + Views",
    role: "Расширяемость без переработки ядра",
    detail:
      "Transactional Outbox для автоматизаций, блокировка закрытых месяцев и стабильные read-контракты v_daily_product_pnl (FULL OUTER JOIN) и v_inventory_balances.",
  },
];

const MODULES = [
  {
    module: "Закупки и автозаказ",
    connects: "Читает v_inventory_balances + темп продаж из v_daily_product_pnl, создаёт черновики в purchase_receipts",
    untouched: "Схема продаж, FIFO-движок и витрины P&L",
  },
  {
    module: "Складской учёт (FBO / FBS / Свой склад)",
    connects: "Добавляет таблицу warehouses и warehouse_id в stock_batches / sales + stock_transfers",
    untouched: "Формулы P&L и коннекторы Ozon/WB",
  },
  {
    module: "Полный финучёт (налоги, ОХР, ДДС)",
    connects: "Таблица overhead_expenses + надстройка v_company_pnl поверх v_daily_product_pnl",
    untouched: "Товарная юнит-экономика и FIFO",
  },
  {
    module: "Автоматизация бизнес-процессов",
    connects: "Подписчик на domain_events (Outbox): алерт падения маржи, стоп рекламы при остатке < 5 дней",
    untouched: "Синхронные пути записи и отчётности",
  },
  {
    module: "ИИ-ассистенты и агенты",
    connects: "Read-only SQL Views + единый GLOSSARY.md / Semantic Layer + MCP-инструменты без прямой записи",
    untouched: "Вся финансовая математика остаётся детерминированной",
  },
];

export function ArchitectureView() {
  const [schemaSql, setSchemaSql] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/schema")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.sql) setSchemaSql(d.sql);
      })
      .catch(() => {});
  }, []);

  function copySql() {
    if (!schemaSql) return;
    navigator.clipboard?.writeText(schemaSql);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <section className="carbon-card rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#38BDF8]/12 px-2.5 py-1 text-[11px] font-semibold text-[#7DD3FC]">
              Задание №1 · Архитектура и структура данных
            </span>
            <h2 className="mt-2.5 text-xl font-bold tracking-[-0.025em] text-[#F5F7FA]">
              Модульный монолит с 4 слоями данных и пересчитываемым FIFO
            </h2>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#9CA3AF]">
              Ядро на PostgreSQL (в прототипе — эквивалентная SQLite-схема) разделяет неизменяемый
              raw-слой интеграций, нормализованный учётный реестр, детерминированную FIFO-проекцию и
              стабильные аналитические витрины. Обновления Ozon и Wildberries задним числом
              пересчитывают себестоимость без порчи исходной истории.
            </p>
          </div>
        </div>

        {/* Visual 4-Layer Architecture SVG Diagram */}
        <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#13161C] p-5">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A8291]">
            Схема потоков данных · 4 архитектурных слоя
          </div>
          <svg
            viewBox="0 0 1120 230"
            className="h-auto w-full min-w-[760px] select-none"
            role="img"
            aria-label="Схема архитектуры EXPIM: Источники, Интеграции, Операционное ядро и Подключаемые модули"
          >
            <defs>
              <marker
                id="arrowHead"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
              </marker>
            </defs>

            {/* Layer 1: External Sources */}
            <rect
              x="8"
              y="14"
              width="210"
              height="202"
              rx="10"
              fill="#1B1F27"
              stroke="rgba(255,255,255,0.09)"
            />
            <text x="24" y="38" fill="#8B95A5" fontSize="11" fontWeight="700">
              1. ИСТОЧНИКИ
            </text>
            <rect x="24" y="54" width="178" height="40" rx="6" fill="#232833" stroke="#2F7CF6" strokeOpacity="0.45" />
            <circle cx="38" cy="74" r="4" fill="#2F7CF6" />
            <text x="50" y="78" fill="#F5F7FA" fontSize="12" fontWeight="600">
              Ozon Seller API
            </text>
            <rect x="24" y="106" width="178" height="40" rx="6" fill="#232833" stroke="#E11D84" strokeOpacity="0.45" />
            <circle cx="38" cy="126" r="4" fill="#E11D84" />
            <text x="50" y="130" fill="#F5F7FA" fontSize="12" fontWeight="600">
              Wildberries API
            </text>
            <rect x="24" y="158" width="178" height="40" rx="6" fill="#232833" stroke="rgba(255,255,255,0.12)" />
            <text x="38" y="182" fill="#D1D5DB" fontSize="12" fontWeight="500">
              Закупки (1С / Excel / UI)
            </text>

            {/* Arrow 1->2 */}
            <line x1="218" y1="115" x2="254" y2="115" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrowHead)" />

            {/* Layer 2: Ingestion */}
            <rect
              x="258"
              y="14"
              width="245"
              height="202"
              rx="10"
              fill="#1B1F27"
              stroke="rgba(255,255,255,0.09)"
            />
            <text x="274" y="38" fill="#8B95A5" fontSize="11" fontWeight="700">
              2. ИНТЕГРАЦИЯ (WORKERS)
            </text>
            <rect x="274" y="54" width="213" height="62" rx="6" fill="#232833" stroke="rgba(255,255,255,0.1)" />
            <text x="288" y="76" fill="#F5F7FA" fontSize="12" fontWeight="600">
              mp_raw_events (Staging)
            </text>
            <text x="288" y="95" fill="#9CA3AF" fontSize="11">
              Append-only JSONB + SHA-256
            </text>
            <text x="288" y="109" fill="#7DD3FC" fontSize="10">
              Идемпотентность и ретро-правки
            </text>

            <rect x="274" y="130" width="213" height="68" rx="6" fill="#232833" stroke="rgba(255,255,255,0.1)" />
            <text x="288" y="152" fill="#F5F7FA" fontSize="12" fontWeight="600">
              Нормализатор и SKU-маппер
            </text>
            <text x="288" y="170" fill="#9CA3AF" fontSize="11">
              Ozon sku / WB nm_id → product_id
            </text>
            <text x="288" y="186" fill="#FBBF24" fontSize="10">
              Несмапленные → алерт (unmapped)
            </text>

            {/* Arrow 2->3 */}
            <line x1="503" y1="115" x2="539" y2="115" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrowHead)" />

            {/* Layer 3: Core Ledger & FIFO */}
            <rect
              x="543"
              y="14"
              width="275"
              height="202"
              rx="10"
              fill="#1B1F27"
              stroke="rgba(34,197,94,0.35)"
            />
            <text x="559" y="38" fill="#4ADE80" fontSize="11" fontWeight="700">
              3. ОПЕРАЦИОННОЕ ЯДРО (POSTGRESQL)
            </text>
            <rect x="559" y="54" width="243" height="44" rx="6" fill="#232833" stroke="rgba(255,255,255,0.1)" />
            <text x="573" y="73" fill="#F5F7FA" fontSize="12" fontWeight="600">
              Учётный реестр (ACID)
            </text>
            <text x="573" y="89" fill="#9CA3AF" fontSize="10.5">
              stock_batches · sales · returns · expenses
            </text>

            <rect x="559" y="108" width="243" height="44" rx="6" fill="#1C2C26" stroke="rgba(34,197,94,0.4)" />
            <text x="573" y="127" fill="#4ADE80" fontSize="12" fontWeight="600">
              FIFO Engine → fifo_allocations
            </text>
            <text x="573" y="143" fill="#A7F3D0" fontSize="10.5">
              Пересчитываемая проекция по партиям
            </text>

            <rect x="559" y="162" width="243" height="36" rx="6" fill="#232833" stroke="rgba(255,255,255,0.1)" />
            <text x="573" y="184" fill="#CBD5E1" fontSize="11">
              Views: v_daily_product_pnl · Outbox
            </text>

            {/* Arrow 3->4 */}
            <line x1="818" y1="115" x2="854" y2="115" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrowHead)" />

            {/* Layer 4: Pluggable Modules */}
            <rect
              x="858"
              y="14"
              width="254"
              height="202"
              rx="10"
              fill="#1B1F27"
              stroke="rgba(255,255,255,0.09)"
            />
            <text x="874" y="38" fill="#8B95A5" fontSize="11" fontWeight="700">
              4. МОДУЛИ И ИИ-АГЕНТЫ
            </text>
            <rect x="874" y="54" width="222" height="40" rx="6" fill="#232833" stroke="rgba(255,255,255,0.1)" />
            <text x="888" y="78" fill="#F5F7FA" fontSize="12" fontWeight="600">
              Управленческий дашборд P&L
            </text>
            <rect x="874" y="106" width="222" height="40" rx="6" fill="#232833" stroke="rgba(255,255,255,0.1)" />
            <text x="888" y="130" fill="#D1D5DB" fontSize="12" fontWeight="500">
              Автозаказ и алерты маржи
            </text>
            <rect x="874" y="158" width="222" height="40" rx="6" fill="#232833" stroke="rgba(56,189,248,0.35)" />
            <text x="888" y="182" fill="#7DD3FC" fontSize="12" fontWeight="600">
              ИИ-агенты (RO Views + MCP)
            </text>
          </svg>
        </div>
      </section>

      {/* Entities & Relationships Grid */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="carbon-card rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#38BDF8]" />
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
              Основные сущности и взаимосвязи БД
            </h3>
          </div>
          <div className="mt-4 divide-y divide-white/[0.06]">
            {ENTITIES.map((e) => (
              <div key={e.name} className="py-3.5 first:pt-1 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="code-mono text-xs font-semibold text-[#7DD3FC]">{e.name}</span>
                  <span className="text-xs font-medium text-[#F5F7FA]">{e.role}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#9CA3AF]">{e.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Integration & FIFO mechanics */}
        <div className="space-y-5 lg:col-span-5">
          <div className="carbon-card rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-[#4ADE80]" />
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                Интеграция Ozon и Wildberries
              </h3>
            </div>
            <ul className="mt-3.5 space-y-2.5 text-xs leading-relaxed text-[#9CA3AF]">
              <li>
                <strong className="text-[#F5F7FA]">Два контура съёма:</strong> оперативные заказы
                раз в 15–30 мин + финансовые отчёты каждый час и ночная сверка за скользящие 14–30
                дней.
              </li>
              <li>
                <strong className="text-[#F5F7FA]">Идемпотентность:</strong> ключ{" "}
                <span className="code-mono text-[#CBD5E1]">
                  (marketplace_id, entity_type, external_event_id, payload_hash)
                </span>
                . Повтор без изменений — no-op.
              </li>
              <li>
                <strong className="text-[#F5F7FA]">Правки задним числом:</strong> новый{" "}
                <span className="code-mono text-[#CBD5E1]">payload_hash</span> создаёт версию
                события и запускает атомарный пересчёт{" "}
                <span className="code-mono text-[#CBD5E1]">fifo_allocations</span> по затронутому{" "}
                <span className="code-mono text-[#CBD5E1]">product_id</span>.
              </li>
            </ul>
          </div>

          <div className="carbon-card rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#FBBF24]" />
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
                Защита от искажения цифр
              </h3>
            </div>
            <ul className="mt-3.5 space-y-2.5 text-xs leading-relaxed text-[#9CA3AF]">
              <li>
                <strong className="text-[#F5F7FA]">Балансовое тождество:</strong>{" "}
                <span className="code-mono text-[#4ADE80]">
                  Закуплено == COGS + Остатки
                </span>{" "}
                проверяется на каждом срезе.
              </li>
              <li>
                <strong className="text-[#F5F7FA]">Без SQL fan-out:</strong> агрегация{" "}
                <span className="code-mono text-[#CBD5E1]">fifo_allocations</span> и{" "}
                <span className="code-mono text-[#CBD5E1]">expenses</span> вынесена в отдельные CTE
                до объединения.
              </li>
              <li>
                <strong className="text-[#F5F7FA]">Непрямые расходы:</strong> целевая витрина{" "}
                <span className="code-mono text-[#CBD5E1]">v_daily_product_pnl</span> использует{" "}
                <span className="code-mono text-[#CBD5E1]">FULL OUTER JOIN</span>, чтобы реклама и
                хранение без <span className="code-mono text-[#CBD5E1]">sale_id</span> не терялись.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Modularity Table */}
      <section className="carbon-card overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-6 py-4">
          <GitBranch className="h-4 w-4 text-[#4ADE80]" />
          <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
            Подключение новых модулей без переработки ядра
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A8291]">
                <th className="px-6 py-3">Будущий модуль</th>
                <th className="px-4 py-3">Точка подключения</th>
                <th className="px-6 py-3">Что не требует переделки</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {MODULES.map((m) => (
                <tr key={m.module} className="hover:bg-[#232833]/60">
                  <td className="px-6 py-3.5 font-semibold text-[#F5F7FA]">{m.module}</td>
                  <td className="px-4 py-3.5 text-[#CBD5E1]">{m.connects}</td>
                  <td className="px-6 py-3.5 text-[#9CA3AF]">{m.untouched}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Full SQL DDL */}
      <section className="carbon-card overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#38BDF8]" />
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
              Целевая схема БД (<span className="code-mono text-xs text-[#7DD3FC]">docs/schema.sql</span>)
            </h3>
          </div>
          <button
            type="button"
            onClick={copySql}
            className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#232833] px-3 py-1.5 text-xs font-medium text-[#D1D5DB] hover:border-white/[0.2] hover:text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Скопировано" : "Копировать SQL"}
          </button>
        </div>
        <div className="p-5">
          <pre className="code-mono max-h-[460px] overflow-auto rounded-xl border border-white/[0.08] bg-[#13161C] p-4 text-[11px] leading-relaxed text-[#CBD5E1]">
            {schemaSql || "Загрузка docs/schema.sql..."}
          </pre>
        </div>
      </section>
    </div>
  );
}
