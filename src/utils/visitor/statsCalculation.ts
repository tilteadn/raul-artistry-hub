
import type { MonthlyData, VisitorData, VisitorStatsSummary } from "./types";

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** "2026-12" → "Dic 26". */
export const formatMonthKey = (key: string): string => {
  const [year, month] = key.split("-");
  const index = Number(month) - 1;
  if (!year || !(index >= 0 && index < 12)) return key;
  return `${MONTHS[index]} ${year.slice(-2)}`;
};

/** The last 12 months ending with the one containing `now`, all at zero. */
const emptyMonths = (now: Date): MonthlyData[] =>
  Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { month: formatMonthKey(key), visits: 0 };
  });

// Function to get empty stats when no data is available
export const getEmptyStats = (now: Date = new Date()): VisitorData => ({
  totalVisits: 0,
  currentMonthVisits: 0,
  previousMonthSamePeriod: 0,
  visitIncrease: null,
  topCountries: [],
  topCities: [],
  monthlyData: emptyMonths(now),
});

/**
 * Change against the same stretch of last month. With nothing to compare
 * against there is no meaningful percentage, so it is null rather than a
 * made-up +100%.
 */
export const computeVisitIncrease = (current: number, previous: number): number | null =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

const share = (visits: number, total: number) => (total > 0 ? (visits / total) * 100 : 0);

/** Turns the visitor_stats_summary() payload into what the panel shows. */
export const buildVisitorData = (summary: VisitorStatsSummary): VisitorData => {
  const total = Number(summary.total_visits) || 0;
  const current = Number(summary.current_month_visits) || 0;
  const previous = Number(summary.previous_month_same_period) || 0;

  return {
    totalVisits: total,
    currentMonthVisits: current,
    previousMonthSamePeriod: previous,
    visitIncrease: computeVisitIncrease(current, previous),
    topCountries: (summary.countries ?? []).map(({ country, visits }) => ({
      country,
      visits: Number(visits),
      percentage: share(Number(visits), total),
    })),
    topCities: (summary.cities ?? []).map(({ city, country, visits }) => ({
      city,
      country,
      visits: Number(visits),
      percentage: share(Number(visits), total),
    })),
    monthlyData: (summary.monthly ?? []).map(({ month, visits }) => ({
      month: formatMonthKey(month),
      visits: Number(visits),
    })),
  };
};
