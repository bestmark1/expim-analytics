import { RefreshCw, Gauge, Shield, Bot, Lightbulb } from "lucide-react";

const IMPROVEMENTS = [
  {
    num: "01",
    title: "Возвраты, невыкупы и списание брака",
    value:
      "На WB и Ozon возвраты достигают 20–50%. Без учёта обратной логистики и разделения «возврат в продаваемую партию (is_sellable=true) vs брак» прибыль на дашборде завышается на десятки процентов.",
  },
  {
    num: "02",
    title: "Непрямые расходы, налоги (УСН/НДС) и разрыв P&L vs ДДС",
    value:
      "Хранение, платная приёмка, штрафы, общая реклама и ОХР приходят не на конкретный заказ. Плюс маркетплейсы платят с лагом — бизнес может быть прибыльным по P&L и попасть в кассовый разрыв.",
  },
  {
    num: "03",
    title: "Многоскладской учёт и «товар в пути»",
    value:
      "Капитал разбит между своим складом, FBO Ozon/WB и транзитом к клиенту/обратно. Без отслеживания Days of Supply по каждому складу карточки уходят в out-of-stock и теряют органику.",
  },
  {
    num: "04",
    title: "Единая политика дат (заказ vs выкуп vs выплата)",
    value:
      "Заказ 30 ноября, выкуп 3 декабря и выплата 10 декабря попадают в разные месяцы. Фиксация метода начисления и сверка с расчётным счётом снимают конфликт «почему прибыль не равна деньгам в банке».",
  },
  {
    num: "05",
    title: "Автоматический радар «красных зон»",
    value:
      "При 300+ SKU руководитель не просматривает таблицы вручную. Система сама выносит 3–5 сигналов: убыточные карточки после роста ДРР/логистики, остаток < 7 дней продаж и несмапленные SKU.",
  },
];

export function OperationsView() {
  return (
    <div className="space-y-6">
      <section className="carbon-card rounded-2xl p-6">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#22C55E]/12 px-2.5 py-1 text-[11px] font-semibold text-[#4ADE80]">
          Задание №3 · Развитие системы и промышленная эксплуатация
        </span>
        <h2 className="mt-2.5 text-xl font-bold tracking-[-0.025em] text-[#F5F7FA]">
          От локального прототипа к надёжному инструменту товарного бизнеса
        </h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#9CA3AF]">
          Пять ключевых направлений вывода системы в продакшн: устойчивые интеграции Ozon/WB,
          ускорение тяжёлых отчётов с 40 с до &lt; 2 с, fail-closed защита финансовых цифр при
          релизах, инженерный процесс с ИИ и приоритетные бизнес-доработки.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Integrations */}
        <section className="carbon-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <RefreshCw className="h-4 w-4 text-[#38BDF8]" />
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
              1. Интеграции с Ozon и Wildberries
            </h3>
          </div>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#9CA3AF]">
            <div>
              <strong className="text-[#F5F7FA]">Автоматический съём:</strong> изолированные воркеры
              по площадкам (Temporal / Celery Beat) с per-API rate limiter и backoff на 429/5xx.
              Заказы — каждые 15–30 мин, финансы — каждый час + ночное скользящее окно 14–30 дней.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Повторные операции:</strong> сырой слой{" "}
              <span className="code-mono text-[#CBD5E1]">mp_raw_events</span> с уникальным{" "}
              <span className="code-mono text-[#CBD5E1]">payload_hash</span> (SHA-256) +
              идемпотентные upsert-ключи. Совпал хэш — no-op.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Правки за прошлый период:</strong> новая версия
              сырого события → аудит-дельта «было/стало» → пересчёт FIFO и дневных витрин от{" "}
              <span className="code-mono text-[#CBD5E1]">min(event_date)</span>. Закрытые месяцы
              защищены <span className="code-mono text-[#CBD5E1]">closed_periods</span>.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Контроль полноты:</strong> ночная reconciliation-сверка
              итоговых сумм с отчётами реализации Ozon/WB (алерт при расхождении &gt; 1 ₽),
              мониторинг <span className="code-mono text-[#CBD5E1]">sync_runs</span> и явный баннер
              при наличии <span className="code-mono text-[#CBD5E1]">unmapped</span> SKU.
            </div>
          </div>
        </section>

        {/* 2. Performance 40s -> <2s */}
        <section className="carbon-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <Gauge className="h-4 w-4 text-[#FBBF24]" />
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
              2. Производительность: отчёт 40 с → &lt; 2 с
            </h3>
          </div>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#9CA3AF]">
            <div>
              <strong className="text-[#F5F7FA]">Сначала диагностика:</strong>{" "}
              <span className="code-mono text-[#CBD5E1]">EXPLAIN (ANALYZE, BUFFERS)</span> (Seq Scan,
              Sort на диске, N+1, fan-out), разбивка времени БД vs Python vs сеть, проверка
              блокировок в <span className="code-mono text-[#CBD5E1]">pg_stat_activity</span> и
              исключение пересчёта FIFO на чтении.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Предрасчитанные витрины (Daily Rollup):</strong>{" "}
              дневные агрегаты по <span className="code-mono text-[#CBD5E1]">(date, mp, sku)</span>{" "}
              обновляются инкрементально после синка — дашборд читает тысячи строк вместо миллионов.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Индексы, партиции и кэш:</strong> партиционирование{" "}
              <span className="code-mono text-[#CBD5E1]">RANGE (sale_date)</span>, покрывающие
              индексы, материализованная проекция{" "}
              <span className="code-mono text-[#CBD5E1]">fifo_allocations</span> и кэш закрытых
              месяцев в Redis (&lt; 50 мс). При росте &gt; десятков млн строк — вынос OLAP в
              ClickHouse.
            </div>
          </div>
        </section>

        {/* 3. Stability & CI/CD */}
        <section className="carbon-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#4ADE80]" />
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
              3. Стабильность, CI/CD и защита цифр
            </h3>
          </div>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#9CA3AF]">
            <div>
              <strong className="text-[#F5F7FA]">Пирамида тестов и CI/CD-гейт:</strong> unit на FIFO
              и граничные даты + golden-срезы + мутационные тесты (проверка отлова SQL fan-out) +
              тест миграций Alembic <span className="code-mono text-[#CBD5E1]">up/down</span> +
              ruff / typecheck / сборка фронта.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Выкат и откат:</strong> миграции expand-and-contract
              без простоя, автоматический <span className="code-mono text-[#CBD5E1]">pg_dump -Fc</span>{" "}
              + <span className="code-mono text-[#CBD5E1]">pg_restore -l</span> перед миграцией,
              PITR (WAL archiving), версионированные образы и rolling/blue-green откат.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Защита от неверных финансов:</strong> Shadow
              Diff-прогон новой версии на копии прода (расхождение &gt; 0.01 ₽ блокирует релиз) +
              fail-closed Data Quality гейты (баланс, отсутствие отрицательных остатков,{" "}
              <span className="code-mono text-[#CBD5E1]">unmapped == 0</span>).
            </div>
          </div>
        </section>

        {/* 4. Working with AI */}
        <section className="carbon-card rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <Bot className="h-4 w-4 text-[#A78BFA]" />
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
              4. Работа с ИИ при выполнении задания
            </h3>
          </div>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#9CA3AF]">
            <div>
              <strong className="text-[#F5F7FA]">Процесс:</strong> единый контракт метрик (
              <span className="code-mono text-[#CBD5E1]">GLOSSARY.md</span>), локальный гейт{" "}
              <span className="code-mono text-[#CBD5E1]">scripts/verify.py</span>, отдельное
              независимое ревью кода субагентом по протоколу P1/P2 (без самоприёмки), аудит дизайна
              через Creative Director + Design Engineering скиллы и живая проверка в Chrome.
            </div>
            <div>
              <strong className="text-[#F5F7FA]">Реальные ошибки ИИ, пойманные до сдачи:</strong>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>
                  <span className="code-mono text-[#FB7185]">P1</span> Python 3.13{" "}
                  <span className="code-mono">fromisoformat</span> пропускал{" "}
                  <span className="code-mono">20251201</span> и ломал лексикографический FIFO —
                  закрыто строгим regex <span className="code-mono">YYYY-MM-DD</span>.
                </li>
                <li>
                  <span className="code-mono text-[#FB7185]">P1</span> Расхождение округления ответа{" "}
                  <span className="code-mono">POST /api/sales</span> с БД и обрезание копеек в{" "}
                  <span className="code-mono">fifo_formula</span> — переведено на{" "}
                  <span className="code-mono">Decimal (ROUND_HALF_UP)</span>.
                </li>
                <li>
                  <span className="code-mono text-[#FB7185]">P1</span> SQLite{" "}
                  <span className="code-mono">LOWER()</span> не дедуплицировал кириллицу — перенесено
                  в Python <span className="code-mono">.casefold()</span>.
                </li>
                <li>
                  <span className="code-mono text-[#FB7185]">P1</span> В{" "}
                  <span className="code-mono">v_daily_product_pnl</span> терялись непрямые расходы —
                  переписано на <span className="code-mono">FULL OUTER JOIN</span>.
                </li>
                <li>
                  <span className="code-mono text-[#FBBF24]">QA</span> Скриншот-проверка в Chrome
                  поймала сдвиг колонок таблицы из-за <span className="code-mono">tr::before</span>{" "}
                  и неверный <span className="code-mono">framework</span> в{" "}
                  <span className="code-mono">vercel.json</span>.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* 5. Five Business Improvements */}
      <section className="carbon-card rounded-2xl p-6">
        <div className="flex items-center gap-2.5">
          <Lightbulb className="h-4 w-4 text-[#FBBF24]" />
          <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[#F5F7FA]">
            5. Что важно предусмотреть для реального товарного бизнеса (5 улучшений)
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {IMPROVEMENTS.map((item) => (
            <div
              key={item.num}
              className="rounded-xl border border-white/[0.07] bg-[#232833]/55 p-4"
            >
              <div className="flex items-baseline gap-2">
                <span className="code-mono text-xs font-semibold text-[#4ADE80]">{item.num}</span>
                <h4 className="text-sm font-semibold text-[#F5F7FA]">{item.title}</h4>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">{item.value}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
