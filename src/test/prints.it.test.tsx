/**
 * Prints (láminas) are managed apart from originals: their own tab in the
 * store settings with the same filters, a one-tap switch, and an editor for
 * the print's price, size and details. The public store lists them in their
 * own tab and the WhatsApp message names the print and its size.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/sonner";
import type { Artwork } from "@/types/artwork";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { user: { id: "user-1" } } } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    rpc: vi.fn(async () => ({ data: true, error: null })),
  },
}));

const artwork = (title: string, extra: Partial<Artwork> = {}): Artwork => ({
  id: `${title}-id`,
  title,
  collection: title.startsWith("Pool") ? "Pool" : "Mares",
  imageUrl: "https://example.test/a.jpg",
  dimensions: "80x70 cms",
  createdAt: new Date("2025-01-01"),
  forSale: false,
  printForSale: false,
  ...extra,
});

const data = vi.hoisted(() => ({ all: [] as Artwork[], originals: [] as Artwork[], prints: [] as Artwork[] }));

vi.mock("@/utils/store/storeService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/store/storeService")>();
  return {
    ...actual,
    getAllArtworksWithSaleInfo: vi.fn(async () => data.all),
    getStoreArtworks: vi.fn(async () => data.originals),
    getStorePrints: vi.fn(async () => data.prints),
    updateArtworkSale: vi.fn(async () => {}),
  };
});

import AdminStore from "@/pages/AdminStore";
import Store from "@/pages/Store";
import { updateArtworkSale } from "@/utils/store/storeService";
import { parsePrice } from "@/utils/store/price";

const renderPage = (ui: React.ReactNode, path = "/") =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        {ui}
        <Toaster />
      </MemoryRouter>
    </HelmetProvider>
  );

const openPrintsTab = async () => {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("tab", { name: "Láminas" }));
  return user;
};

beforeEach(() => {
  data.all = [
    artwork("Pool I", { forSale: true }),
    artwork("Pool II", { printForSale: true, printPrice: 40, printDimensions: "30x40 cm" }),
    artwork("Mar en calma"),
  ];
  data.originals = [];
  data.prints = [];
});

describe("Configuración de la tienda: láminas", () => {
  it("has its own tab, counted separately from originals", async () => {
    renderPage(<AdminStore />);
    await openPrintsTab();

    expect(await screen.findByText(/obras con lámina a la venta/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pool II: lámina en venta/i })).toBeTruthy();
    // Pool I's original is on sale, but not its print.
    expect(screen.getByRole("button", { name: /Pool I: sin lámina/i })).toBeTruthy();
    expect(screen.getByText("30x40 cm · 40 €")).toBeTruthy();
  });

  it("filters prints like the originals grid", async () => {
    renderPage(<AdminStore />);
    const user = await openPrintsTab();

    await user.click(await screen.findByRole("button", { name: "Con lámina" }));
    expect(screen.queryByRole("button", { name: /Pool I:/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Pool II:/ })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Sin lámina" }));
    expect(screen.queryByRole("button", { name: /Pool II:/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Todas" }));
    await user.type(screen.getByPlaceholderText("Buscar por título"), "mar");
    expect(screen.getByRole("button", { name: /Mar en calma:/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Pool II:/ })).toBeNull();
  });

  it("toggles a print with one tap without touching the original", async () => {
    renderPage(<AdminStore />);
    const user = await openPrintsTab();

    await user.click(await screen.findByRole("button", { name: /Mar en calma: sin lámina/i }));

    expect(updateArtworkSale).toHaveBeenCalledWith("Mar en calma-id", { printForSale: true });
    expect(screen.getByRole("button", { name: /Mar en calma: lámina en venta/i })).toBeTruthy();
  });

  it("edits the print's price, size and details", async () => {
    renderPage(<AdminStore />);
    const user = await openPrintsTab();

    await user.click(await screen.findByRole("button", { name: "Editar lámina de Mar en calma" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/El cuadro original mide 80x70 cms/)).toBeTruthy();

    await user.type(within(dialog).getByLabelText("Precio"), "35,50");
    await user.type(within(dialog).getByLabelText("Tamaño de la lámina"), "21x30 cm");
    await user.type(within(dialog).getByLabelText("Detalles"), "Papel de algodón, firmada");
    await user.click(within(dialog).getByRole("button", { name: "Guardar lámina" }));

    await waitFor(() =>
      expect(updateArtworkSale).toHaveBeenCalledWith("Mar en calma-id", {
        printForSale: true,
        printPrice: 35.5,
        printDimensions: "21x30 cm",
        printDetails: "Papel de algodón, firmada",
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("21x30 cm · 35,5 €")).toBeTruthy();
  });

  it("rejects an invalid price without saving", async () => {
    renderPage(<AdminStore />);
    const user = await openPrintsTab();

    await user.click(await screen.findByRole("button", { name: "Editar lámina de Mar en calma" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Precio"), "cuarenta");
    await user.click(within(dialog).getByRole("button", { name: "Guardar lámina" }));

    expect(within(dialog).getByRole("alert").textContent).toMatch(/solo el número/);
    expect(updateArtworkSale).not.toHaveBeenCalled();
  });
});

describe("Tienda pública: láminas", () => {
  it("lists prints in their own tab with size, price, a link to the print's page and a WhatsApp message about it", async () => {
    data.originals = [artwork("Pool I", { forSale: true, originalPrice: 900 })];
    data.prints = [
      artwork("Pool II", { printForSale: true, printPrice: 40, printDimensions: "30x40 cm", printDetails: "Edición de 50" }),
    ];
    renderPage(<Store />, "/tienda?tipo=laminas");

    const page = await screen.findByRole("link", { name: /^Ver la lámina de "Pool II"/ });
    expect(page.getAttribute("href")).toBe("/tienda/Pool II-id?type=print");
    expect(within(page).getByText(/Lámina · 30x40 cm/)).toBeTruthy();
    expect(within(page).getByText("Edición de 50")).toBeTruthy();
    expect(screen.getByText("40 €")).toBeTruthy();
    const whatsapp = screen.getByRole("link", { name: /WhatsApp sobre la lámina de "Pool II"/ });
    const message = decodeURIComponent(whatsapp.getAttribute("href") ?? "");
    expect(message).toContain('una lámina de 30x40 cm de la obra "Pool II" (40€)');
  });

  it("keeps the originals-only page when no print is on sale", async () => {
    data.originals = [artwork("Pool I", { forSale: true })];
    renderPage(<Store />, "/tienda");

    expect((await screen.findByRole("link", { name: /^Ver "Pool I"/ })).getAttribute("href")).toMatch(/^\/tienda\/[^?]+$/);
    expect(screen.queryByRole("tab", { name: "Láminas" })).toBeNull();
  });
});

describe("parsePrice", () => {
  it.each([
    ["", null],
    ["450", 450],
    ["35,50", 35.5],
    ["1.200", 1200],
    ["1.200,50 €", 1200.5],
    ["cuarenta", undefined],
    ["-5", undefined],
  ])("%j → %j", (raw, expected) => {
    expect(parsePrice(raw)).toBe(expected);
  });
});
