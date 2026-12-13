/**
 * Parses a price typed by the admin ("450", "1.200", "35,50 €").
 * Returns null for an empty field (price on request) and undefined when the
 * text is not a valid price.
 */
export const parsePrice = (raw: string): number | null | undefined => {
  let cleaned = raw.trim().replace(/\s|€/g, "");
  if (cleaned === "") return null;
  // "1.200" or "1.200,50": dots are thousands separators in Spanish.
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) cleaned = cleaned.replace(/\./g, "");
  cleaned = cleaned.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined;
  const price = Number(cleaned);
  return Number.isFinite(price) && price >= 0 ? price : undefined;
};

export const formatEuros = (price: number) => `${price.toLocaleString("es-ES")} €`;
