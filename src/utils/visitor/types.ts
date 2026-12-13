
export interface CityData {
  city: string;
  country?: string;
  visits: number;
  /** Share of all visits, not of the city's country. */
  percentage: number;
}

export interface CountryData {
  country: string;
  visits: number;
  /** Share of all visits. */
  percentage: number;
}

export interface MonthlyData {
  /** Short label with the year, e.g. "Dic 26". */
  month: string;
  visits: number;
}

export interface VisitorData {
  totalVisits: number;
  /** From the 1st of this month until now. */
  currentMonthVisits: number;
  /** The previous month, up to the same point in the month as today. */
  previousMonthSamePeriod: number;
  /** Percentage change against previousMonthSamePeriod; null when that is 0. */
  visitIncrease: number | null;
  topCountries: CountryData[];
  topCities: CityData[];
  /** Last 12 months, oldest first. */
  monthlyData: MonthlyData[];
}

/** What public.visitor_stats_summary() returns. */
export interface VisitorStatsSummary {
  total_visits: number;
  current_month_visits: number;
  previous_month_same_period: number;
  monthly: { month: string; visits: number }[];
  countries: { country: string; visits: number }[];
  cities: { city: string; country: string; visits: number }[];
}
