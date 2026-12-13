/**
 * Visitor statistics: visits go through the track_visit() RPC, the admin
 * panel reads totals from visitor_stats_summary(), and the cookie choice made
 * in the banner reaches the visit tracker straight away.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const rpc = vi.hoisted(() => vi.fn());
const invoke = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc,
    functions: { invoke },
    from: () => {
      throw new Error("visitor code must not query tables directly");
    },
  },
}));

import {
  buildVisitorData,
  computeVisitIncrease,
  formatMonthKey,
  getEmptyStats,
} from "@/utils/visitor/statsCalculation";
import { trackVisit } from "@/utils/visitor/trackVisit";
import { calculateVisitorStats } from "@/utils/visitor/visitorDataService";
import CookieConsent, { useCookieConsent } from "@/components/CookieConsent";
import VisitorStats from "@/components/VisitorStats";

const summary = {
  total_visits: 200,
  current_month_visits: 10,
  previous_month_same_period: 8,
  monthly: [
    { month: "2025-12", visits: 3 },
    { month: "2026-01", visits: 7 },
  ],
  countries: [
    { country: "Spain", visits: 180 },
    { country: "Germany", visits: 20 },
  ],
  cities: [
    { city: "Madrid", country: "Spain", visits: 100 },
    { city: "Berlin", country: "Germany", visits: 5 },
  ],
};

beforeEach(() => {
  rpc.mockReset();
  invoke.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

describe("stats calculation", () => {
  it("compares with last month only when there is something to compare", () => {
    expect(computeVisitIncrease(10, 8)).toBeCloseTo(25);
    expect(computeVisitIncrease(1, 20)).toBeCloseTo(-95);
    // Used to be +100% even with no visits at all.
    expect(computeVisitIncrease(0, 0)).toBeNull();
    expect(computeVisitIncrease(5, 0)).toBeNull();
  });

  it("labels months with their year", () => {
    expect(formatMonthKey("2026-12")).toBe("Dic 26");
    expect(formatMonthKey("2027-01")).toBe("Ene 27");
  });

  it("gives city and country percentages of all visits", () => {
    const data = buildVisitorData(summary);
    expect(data.totalVisits).toBe(200);
    expect(data.visitIncrease).toBeCloseTo(25);
    expect(data.topCountries[0]).toMatchObject({ country: "Spain", percentage: 90 });
    // Berlin was "100%" of Germany before; it is 2.5% of all visits.
    expect(data.topCities.map((c) => [c.city, c.percentage])).toEqual([
      ["Madrid", 50],
      ["Berlin", 2.5],
    ]);
    expect(data.monthlyData).toEqual([
      { month: "Dic 25", visits: 3 },
      { month: "Ene 26", visits: 7 },
    ]);
  });

  it("empty stats span the last 12 months, across the new year", () => {
    const months = getEmptyStats(new Date(2027, 0, 5)).monthlyData.map((m) => m.month);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("Feb 26");
    expect(months[11]).toBe("Ene 27");
  });
});

describe("recording and reading", () => {
  it("records a visit through track_visit, without created_at", async () => {
    sessionStorage.setItem("visitor_country", "Spain");
    sessionStorage.setItem("visitor_city", "Madrid");
    rpc.mockResolvedValue({ error: null });

    await trackVisit();

    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe("track_visit");
    expect(args).toMatchObject({ p_path: "/", p_country: "Spain", p_city: "Madrid" });
    expect(args).not.toHaveProperty("created_at");
  });

  it("reads totals from visitor_stats_summary with the browser time zone", async () => {
    rpc.mockResolvedValue({ data: summary, error: null });

    const data = await calculateVisitorStats();

    expect(rpc).toHaveBeenCalledWith("visitor_stats_summary", {
      p_tz: expect.any(String),
    });
    expect(data.totalVisits).toBe(200);
  });

  it("shows the error instead of 'no visits yet' when loading fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });

    render(<VisitorStats />);

    expect(await screen.findByText(/error al cargar las estadísticas/i)).toBeTruthy();
    expect(screen.queryByText(/No hay datos de visitas todavía/i)).toBeNull();
    expect(screen.getByRole("button", { name: /Reintentar/i })).toBeTruthy();
  });
});

describe("cookie consent", () => {
  function Tracker() {
    const { consentGiven } = useCookieConsent();
    return <span data-testid="tracker">{String(consentGiven)}</span>;
  }

  it("reaches other components as soon as the banner is accepted", async () => {
    render(
      <>
        <Tracker />
        <CookieConsent />
      </>,
    );
    expect(screen.getByTestId("tracker").textContent).toBe("null");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    });

    expect(screen.getByTestId("tracker").textContent).toBe("true");
    expect(localStorage.getItem("cookie-consent")).toBe("true");
  });
});
