/**
 * Integration tests for the admin upload flow: Admin page + auth hook +
 * AdminPanel + AddArtworkForm + toasts, with Supabase and the artwork service
 * replaced by fakes.
 *
 * They pin down the bugs found on 2026-12-13:
 *  - an account that can sign in but is not in admin_users saw the panel and
 *    had every upload silently rejected by RLS;
 *  - the form reported "Obra añadida correctamente" before the save finished,
 *    and the real error went to a toast viewport that was never mounted;
 *  - a new collection did not show up until the page was reloaded.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/sonner";
import { Toaster as ToastViewport } from "@/components/ui/toaster";
import type { Artwork, Collection } from "@/types/artwork";

// ---------------------------------------------------------------- fakes

const auth = vi.hoisted(() => ({
  userId: "user-1" as string | null,
  isAdmin: true,
  listeners: [] as Array<(event: string, session: unknown) => void>,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: auth.userId ? { user: { id: auth.userId } } : null },
      })),
      onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
        auth.listeners.push(cb);
        return { data: { subscription: { unsubscribe: () => {} } } };
      }),
      updateUser: vi.fn(async () => ({ data: {}, error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(async () => ({ error: null })),
    },
    rpc: vi.fn(async (fn: string) =>
      fn === "is_admin" ? { data: auth.isAdmin, error: null } : { data: null, error: { message: "unknown rpc" } }
    ),
  },
}));

const db = vi.hoisted(() => ({
  artworks: [] as Artwork[],
  rejectWith: null as unknown,
}));

vi.mock("@/utils/artwork/artworkService", () => ({
  getImageUrl: (url: string | File) => (typeof url === "string" ? url : "blob:test"),
  getPaginatedArtworks: vi.fn(async () => ({
    artworks: db.artworks,
    total: db.artworks.length,
    totalPages: 1,
  })),
  getCollections: vi.fn(async (): Promise<Collection[]> =>
    Array.from(new Set(db.artworks.map((a) => a.collection))).map((name) => ({ id: name, name }))
  ),
  saveArtwork: vi.fn(async (artwork: Artwork) => {
    if (db.rejectWith) throw db.rejectWith;
    db.artworks = [{ ...artwork, imageUrl: "https://example.test/img.jpg" }, ...db.artworks];
    return artwork;
  }),
  updateArtwork: vi.fn(),
  deleteArtwork: vi.fn(),
  getAllArtworks: vi.fn(async () => db.artworks),
}));

import Admin from "@/pages/Admin";
import * as artworkService from "@/utils/artwork/artworkService";

// ---------------------------------------------------------------- helpers

const seedArtwork = (title: string, collection: string): Artwork => ({
  id: `${title}-id`,
  title,
  collection,
  imageUrl: "https://example.test/seed.jpg",
  createdAt: new Date("2025-01-01"),
});

const renderAdmin = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <Admin />
        <Toaster />
        <ToastViewport />
      </MemoryRouter>
    </HelmetProvider>
  );

const openAddDialogAndFill = async (title: string, collection: string) => {
  const user = userEvent.setup();
  // Wait for the first load, as a person would, before opening the dialog.
  await screen.findByText("Mar en calma");
  await user.click(screen.getByRole("button", { name: /Añadir Obra/i }));
  const dialog = await screen.findByRole("dialog");

  await user.type(within(dialog).getByLabelText(/Título/), title);
  await user.type(within(dialog).getByLabelText(/Colección/), collection);
  const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(fileInput, new File(["x"], "obra.jpg", { type: "image/jpeg" }));

  return { user, dialog };
};

beforeEach(() => {
  auth.listeners = [];
  auth.userId = "user-1";
  auth.isAdmin = true;
  db.artworks = [seedArtwork("Mar en calma", "Mares")];
  db.rejectWith = null;
});

// ---------------------------------------------------------------- tests

describe("Admin: cuenta sin permisos", () => {
  it("shows a no-permission notice instead of the panel, and loads nothing", async () => {
    auth.isAdmin = false;
    renderAdmin();

    expect(await screen.findByText(/no tiene permisos de administración/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Añadir Obra/i })).toBeNull();
    expect(artworkService.getPaginatedArtworks).not.toHaveBeenCalled();
  });
});

describe("Admin: subir una obra", () => {
  it("reports the real error and keeps the form open when the database rejects the save", async () => {
    db.rejectWith = new Error(
      "Failed to save artwork: new row violates row-level security policy"
    );
    renderAdmin();

    const { user, dialog } = await openAddDialogAndFill("Obra nueva", "Mares");
    await user.click(within(dialog).getByRole("button", { name: /Añadir obra/i }));

    expect(await screen.findByText(/no tiene permisos de administración/i)).toBeTruthy();
    expect(screen.queryByText(/Obra añadida correctamente/i)).toBeNull();
    // Still open, with what the user typed.
    const stillOpen = screen.getByRole("dialog");
    expect((within(stillOpen).getByLabelText(/Título/) as HTMLInputElement).value).toBe("Obra nueva");
  });

  it("only reports success after the save resolves, then closes the dialog and lists the artwork", async () => {
    renderAdmin();

    const { user, dialog } = await openAddDialogAndFill("Obra nueva", "Mares");
    await user.click(within(dialog).getByRole("button", { name: /Añadir obra/i }));

    expect(await screen.findByText(/Obra añadida correctamente/i)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("Obra nueva")).toBeTruthy();
    expect(artworkService.saveArtwork).toHaveBeenCalledTimes(1);
  });

  it("makes a newly created collection available without reloading the page", async () => {
    renderAdmin();
    await screen.findByText("Mar en calma");

    const { user, dialog } = await openAddDialogAndFill("Primera de la serie", "Colección nueva");
    await user.click(within(dialog).getByRole("button", { name: /Añadir obra/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Collections were reloaded after the write...
    await waitFor(() => expect(artworkService.getCollections).toHaveBeenCalledTimes(2));

    // ...and the new one is offered the next time an artwork is added.
    await user.click(screen.getByRole("button", { name: /Añadir Obra/i }));
    const again = await screen.findByRole("dialog");
    const options = Array.from(again.querySelectorAll("datalist option")).map(
      (o) => (o as HTMLOptionElement).value
    );
    expect(options).toEqual(expect.arrayContaining(["Mares", "Colección nueva"]));
  });
});

