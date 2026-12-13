/**
 * Galleries, related artworks and the store read from the artworks_ordered
 * view and sort numbered series by their numeral (I, II, III…), with series
 * newest-first among themselves. The ordering must be applied in the query,
 * before pagination, or a series split across pages would still be shuffled.
 * The numeral parsing itself lives in SQL (migration 20261213150000).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ log: [] as Array<[string, ...unknown[]]> }));

vi.mock("@/integrations/supabase/client", () => {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "neq", "order", "range", "limit"]) {
    builder[method] = (...args: unknown[]) => {
      calls.log.push([method, ...args]);
      return builder;
    };
  }
  // Awaiting the builder resolves the query, like supabase-js.
  builder.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null, count: 0 });
  return {
    supabase: {
      from: (table: string) => {
        calls.log.push(["from", table]);
        return builder;
      },
    },
  };
});

import {
  getAllArtworksFromDb,
  getPaginatedArtworksFromDb,
  getRelatedArtworksFromDb,
} from "@/utils/artwork/supabaseArtworkService";
import { getAllArtworksWithSaleInfo, getStoreArtworks } from "@/utils/store/storeService";

const SERIES_ORDER = [
  ["order", "series_latest", { ascending: false }],
  ["order", "series_key", { ascending: true }],
  ["order", "series_number", { ascending: true, nullsFirst: true }],
  ["order", "created_at", { ascending: true }],
];

const orders = () => calls.log.filter(([m]) => m === "order");

beforeEach(() => {
  calls.log = [];
});

describe("Orden de las series numeradas", () => {
  it("paginates a collection after ordering it by series number", async () => {
    await getPaginatedArtworksFromDb(2, 9, "Pool");

    expect(calls.log[0]).toEqual(["from", "artworks_ordered"]);
    expect(orders()).toEqual(SERIES_ORDER);
    const lastOrder = calls.log.map(([m]) => m).lastIndexOf("order");
    const range = calls.log.findIndex(([m]) => m === "range");
    expect(range).toBeGreaterThan(lastOrder);
    expect(calls.log[range]).toEqual(["range", 9, 17]);
  });

  it.each([
    ["the full gallery", () => getAllArtworksFromDb()],
    ["related artworks", () => getRelatedArtworksFromDb("Pool", "id-1")],
    ["the public store", () => getStoreArtworks()],
    ["the admin sale grid", () => getAllArtworksWithSaleInfo()],
  ])("uses the same order for %s", async (_, load) => {
    await load();

    expect(calls.log[0]).toEqual(["from", "artworks_ordered"]);
    expect(orders()).toEqual(SERIES_ORDER);
  });
});
