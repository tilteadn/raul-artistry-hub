
import { supabase } from "@/integrations/supabase/client";
import { getUserCountry } from "./countryDetection";
import { getUserDeviceInfo } from "./deviceInfo";

// Visits are recorded through the track_visit() database function, which
// stamps the time itself and validates every field (migration
// 20261213200000). The table no longer accepts direct inserts from the site.
export const trackVisit = async (): Promise<void> => {
  try {
    const { country, city } = await getUserCountry();
    const { device, browser } = getUserDeviceInfo();

    const { error } = await supabase.rpc("track_visit", {
      p_path: window.location.pathname,
      p_country: country,
      p_city: city ?? undefined,
      p_device: device ?? undefined,
      p_browser: browser ?? undefined,
    });

    if (error) {
      console.error("Error tracking visit:", error);
    }
  } catch (error) {
    console.error("Error tracking visit:", error);
  }
};
