/**
 * Display order for artworks.
 *
 * Reads go through the artworks_ordered view (see
 * supabase/migrations/20261213150000_series_order.sql), which adds, per
 * artwork, its series (title without the trailing roman numeral), the
 * numeral as a number, and the newest upload date in the series.
 *
 * Series and standalone pieces stay newest-first among themselves, as the
 * galleries always were; within a series, pieces read I, II, III… regardless
 * of the order they were uploaded in. An unnumbered title ("Filium aqua
 * mater") comes first in its series, before "Filium Aqua Mater II".
 *
 * Ordering has to happen in the database, not after fetching, because the
 * galleries are paginated.
 */
export const ARTWORKS_ORDERED_VIEW = "artworks_ordered" as const;

interface Orderable<Q> {
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => Q;
}

export const orderBySeries = <Q extends Orderable<Q>>(query: Q): Q =>
  query
    .order("series_latest", { ascending: false })
    .order("series_key", { ascending: true })
    .order("series_number", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: true });
