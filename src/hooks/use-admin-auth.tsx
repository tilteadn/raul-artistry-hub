import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const MIN_PASSWORD_LENGTH = 12;

/** Where the password-reset email link points. See supabase/templates/recovery.html. */
export const RESET_PASSWORD_PATH = "/admin/restablecer";

// A single shape rather than a union: the project does not compile with
// strictNullChecks, which discriminated-union narrowing needs.
export interface ResetPasswordResult {
  ok: boolean;
  reason?: "invalid-link" | "rejected";
  message?: string;
}

/**
 * Sets a new password from a password-reset email link, without leaving the
 * user signed in.
 *
 * The email template links to RESET_PASSWORD_PATH with a one-time token hash
 * instead of Supabase's default link, which signs the user in on click.
 * Nothing happens until the form is submitted; then, in one go: the token is
 * exchanged for a short-lived session, the password is changed, and every
 * session of the account is revoked. The user then signs in with the new
 * password.
 *
 * Validate the password before calling this: the token is single-use, so a
 * rejected password means requesting a new email.
 */
export const resetPasswordWithToken = async (
  tokenHash: string,
  password: string
): Promise<ResetPasswordResult> => {
  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });
  if (verifyError) {
    console.error("Recovery token rejected:", verifyError.message);
    return { ok: false, reason: "invalid-link" };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password });

  // Whatever happened, do not leave the recovery session behind. "global"
  // also signs out any other device using this account.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) {
    console.error("Sign out after reset failed:", signOutError.message);
    await supabase.auth.signOut({ scope: "local" });
  }

  if (updateError) {
    console.error("Update password error:", updateError.message);
    return { ok: false, reason: "rejected", message: updateError.message };
  }
  return { ok: true };
};

/**
 * Admin authentication backed by real Supabase Auth.
 *
 * Having a session is not enough to use the panel: writes are gated by RLS on
 * public.is_admin(), which checks public.admin_users. An account that can sign
 * in but is not listed there would see the panel and have every save rejected,
 * so isAdmin is resolved from the same function the database uses.
 *
 * Session persistence and token refresh are handled by supabase-js.
 */
export const useAdminAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let checkedUserId: string | null = null;

    const apply = async (userId: string | null) => {
      if (!userId) {
        checkedUserId = null;
        if (!active) return;
        setIsAuthenticated(false);
        setIsAdmin(false);
        setIsLoading(false);
        return;
      }
      // Token refreshes fire auth events too; only re-check on a new user.
      if (userId === checkedUserId) return;
      checkedUserId = userId;

      const { data, error } = await supabase.rpc("is_admin");
      if (!active) return;
      if (error) console.error("Error checking admin role:", error);
      setIsAuthenticated(true);
      setIsAdmin(!error && data === true);
      setIsLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      apply(session?.user.id ?? null);
    });

    // Keep local state in step with sign-in, sign-out and token refresh,
    // including changes made in another tab. Supabase warns against awaiting
    // other supabase calls inside this callback, so defer the check.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => apply(session?.user.id ?? null), 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      setIsLoading(true);

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        // Supabase returns a deliberately vague error for bad credentials;
        // don't leak whether the account exists.
        console.error("Authentication error:", error.message);
        toast.error("Credenciales incorrectas");
        setIsLoading(false);
        return false;
      }

      // isLoading is cleared once the admin check for this session resolves.
      return !!data.session;
    } catch (error) {
      console.error("Authentication error:", error);
      toast.error("Error al iniciar sesión");
      setIsLoading(false);
      return false;
    }
  };

  /**
   * Sends a password-reset email. The response is the same whether or not
   * the address has an account, so the form never reveals which ones exist.
   */
  const requestPasswordReset = async (
    email: string
  ): Promise<"sent" | "rate-limited" | "error"> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${RESET_PASSWORD_PATH}`,
    });
    if (!error) return "sent";
    console.error("Password reset error:", error.message);
    // Supabase's built-in mailer only sends a few emails per hour for the
    // whole project; say so instead of a generic failure.
    const code = (error as { code?: string }).code;
    if (code === "over_email_send_rate_limit" || error.status === 429) return "rate-limited";
    return "error";
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Sign out error:", error);
      toast.error("Error al cerrar sesión");
      return;
    }

    // onAuthStateChange clears isAuthenticated.
  };

  return {
    isAuthenticated,
    isAdmin,
    isLoading,
    login,
    logout,
    requestPasswordReset,
  };
};
