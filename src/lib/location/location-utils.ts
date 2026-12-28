/**
 * Shared helpers for composing and parsing separate City and Country fields
 * while preserving backward compatibility with legacy single `location` strings.
 */

export function formatCityCountry(
  city?: string | null,
  country?: string | null,
  legacyLocation?: string | null
): string {
  const cleanCity = (city ?? "").trim();
  const cleanCountry = (country ?? "").trim();
  if (cleanCity && cleanCountry) {
    return `${cleanCity}, ${cleanCountry}`;
  }
  if (cleanCity) return cleanCity;
  if (cleanCountry) return cleanCountry;
  return (legacyLocation ?? "").trim();
}

export function splitLegacyLocation(
  legacyLocation?: string | null
): { city: string; country: string } {
  const raw = (legacyLocation ?? "").trim();
  if (!raw) return { city: "", country: "" };
  const commaIdx = raw.lastIndexOf(",");
  if (commaIdx > 0 && commaIdx < raw.length - 1) {
    return {
      city: raw.slice(0, commaIdx).trim(),
      country: raw.slice(commaIdx + 1).trim(),
    };
  }
  return { city: raw, country: "" };
}
