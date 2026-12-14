-- READ-ONLY follow-up on timestamps. Counts per column how many values are
-- whole days, whole minutes, or carry seconds/microseconds. Postgres now()
-- writes microseconds, so "sub_minute" rows were almost certainly written by
-- the app via DEFAULT now(); whole-minute/day rows came from imports.
-- Also buckets by hour of day to see whether times look like IST or UTC.
SELECT jsonb_pretty(jsonb_build_object(
  'search_history.searched_at', (
     SELECT jsonb_build_object(
       'whole_day',  count(*) FILTER (WHERE searched_at = date_trunc('day', searched_at)),
       'whole_minute', count(*) FILTER (WHERE searched_at = date_trunc('minute', searched_at)
                                          AND searched_at <> date_trunc('day', searched_at)),
       'sub_minute', count(*) FILTER (WHERE searched_at <> date_trunc('minute', searched_at)),
       'nulls',      count(*) FILTER (WHERE searched_at IS NULL),
       'by_hour',    (SELECT jsonb_object_agg(h, n ORDER BY h) FROM (
                        SELECT extract(hour FROM searched_at)::int AS h, count(*) AS n
                        FROM search_history WHERE searched_at IS NOT NULL GROUP BY 1) x))
     FROM search_history),
  'product_listings.recorded_at', (
     SELECT jsonb_build_object(
       'whole_day',  count(*) FILTER (WHERE recorded_at = date_trunc('day', recorded_at)),
       'whole_minute', count(*) FILTER (WHERE recorded_at = date_trunc('minute', recorded_at)
                                          AND recorded_at <> date_trunc('day', recorded_at)),
       'sub_minute', count(*) FILTER (WHERE recorded_at <> date_trunc('minute', recorded_at)),
       'nulls',      count(*) FILTER (WHERE recorded_at IS NULL),
       'by_hour',    (SELECT jsonb_object_agg(h, n ORDER BY h) FROM (
                        SELECT extract(hour FROM recorded_at)::int AS h, count(*) AS n
                        FROM product_listings WHERE recorded_at IS NOT NULL GROUP BY 1) x))
     FROM product_listings),
  'price_history.recorded_at', (
     SELECT jsonb_build_object(
       'whole_day',  count(*) FILTER (WHERE recorded_at = date_trunc('day', recorded_at)),
       'sub_day',    count(*) FILTER (WHERE recorded_at <> date_trunc('day', recorded_at)),
       'nulls',      count(*) FILTER (WHERE recorded_at IS NULL))
     FROM price_history),
  'products.created_at_nulls', (SELECT count(*) FROM products WHERE created_at IS NULL)
)) AS timestamp_report;
