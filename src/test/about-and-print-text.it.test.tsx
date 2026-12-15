/**
 * - A print's long description is a short summary on the store card and a
 *   formatted list on the print's page.
 * - The "Sobre mí" biography and CV come from the database, fall back to the
 *   built-in text, and are edited and saved from the admin.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const db = vi.hoisted(() => ({
  row: null as null | { value: unknown },
  readError: null as null | { message: string },
  upserts: [] as unknown[],
  upsertRows: [{ key: "about" }] as Array<{ key: string }>,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: db.row, error: db.readError }) }),
      }),
      upsert: (values: unknown) => {
        db.upserts.push(values);
        return { select: async () => ({ data: db.upsertRows, error: null }) };
      },
    }),
  },
}));

import AboutMe from "@/pages/AboutMe";
import AboutEditorTab from "@/components/admin/AboutEditorTab";
import PrintDetailsText, { parsePrintDetails, printDetailsSummary } from "@/components/store/PrintDetailsText";
import { cleanAboutContent, parseAboutContent, DEFAULT_ABOUT } from "@/utils/artist/aboutService";
import { Toaster } from "@/components/ui/sonner";

const DETAILS =
  "Reproducción Fine Art de alta fidelidad. Cada ejemplar se imprime a mano.\n" +
  "• Técnica: Impresión Giclée.\n" +
  "• Formatos disponibles (medida total del papel):\n" +
  "\t• 70 x 60 cm — 185 €\n" +
  "• Plazo de entrega: 5 a 7 días.";

const renderPage = (ui: React.ReactNode) =>
  render(
    <HelmetProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          {ui}
          <Toaster />
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );

beforeEach(() => {
  db.row = null;
  db.readError = null;
  db.upserts = [];
  db.upsertRows = [{ key: "about" }];
});

describe("Descripción de una lámina", () => {
  it("splits intro, bullet items with bold labels and indented sub-items", () => {
    const parsed = parsePrintDetails(DETAILS);
    expect(parsed.paragraphs).toEqual(["Reproducción Fine Art de alta fidelidad. Cada ejemplar se imprime a mano."]);
    expect(parsed.items).toEqual([
      { label: "Técnica", text: "Impresión Giclée.", children: [] },
      { label: "Formatos disponibles (medida total del papel)", text: "", children: ["70 x 60 cm — 185 €"] },
      { label: "Plazo de entrega", text: "5 a 7 días.", children: [] },
    ]);
  });

  it("uses only the intro on the store card", () => {
    expect(printDetailsSummary(DETAILS)).toBe(
      "Reproducción Fine Art de alta fidelidad. Cada ejemplar se imprime a mano."
    );
  });

  it("renders a list on the print's page", () => {
    render(<PrintDetailsText text={DETAILS} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0].textContent).toBe("Técnica: Impresión Giclée.");
    expect(within(items[1]).getByText("70 x 60 cm — 185 €")).toBeTruthy();
  });
});

describe("Sobre mí", () => {
  it("shows the built-in biography and CV when nothing is saved", async () => {
    renderPage(<AboutMe />);
    expect(await screen.findByText(/Pintar y dibujar es mi VIDA/)).toBeTruthy();
  });

  it("shows what was saved from the admin", async () => {
    db.row = {
      value: { biography: "Bio nueva.\n\nSegundo párrafo.", sections: [{ title: "PREMIOS", items: [{ year: "2026", content: "Premio X" }] }] },
    };
    const user = userEvent.setup();
    renderPage(<AboutMe />);
    expect(await screen.findByText("Bio nueva.")).toBeTruthy();
    expect(screen.getByText("Segundo párrafo.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Curriculum/ }));
    expect(await screen.findByText("Premio X")).toBeTruthy();
    expect(screen.getByText("PREMIOS")).toBeTruthy();
  });

  it("falls back to the built-in text when the saved value is malformed", () => {
    expect(parseAboutContent("basura")).toBe(DEFAULT_ABOUT);
    expect(parseAboutContent({ biography: 3, sections: "x" })).toEqual(DEFAULT_ABOUT);
  });

  it("drops empty entries and sections when saving", () => {
    expect(
      cleanAboutContent({
        biography: "  Hola  ",
        sections: [
          { title: " A ", items: [{ year: " ", content: " uno " }, { year: "2020", content: "  " }] },
          { title: "", items: [{ content: "" }] },
        ],
      })
    ).toEqual({ biography: "Hola", sections: [{ title: "A", items: [{ content: "uno" }] }] });
  });
});

describe("Admin: editar Sobre mí", () => {
  it("edits the biography and a CV entry, adds an entry and saves", async () => {
    db.row = {
      value: { biography: "Bio.", sections: [{ title: "PREMIOS", items: [{ year: "2020", content: "Premio A" }] }] },
    };
    const user = userEvent.setup();
    renderPage(<AboutEditorTab />);

    const bio = await screen.findByLabelText(/Deja una línea en blanco/);
    await user.clear(bio);
    await user.type(bio, "Bio editada.");

    await user.clear(screen.getByLabelText("Texto de la entrada 1 de PREMIOS"));
    await user.type(screen.getByLabelText("Texto de la entrada 1 de PREMIOS"), "Premio B");
    await user.click(screen.getByRole("button", { name: "Añadir entrada" }));
    await user.type(screen.getByLabelText("Año de la entrada 2 de PREMIOS"), "2026");
    await user.type(screen.getByLabelText("Texto de la entrada 2 de PREMIOS"), "Premio C");

    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(db.upserts).toHaveLength(1));
    expect(db.upserts[0]).toMatchObject({
      key: "about",
      value: {
        biography: "Bio editada.",
        sections: [{ title: "PREMIOS", items: [{ year: "2020", content: "Premio B" }, { year: "2026", content: "Premio C" }] }],
      },
    });
    expect(await screen.findByText("Todo guardado")).toBeTruthy();
  });

  it("reorders sections", async () => {
    db.row = {
      value: { biography: "", sections: [{ title: "UNO", items: [] }, { title: "DOS", items: [] }] },
    };
    const user = userEvent.setup();
    renderPage(<AboutEditorTab />);
    await user.click(await screen.findByRole("button", { name: "Bajar la sección UNO" }));
    const titles = screen.getAllByLabelText(/Título de la sección/).map((i) => (i as HTMLInputElement).value);
    expect(titles).toEqual(["DOS", "UNO"]);
  });

  it("reports a failed save and keeps the changes", async () => {
    db.upsertRows = [];
    const user = userEvent.setup();
    renderPage(<AboutEditorTab />);
    const bio = await screen.findByLabelText(/Deja una línea en blanco/);
    await user.type(bio, " más");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("No se pudo guardar")).toBeTruthy();
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
  });
});
