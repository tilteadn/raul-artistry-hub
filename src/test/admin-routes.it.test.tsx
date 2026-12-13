/**
 * Integration tests for admin navigation and password reset:
 *  - the store settings live on their own page, /admin/tienda, reachable from
 *    the admin header and gated like the rest of the admin;
 *  - the reset-email link opens /admin/restablecer without signing anyone
 *    in; the one-time token is only used when the new password is submitted,
 *    and every session is revoked afterwards.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/sonner";
import type { Artwork } from "@/types/artwork";

const auth = vi.hoisted(() => ({
  userId: "user-1" as string | null,
  isAdmin: true,
  verifyError: null as null | { message: string },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: auth.userId ? { user: { id: auth.userId } } : null },
      })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(async () => ({ error: null })),
      verifyOtp: vi.fn(async () =>
        auth.verifyError ? { data: {}, error: auth.verifyError } : { data: { session: {} }, error: null }
      ),
      updateUser: vi.fn(async () => ({ data: {}, error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    },
    rpc: vi.fn(async () => ({ data: auth.isAdmin, error: null })),
  },
}));

vi.mock("@/utils/artwork/artworkService", () => ({
  getImageUrl: (url: string) => url,
  getPaginatedArtworks: vi.fn(async () => ({ artworks: [], total: 0, totalPages: 1 })),
  getCollections: vi.fn(async () => []),
  saveArtwork: vi.fn(),
  updateArtwork: vi.fn(),
  deleteArtwork: vi.fn(),
  getAllArtworks: vi.fn(async () => []),
}));

const forSale = (title: string, onSale: boolean): Artwork => ({
  id: `${title}-id`,
  title,
  collection: "Mares",
  imageUrl: "https://example.test/a.jpg",
  createdAt: new Date("2025-01-01"),
  forSale: onSale,
});

vi.mock("@/utils/store/storeService", () => ({
  getAllArtworksWithSaleInfo: vi.fn(async () => [forSale("Mar en calma", true), forSale("Blue", false)]),
  updateArtworkSale: vi.fn(async () => {}),
}));

import Admin from "@/pages/Admin";
import AdminStore from "@/pages/AdminStore";
import ResetPassword from "@/pages/ResetPassword";
import { supabase } from "@/integrations/supabase/client";

const Where = () => <p data-testid="path">{useLocation().pathname}</p>;

const renderAt = (path: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/tienda" element={<AdminStore />} />
          <Route path="/admin/restablecer" element={<ResetPassword />} />
        </Routes>
        <Toaster />
      </MemoryRouter>
    </HelmetProvider>
  );

const saleCount = (n: number, total: number) =>
  screen.findByText(
    (_, el) => el?.tagName === "P" && new RegExp(`${n} de ${total} obras en venta`).test(el.textContent ?? "")
  );

const fillNewPassword = async (password: string, confirm = password) => {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Contraseña nueva"), password);
  await user.type(screen.getByLabelText("Repite la contraseña"), confirm);
  await user.click(screen.getByRole("button", { name: /Guardar contraseña/i }));
};

const RESET_LINK = "/admin/restablecer?token_hash=abc123&type=recovery";

beforeEach(() => {
  auth.userId = "user-1";
  auth.isAdmin = true;
  auth.verifyError = null;
});

describe("Configuración de la tienda", () => {
  it("is linked from the admin header and opens its own page with the sale grid", async () => {
    renderAt("/admin");
    const user = userEvent.setup();

    await user.click(await screen.findByRole("link", { name: /Configuración de la tienda/i }));

    expect(screen.getByTestId("path").textContent).toBe("/admin/tienda");
    expect(await screen.findByRole("heading", { name: /Configuración de la tienda/i })).toBeTruthy();
    expect(await saleCount(1, 2)).toBeTruthy();
    // No longer a tab inside the gallery admin.
    expect(screen.queryByRole("tab", { name: /Tienda/i })).toBeNull();
  });

  it("is not shown to an account without admin rights", async () => {
    auth.isAdmin = false;
    renderAt("/admin/tienda");

    expect(await screen.findByText(/no tiene permisos de administración/i)).toBeTruthy();
    expect(screen.queryByText(/obras en venta/i)).toBeNull();
  });
});

describe("Restablecer contraseña", () => {
  it("asks for the reset email to point at the reset page", async () => {
    auth.userId = null;
    renderAt("/admin");
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/Correo electrónico/i), "admin@example.test");
    await user.click(screen.getByRole("button", { name: /Has olvidado tu contraseña/i }));

    await waitFor(() =>
      expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith("admin@example.test", {
        redirectTo: `${window.location.origin}/admin/restablecer`,
      })
    );
  });

  it("opening the link signs nobody in: it only shows the form", async () => {
    renderAt(RESET_LINK);

    expect(await screen.findByLabelText("Contraseña nueva")).toBeTruthy();
    expect(supabase.auth.verifyOtp).not.toHaveBeenCalled();
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  it("does not spend the one-time link on a password the form already rejects", async () => {
    renderAt(RESET_LINK);

    await fillNewPassword("corta");
    expect((await screen.findByRole("alert")).textContent).toMatch(/al menos 12 caracteres/i);

    await fillNewPassword("x", "y");
    expect(supabase.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("on submit: uses the token, sets the password, signs out everywhere, then asks to log in", async () => {
    renderAt(RESET_LINK);

    await fillNewPassword("una-contraseña-larga");

    await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/admin"));
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc123", type: "recovery" });
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: "una-contraseña-larga" });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "global" });
    expect(await screen.findByText(/Contraseña cambiada/i)).toBeTruthy();

    const order = (fn: unknown) => (fn as { mock: { invocationCallOrder: number[] } }).mock.invocationCallOrder[0];
    expect(order(supabase.auth.verifyOtp)).toBeLessThan(order(supabase.auth.updateUser));
    expect(order(supabase.auth.updateUser)).toBeLessThan(order(supabase.auth.signOut));
  });

  it("explains an expired or used link and does not change anything", async () => {
    auth.verifyError = { message: "Token has expired or is invalid" };
    renderAt(RESET_LINK);

    await fillNewPassword("una-contraseña-larga");

    expect(await screen.findByText(/ha caducado o ya se ha usado/i)).toBeTruthy();
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
    expect(screen.getByTestId("path").textContent).toBe("/admin/restablecer");
  });

  it("rejects a link without a token", async () => {
    renderAt("/admin/restablecer");

    expect(await screen.findByText(/no es válido/i)).toBeTruthy();
    expect(screen.queryByLabelText("Contraseña nueva")).toBeNull();
  });
});
