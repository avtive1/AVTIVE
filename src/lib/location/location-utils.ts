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

/**
 * Splits a parsed location string (e.g. "Islamabad, Pakistan" or "Lahore, Punjab, Pakistan")
 * into existing `profiles.city`, `profiles.country`, and `profiles.location` values without
 * inventing missing segments. Safe for both client and server bundles.
 */
export function parseLocationParts(rawLocation?: string | null): {
  city: string;
  country: string;
  location: string;
} {
  const cleaned = (rawLocation ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /^(?:location|current\s+location|based\s+in|located\s+in|residence|city)\s*[:\-–]?\s+/i,
      ""
    )
    .replace(/[.;]+$/g, "")
    .trim();
  if (!cleaned) {
    return { city: "", country: "", location: "" };
  }

  const parts = cleaned
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    const country = parts[parts.length - 1];
    const city = parts.slice(0, -1).join(", ");
    return { city, country, location: `${city}, ${country}` };
  }
  if (parts.length === 2) {
    const [first, second] = parts;
    return { city: first, country: second, location: `${first}, ${second}` };
  }
  return { city: cleaned, country: "", location: cleaned };
}
