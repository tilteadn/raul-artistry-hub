
import { useState, useEffect } from "react";
import { VisitorStatsSummaryCards } from "./stats/VisitorStatsSummaryCards";
import { VisitorStatsTabs } from "./stats/VisitorStatsTabs";
import { VisitorStatsLoading } from "./stats/VisitorStatsLoading";
import { VisitorStatsEmpty } from "./stats/VisitorStatsEmpty";
import { calculateVisitorStats } from "@/utils/visitorTrackingService";
import type { VisitorData } from "@/utils/visitorTrackingService";
import { toast } from "sonner";

const VisitorStats = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visitData, setVisitData] = useState<VisitorData | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadVisitorStats() {
      try {
        setLoading(true);
        setError(null);
        const stats = await calculateVisitorStats();
        if (!cancelled) setVisitData(stats);
      } catch (err) {
        console.error("Error loading visitor stats:", err);
        if (cancelled) return;
        // No fallback to empty stats here: that used to hide the error
        // behind the "no visits yet" message.
        setVisitData(null);
        setError("Hubo un error al cargar las estadísticas de visitantes.");
        toast.error("Error al cargar las estadísticas de visitas", {
          description: "Pulsa «Reintentar» o recarga la página."
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadVisitorStats();
    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  const handleManualRefresh = () => {
    setRetryCount(count => count + 1);
  };

  if (loading) {
    return <VisitorStatsLoading />;
  }

  if (error) {
    return <VisitorStatsEmpty hasVisitors={false} error={error} onRetry={handleManualRefresh} />;
  }

  if (!visitData || visitData.totalVisits === 0) {
    return <VisitorStatsEmpty hasVisitors={false} onRetry={handleManualRefresh} />;
  }

  return (
    <div className="space-y-6">
      <VisitorStatsSummaryCards visitData={visitData} />
      <VisitorStatsTabs visitData={visitData} />
    </div>
  );
};

export default VisitorStats;
