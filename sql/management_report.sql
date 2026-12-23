-- Управленческий отчёт по товарам и маркетплейсам за выбранный период.
-- Ключевая особенность: себестоимость (fifo_allocations) и расходы (expenses)
-- предварительно агрегируются в независимых CTE по sale_id, чтобы исключить
-- fan-out дублирование строк при объединении нескольких партий и нескольких статей расхода.
--
-- Параметры:
--   :date_from        (TEXT YYYY-MM-DD или NULL)
--   :date_to          (TEXT YYYY-MM-DD или NULL)
--   :marketplace_code (TEXT 'ozon'/'wb' или NULL)
--   :product_id       (INTEGER или NULL)

WITH cogs_by_sale AS (
    SELECT
        sale_id,
        SUM(qty * unit_cost) AS cogs
    FROM fifo_allocations
    GROUP BY sale_id
),
expenses_by_sale AS (
    SELECT
        sale_id,
        SUM(CASE WHEN category = 'commission' THEN amount ELSE 0 END) AS commission,
        SUM(CASE WHEN category = 'logistics'  THEN amount ELSE 0 END) AS logistics,
        SUM(CASE WHEN category = 'ads'        THEN amount ELSE 0 END) AS ads,
        SUM(amount) AS expenses_total
    FROM expenses
    GROUP BY sale_id
)
SELECT
    m.code AS marketplace_code,
    m.name AS marketplace_name,
    p.id AS product_id,
    p.internal_sku,
    p.name AS product_name,
    COUNT(s.id) AS orders_count,
    SUM(s.qty) AS units_sold,
    ROUND(SUM(s.qty * s.unit_price), 2) AS revenue,
    ROUND(COALESCE(SUM(c.cogs), 0), 2) AS cogs,
    ROUND(COALESCE(SUM(e.commission), 0), 2) AS commission,
    ROUND(COALESCE(SUM(e.logistics), 0), 2) AS logistics,
    ROUND(COALESCE(SUM(e.ads), 0), 2) AS ads,
    ROUND(COALESCE(SUM(e.expenses_total), 0), 2) AS expenses_total,
    ROUND(
        SUM(s.qty * s.unit_price)
        - COALESCE(SUM(c.cogs), 0)
        - COALESCE(SUM(e.expenses_total), 0),
        2
    ) AS net_profit,
    CASE
        WHEN SUM(s.qty * s.unit_price) > 0 THEN
            ROUND(
                (
                    SUM(s.qty * s.unit_price)
                    - COALESCE(SUM(c.cogs), 0)
                    - COALESCE(SUM(e.expenses_total), 0)
                ) * 100.0 / SUM(s.qty * s.unit_price),
                2
            )
        ELSE 0.0
    END AS margin_pct
FROM sales s
JOIN marketplaces m ON m.id = s.marketplace_id
JOIN products p ON p.id = s.product_id
LEFT JOIN cogs_by_sale c ON c.sale_id = s.id
LEFT JOIN expenses_by_sale e ON e.sale_id = s.id
WHERE (:date_from IS NULL OR s.sale_date >= :date_from)
  AND (:date_to IS NULL OR s.sale_date <= :date_to)
  AND (:marketplace_code IS NULL OR m.code = :marketplace_code)
  AND (:product_id IS NULL OR p.id = :product_id)
GROUP BY m.code, m.name, p.id, p.internal_sku, p.name
ORDER BY net_profit DESC, marketplace_code ASC, p.id ASC;
