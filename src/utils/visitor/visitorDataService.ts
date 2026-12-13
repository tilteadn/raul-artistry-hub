import { supabase } from "@/integrations/supabase/client";
import type { VisitorData, VisitorStatsSummary } from "./types";
import { buildVisitorData } from "./statsCalculation";

const adminTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Madrid";
  } catch {
    return "Europe/Madrid";
  }
};

/**
 * Totals are computed in the database by visitor_stats_summary() over every
 * row. Downloading the rows instead stopped at PostgREST's 1000-row cap.
 */
export async function calculateVisitorStats(): Promise<VisitorData> {
  const { data, error } = await supabase.rpc("visitor_stats_summary", {
    p_tz: adminTimeZone(),
  });

  if (error) {
    console.error("Error loading visitor stats:", error);
    throw error;
  }

  return buildVisitorData(data as unknown as VisitorStatsSummary);
}
