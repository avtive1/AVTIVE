"use client";

import {
  configure,
  getCitiesOfState,
  getCountries,
  getStatesOfCountry,
} from "@countrystatecity/countries-browser";

export type CountryOption = {
  name: string;
  iso2: string;
  emoji: string;
};

let configured = false;
let countriesPromise: Promise<CountryOption[]> | null = null;
const citiesCache = new Map<string, string[]>();
const citiesInFlight = new Map<string, Promise<string[]>>();

function ensureConfigured() {
  if (configured) return;
  configured = true;
  configure({
    timeout: 15000,
    cacheSize: 150,
  });
}

/**
 * Lazy-loads the official country dataset via @countrystatecity/countries-browser
 * without bundling any country/city JSON into the initial Next.js bundle.
 */
export async function loadCountries(): Promise<CountryOption[]> {
  ensureConfigured();
  if (!countriesPromise) {
    countriesPromise = getCountries()
      .then((rows) =>
        rows
          .map((row) => ({
            name: row.name,
            iso2: row.iso2.toUpperCase(),
            emoji: row.emoji || "",
          }))
          .sort((a, b) => a.name.localeCompare(b.name))
      )
      .catch((error) => {
        countriesPromise = null;
        throw error;
      });
  }
  return countriesPromise;
}

/**
 * Lazy-loads unique, sorted city names for a single selected country (ISO2 code).
 * Uses state-scoped files first to avoid unnecessary 404 requests for countries
 * whose data is split by state, falling back to the flat country file only when
 * the country has zero states.
 */
export async function loadCitiesForCountry(
  rawIso2: string
): Promise<string[]> {
  ensureConfigured();
  const iso2 = rawIso2.trim().toUpperCase();
  if (!iso2) return [];

  const cached = citiesCache.get(iso2);
  if (cached) return cached;

  const existing = citiesInFlight.get(iso2);
  if (existing) return existing;

  const task = (async () => {
    const states = await getStatesOfCountry(iso2);
    const cityNames = new Set<string>();

    if (states.length === 0) {
      const flatCities = await getCitiesOfState(iso2, null);
      for (const city of flatCities) {
        const clean = city.name?.trim();
        if (clean) cityNames.add(clean);
      }
    } else {
      // Batch state city requests to stay polite to the CDN & avoid timeouts
      const BATCH_SIZE = 8;
      let hadAnySuccess = false;
      for (let i = 0; i < states.length; i += BATCH_SIZE) {
        const batch = states.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map((state) => getCitiesOfState(iso2, state.iso2))
        );
        for (const result of results) {
          if (result.status === "fulfilled") {
            hadAnySuccess = true;
            for (const city of result.value) {
              const clean = city.name?.trim();
              if (clean) cityNames.add(clean);
            }
          }
        }
      }
      if (!hadAnySuccess && states.length > 0) {
        throw new Error("City data is currently unavailable for this country.");
      }
    }

    const sorted = Array.from(cityNames).sort((a, b) => a.localeCompare(b));
    citiesCache.set(iso2, sorted);
    return sorted;
  })().finally(() => {
    citiesInFlight.delete(iso2);
  });

  citiesInFlight.set(iso2, task);
  return task;
}

/**
 * Pure helper to clear cached state in unit tests or recovery scenarios.
 */
export function resetLocationClientCache() {
  countriesPromise = null;
  citiesCache.clear();
  citiesInFlight.clear();
}
