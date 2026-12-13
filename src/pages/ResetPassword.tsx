import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import MetaTags from "@/components/MetaTags";
import SetNewPasswordForm from "@/components/admin/SetNewPasswordForm";
import { Button } from "@/components/ui/button";
import { resetPasswordWithToken } from "@/hooks/use-admin-auth";

/**
 * Landing page of the password-reset email link.
 *
 * Opening it does nothing on its own: no session is created until the new
 * password is submitted (see resetPasswordWithToken). The one-time token
 * arrives as ?token_hash=…&type=recovery, from the email template in
 * supabase/templates/recovery.html.
 */
const ResetPassword = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const tokenHash = params.get("token_hash");
  const isRecoveryLink = !!tokenHash && params.get("type") === "recovery";
  const [linkUsed, setLinkUsed] = useState(false);

  const handleSubmit = async (password: string): Promise<string | null> => {
    if (!tokenHash) return "El enlace no es válido.";

    const result = await resetPasswordWithToken(tokenHash, password);
    if (result.ok) {
      toast.success("Contraseña cambiada", {
        description: "Inicia sesión con tu contraseña nueva.",
      });
      navigate("/admin", { replace: true });
      return null;
    }

    // Either way the token is spent now.
    setLinkUsed(true);
    if (result.reason === "invalid-link") return null;
    return `No se ha podido guardar la contraseña (${result.message ?? "error desconocido"}). Pide un correo nuevo desde el acceso al panel.`;
  };

  const showInvalid = !isRecoveryLink || linkUsed;

  return (
    <div className="min-h-screen">
      <MetaTags
        title="Restablecer contraseña | Raúl Álvarez"
        description="Restablecer la contraseña del panel de administración."
        canonicalUrl="https://raulalvarezpintura.es/admin/restablecer"
      />

      <div className="bg-secondary py-12 md:py-16">
        <div className="container mx-auto px-4 md:px-6">
          <h1 className="font-serif text-3xl md:text-5xl font-medium text-primary text-center">
            Restablecer contraseña
          </h1>
        </div>
      </div>

      <div className="container mx-auto px-4 md:px-6 py-12 md:py-16">
        {showInvalid ? (
          <div role="alert" className="max-w-md mx-auto text-center space-y-4 p-8 rounded-lg bg-secondary/60">
            <p className="font-medium">
              {isRecoveryLink
                ? "Este enlace ha caducado o ya se ha usado."
                : "Este enlace no es válido."}
            </p>
            <p className="text-sm text-muted-foreground">
              Los enlaces para cambiar la contraseña sirven una sola vez y durante una hora. Pide uno
              nuevo con «¿Has olvidado tu contraseña?» en el acceso al panel.
            </p>
            <Button asChild>
              <Link to="/admin">Ir al acceso del panel</Link>
            </Button>
          </div>
        ) : (
          <SetNewPasswordForm onSubmit={handleSubmit} />
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
