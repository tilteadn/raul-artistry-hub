import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const CONSENT_KEY = "cookie-consent";
// Every component that calls useCookieConsent() keeps its own state, so a
// choice made in the banner is announced to the others (the visit tracker
// above all) through this event. Other tabs hear it via "storage".
const CONSENT_EVENT = "cookie-consent-change";

const readConsent = (): boolean | null => {
  const savedConsent = localStorage.getItem(CONSENT_KEY);
  if (savedConsent === "true") return true;
  if (savedConsent === "false") return false;
  return null;
};

const saveConsent = (value: boolean) => {
  localStorage.setItem(CONSENT_KEY, String(value));
  window.dispatchEvent(new Event(CONSENT_EVENT));
};

export const useCookieConsent = () => {
  const [consentGiven, setConsentGiven] = useState<boolean | null>(null);

  useEffect(() => {
    const sync = () => setConsentGiven(readConsent());
    sync();

    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CONSENT_KEY) sync();
    };
    window.addEventListener(CONSENT_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CONSENT_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const giveConsent = () => saveConsent(true);
  const denyConsent = () => saveConsent(false);

  return { consentGiven, giveConsent, denyConsent };
};

const CookieConsent = () => {
  const { consentGiven, giveConsent, denyConsent } = useCookieConsent();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || consentGiven !== null) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 md:left-auto md:max-w-md md:right-4 z-50">
      <Alert className="border-muted bg-card shadow-lg">
        <AlertTitle className="flex items-center justify-between">
          <span>Aviso de Cookies</span>
          <Button variant="ghost" size="icon" onClick={denyConsent}>
            <X className="h-4 w-4" />
          </Button>
        </AlertTitle>
        <AlertDescription className="pt-2">
          <p className="mb-4 text-sm">
            Si aceptas, registramos qué páginas visitas, tu tipo de dispositivo y navegador, y el
            país y la ciudad aproximados, solo con fines estadísticos y sin identificarte. Para
            estimar la ubicación, tu dirección IP se consulta en un servicio externo de
            geolocalización (ipapi.co, ipinfo.io o geolocation-db.com); no la guardamos.
          </p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={denyConsent}>
              Rechazar
            </Button>
            <Button size="sm" onClick={giveConsent}>
              Aceptar
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
};

export default CookieConsent;
