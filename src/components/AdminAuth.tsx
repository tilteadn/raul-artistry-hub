import { useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { toast } from "sonner";

import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdminAuth } from "@/hooks/use-admin-auth";

const authFormSchema = z.object({
  email: z.string().email({
    message: "Introduce un correo electrónico válido.",
  }),
  password: z.string().min(6, {
    message: "La contraseña debe tener al menos 6 caracteres.",
  }),
});

type AuthFormValues = z.infer<typeof authFormSchema>;

interface AdminAuthProps {
  onAuthenticated: () => void;
}

const AdminAuth = ({ onAuthenticated }: AdminAuthProps) => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login, requestPasswordReset } = useAdminAuth();
  const [isSendingReset, setIsSendingReset] = useState(false);

  const form = useForm<AuthFormValues>({
    resolver: zodResolver(authFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const togglePasswordVisibility = () => {
    setIsPasswordVisible(!isPasswordVisible);
  };

  const onSubmit = async (data: AuthFormValues) => {
    setIsLoading(true);
    
    try {
      const isSuccessful = await login(data.email, data.password);

      if (isSuccessful) {
        toast.success("Inicio de sesión exitoso");
        onAuthenticated();
      }
    } catch (error) {
      console.error("Authentication error:", error);
      toast.error("Error al iniciar sesión");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const valid = await form.trigger("email");
    if (!valid) {
      toast.error("Escribe tu correo electrónico para recuperar la contraseña");
      return;
    }
    setIsSendingReset(true);
    const result = await requestPasswordReset(form.getValues("email"));
    setIsSendingReset(false);
    if (result === "sent") {
      // Same message whether or not the account exists.
      toast.success("Si el correo tiene cuenta, recibirás un enlace para cambiar la contraseña.");
    } else if (result === "rate-limited") {
      toast.error("Se han enviado demasiados correos de recuperación", {
        description: "El servicio de correo solo permite unos pocos por hora. Espera alrededor de una hora y vuelve a intentarlo; usa el último enlace que te llegue.",
        duration: 10000,
      });
    } else {
      toast.error("No se ha podido enviar el correo. Inténtalo de nuevo en unos minutos.");
    }
  };

  return (
    <div className="flex justify-center items-center min-h-[60vh] w-full">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl font-serif">Acceso al Panel de Administración</CardTitle>
          <CardDescription>
            Introduce tus credenciales para acceder al panel de administración.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Correo electrónico</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="username"
                        placeholder="tu@correo.com"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contraseña</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input
                          type={isPasswordVisible ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder="Tu contraseña"
                          {...field}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute right-0 top-0 h-full px-3"
                          onClick={togglePasswordVisibility}
                        >
                          {isPasswordVisible ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                          <span className="sr-only">
                            {isPasswordVisible ? "Ocultar contraseña" : "Mostrar contraseña"}
                          </span>
                        </Button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <div className="flex justify-end -mt-3">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={isSendingReset}
                  className="text-sm text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50"
                >
                  {isSendingReset ? "Enviando..." : "¿Has olvidado tu contraseña?"}
                </button>
              </div>

              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
                    Iniciando sesión...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <LogIn className="h-4 w-4" />
                    Iniciar sesión
                  </span>
                )}
              </Button>
            </form>
          </Form>
        </CardContent>
        <CardFooter className="flex justify-center text-sm text-muted-foreground">
          <p>Panel exclusivo para administradores.</p>
        </CardFooter>
      </Card>
    </div>
  );
};

export default AdminAuth;
