"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, MapPin, Search, X } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  loadCitiesForCountry,
  loadCountries,
  type CountryOption,
} from "@/lib/location/countries-browser";

type CityCountryFieldsProps = {
  city: string;
  country: string;
  legacyLocation?: string;
  disabled?: boolean;
  cityError?: string;
  countryError?: string;
  onChange: (next: { city: string; country: string }) => void;
};

const MAX_VISIBLE_OPTIONS = 120;

/**
 * Independent, optional, searchable Country and City dropdowns backed by
 * @countrystatecity/countries-browser with lazy per-country city loading,
 * graceful fallback when location data is unavailable, and uniform neutral styling.
 */
export function CityCountryFields({
  city,
  country,
  legacyLocation = "",
  disabled = false,
  cityError,
  countryError,
  onChange,
}: CityCountryFieldsProps) {
  const countryListId = useId();
  const cityListId = useId();
  const countryContainerRef = useRef<HTMLDivElement | null>(null);
  const cityContainerRef = useRef<HTMLDivElement | null>(null);
  const countrySearchRef = useRef<HTMLInputElement | null>(null);
  const citySearchRef = useRef<HTMLInputElement | null>(null);

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [countriesError, setCountriesError] = useState("");
  const [countriesOpen, setCountriesOpen] = useState(false);
  const [countryQuery, setCountryQuery] = useState("");

  const [citiesState, setCitiesState] = useState<{
    iso2: string;
    list: string[];
    error: string;
    done: boolean;
  }>({ iso2: "", list: [], error: "", done: false });
  const [citiesOpen, setCitiesOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [cityClearedNotice, setCityClearedNotice] = useState(false);

  const fetchCountries = async () => {
    if (countries.length > 0 || countriesLoading) return;
    setCountriesLoading(true);
    setCountriesError("");
    try {
      const list = await loadCountries();
      setCountries(list);
    } catch {
      setCountriesError(
        "Country list couldn't be loaded right now. You can retry or enter your location manually."
      );
    } finally {
      setCountriesLoading(false);
    }
  };

  // Resolve selected country's ISO2 code when the user already has a saved country
  useEffect(() => {
    if (!country.trim() || countries.length > 0) return;
    let cancelled = false;
    loadCountries()
      .then((list) => {
        if (!cancelled) {
          setCountries(list);
          setCountriesError("");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCountriesError(
            "Country list couldn't be loaded right now. You can retry or enter your location manually."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [country, countries.length]);

  const selectedCountry = useMemo(() => {
    const clean = country.trim().toLowerCase();
    if (!clean) return null;
    return (
      countries.find(
        (item) =>
          item.name.toLowerCase() === clean ||
          item.iso2.toLowerCase() === clean
      ) ?? null
    );
  }, [countries, country]);

  const activeIso2 = selectedCountry?.iso2 ?? "";

  // Lazy-load cities only for the currently selected country (state updates happen exclusively in async callbacks)
  useEffect(() => {
    if (!activeIso2) return;

    let cancelled = false;
    loadCitiesForCountry(activeIso2)
      .then((list) => {
        if (cancelled) return;
        setCitiesState({ iso2: activeIso2, list, error: "", done: true });
      })
      .catch(() => {
        if (cancelled) return;
        setCitiesState({
          iso2: activeIso2,
          list: [],
          error:
            "City data is unavailable right now. You can type your city directly.",
          done: true,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeIso2]);

  const cities = useMemo(
    () => (activeIso2 && citiesState.iso2 === activeIso2 ? citiesState.list : []),
    [activeIso2, citiesState.iso2, citiesState.list]
  );
  const citiesError =
    activeIso2 && citiesState.iso2 === activeIso2 ? citiesState.error : "";
  const citiesLoading = Boolean(
    activeIso2 && (citiesState.iso2 !== activeIso2 || !citiesState.done)
  );

  // Outside click & Escape handling for both popovers
  useEffect(() => {
    if (!countriesOpen && !citiesOpen) return;

    if (countriesOpen) {
      requestAnimationFrame(() => countrySearchRef.current?.focus());
    }
    if (citiesOpen) {
      requestAnimationFrame(() => citySearchRef.current?.focus());
    }

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        countriesOpen &&
        countryContainerRef.current &&
        !countryContainerRef.current.contains(target)
      ) {
        setCountriesOpen(false);
      }
      if (
        citiesOpen &&
        cityContainerRef.current &&
        !cityContainerRef.current.contains(target)
      ) {
        setCitiesOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCountriesOpen(false);
        setCitiesOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [countriesOpen, citiesOpen]);

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.iso2.toLowerCase().includes(q)
    );
  }, [countries, countryQuery]);

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    const matches = q
      ? cities.filter((name) => name.toLowerCase().includes(q))
      : cities;
    return matches.slice(0, MAX_VISIBLE_OPTIONS);
  }, [cities, cityQuery]);

  const trimmedCityQuery = cityQuery.trim();
  const hasExactCityMatch = useMemo(() => {
    if (!trimmedCityQuery) return true;
    const lower = trimmedCityQuery.toLowerCase();
    return cities.some((name) => name.toLowerCase() === lower);
  }, [cities, trimmedCityQuery]);

  const trimmedCountryQuery = countryQuery.trim();
  const hasExactCountryMatch = useMemo(() => {
    if (!trimmedCountryQuery) return true;
    const lower = trimmedCountryQuery.toLowerCase();
    return countries.some((item) => item.name.toLowerCase() === lower);
  }, [countries, trimmedCountryQuery]);

  const handleSelectCountry = (nextCountryName: string) => {
    const changed =
      nextCountryName.trim().toLowerCase() !== country.trim().toLowerCase();
    const shouldClearCity = changed && Boolean(city.trim());
    setCityClearedNotice(shouldClearCity);
    onChange({
      country: nextCountryName,
      city: shouldClearCity ? "" : city,
    });
    setCountriesOpen(false);
    setCountryQuery("");
    if (changed) {
      setCityQuery("");
    }
  };

  const handleClearCountry = () => {
    const hadCity = Boolean(city.trim());
    setCityClearedNotice(false);
    onChange({ country: "", city: hadCity ? city : "" });
    setCountryQuery("");
  };

  const handleSelectCity = (nextCityName: string) => {
    setCityClearedNotice(false);
    onChange({
      country,
      city: nextCityName,
    });
    setCitiesOpen(false);
    setCityQuery("");
  };

  const showLegacyNote =
    !city.trim() && !country.trim() && Boolean(legacyLocation.trim());

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Country Searchable Dropdown */}
        <div ref={countryContainerRef} className="relative space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor="profile-country-trigger"
              className="text-xs font-medium text-gray-800"
            >
              Country <span className="text-gray-400">(Optional)</span>
            </Label>
            {country ? (
              <button
                type="button"
                disabled={disabled}
                onClick={handleClearCountry}
                aria-label="Clear selected country"
                className="text-[11px] font-medium text-gray-400 transition-colors hover:text-gray-700"
              >
                Clear
              </button>
            ) : null}
          </div>

          <button
            id="profile-country-trigger"
            type="button"
            role="combobox"
            aria-expanded={countriesOpen}
            aria-controls={countryListId}
            aria-haspopup="listbox"
            disabled={disabled}
            onClick={() => {
              const next = !countriesOpen;
              setCountriesOpen(next);
              setCitiesOpen(false);
              if (next) void fetchCountries();
            }}
            className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3.5 text-left text-sm text-gray-900 transition-colors focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-60"
          >
            <span className="flex min-w-0 items-center gap-2">
              {selectedCountry?.emoji ? (
                <span aria-hidden="true" className="shrink-0 text-sm">
                  {selectedCountry.emoji}
                </span>
              ) : (
                <MapPin className="size-3.5 shrink-0 text-gray-400" />
              )}
              <span
                className={`truncate ${country ? "text-gray-900" : "text-gray-400"}`}
              >
                {country || "Select country"}
              </span>
            </span>
            {countriesLoading ? (
              <Loader2
                className="size-4 shrink-0 animate-spin text-gray-400"
                aria-hidden="true"
              />
            ) : (
              <ChevronDown
                className={`size-4 shrink-0 text-gray-400 transition-transform ${
                  countriesOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            )}
          </button>

          {countriesOpen ? (
            <div className="absolute right-0 left-0 z-30 mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
              <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
                <Search className="size-3.5 shrink-0 text-gray-400" />
                <input
                  ref={countrySearchRef}
                  type="text"
                  value={countryQuery}
                  onChange={(e) => setCountryQuery(e.target.value)}
                  placeholder="Search country..."
                  aria-label="Search country"
                  className="h-7 min-w-0 flex-1 bg-transparent text-xs text-gray-900 placeholder:text-gray-400 outline-none"
                />
                {countryQuery ? (
                  <button
                    type="button"
                    aria-label="Clear country search"
                    onClick={() => setCountryQuery("")}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>

              <ul
                id={countryListId}
                role="listbox"
                aria-label="Countries"
                className="max-h-56 overflow-y-auto p-1"
              >
                {countriesLoading ? (
                  <li className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-gray-500">
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Loading countries...</span>
                  </li>
                ) : null}

                {!countriesLoading && countriesError ? (
                  <li className="space-y-2 px-3 py-3 text-xs text-gray-600">
                    <p>{countriesError}</p>
                    <button
                      type="button"
                      onClick={() => void fetchCountries()}
                      className="font-medium text-[#335CFF] hover:underline"
                    >
                      Retry
                    </button>
                  </li>
                ) : null}

                {!countriesLoading &&
                  filteredCountries.map((option) => {
                    const isSelected =
                      country.trim().toLowerCase() ===
                      option.name.toLowerCase();
                    return (
                      <li key={option.iso2} role="presentation">
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectCountry(option.name)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? "bg-[#EEF2FF] font-medium text-[#335CFF]"
                              : "text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span aria-hidden="true" className="shrink-0">
                              {option.emoji}
                            </span>
                            <span className="truncate">{option.name}</span>
                          </span>
                          {isSelected ? (
                            <Check className="size-3.5 shrink-0 text-[#335CFF]" />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}

                {!countriesLoading &&
                !countriesError &&
                filteredCountries.length === 0 &&
                !trimmedCountryQuery ? (
                  <li className="px-3 py-3 text-center text-xs text-gray-500">
                    No countries available.
                  </li>
                ) : null}

                {!countriesLoading &&
                trimmedCountryQuery &&
                !hasExactCountryMatch ? (
                  <li role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => handleSelectCountry(trimmedCountryQuery)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#335CFF] hover:bg-gray-50"
                    >
                      <span className="truncate">
                        Use &ldquo;{trimmedCountryQuery}&rdquo;
                      </span>
                    </button>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {countryError ? (
            <p role="alert" className="text-xs text-red-600">
              {countryError}
            </p>
          ) : null}
        </div>

        {/* City Searchable Dropdown */}
        <div ref={cityContainerRef} className="relative space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor="profile-city-trigger"
              className="text-xs font-medium text-gray-800"
            >
              City <span className="text-gray-400">(Optional)</span>
            </Label>
            {city ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setCityClearedNotice(false);
                  onChange({ country, city: "" });
                }}
                aria-label="Clear selected city"
                className="text-[11px] font-medium text-gray-400 transition-colors hover:text-gray-700"
              >
                Clear
              </button>
            ) : null}
          </div>

          <button
            id="profile-city-trigger"
            type="button"
            role="combobox"
            aria-expanded={citiesOpen}
            aria-controls={cityListId}
            aria-haspopup="listbox"
            disabled={disabled}
            onClick={() => {
              const next = !citiesOpen;
              setCitiesOpen(next);
              setCountriesOpen(false);
            }}
            className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3.5 text-left text-sm text-gray-900 transition-colors focus:border-[#335CFF] focus:ring-3 focus:ring-[#335CFF]/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-60"
          >
            <span
              className={`truncate ${city ? "text-gray-900" : "text-gray-400"}`}
            >
              {city ||
                (citiesLoading
                  ? "Loading cities..."
                  : country
                    ? "Select or search city"
                    : "Select country or enter city")}
            </span>
            {citiesLoading ? (
              <Loader2
                className="size-4 shrink-0 animate-spin text-gray-400"
                aria-hidden="true"
              />
            ) : (
              <ChevronDown
                className={`size-4 shrink-0 text-gray-400 transition-transform ${
                  citiesOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            )}
          </button>

          {citiesOpen ? (
            <div className="absolute right-0 left-0 z-30 mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
              <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
                <Search className="size-3.5 shrink-0 text-gray-400" />
                <input
                  ref={citySearchRef}
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && trimmedCityQuery) {
                      e.preventDefault();
                      handleSelectCity(filteredCities[0] ?? trimmedCityQuery);
                    }
                  }}
                  placeholder={
                    country
                      ? `Search cities in ${country}...`
                      : "Type a city name..."
                  }
                  aria-label="Search city"
                  className="h-7 min-w-0 flex-1 bg-transparent text-xs text-gray-900 placeholder:text-gray-400 outline-none"
                />
                {cityQuery ? (
                  <button
                    type="button"
                    aria-label="Clear city search"
                    onClick={() => setCityQuery("")}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>

              <ul
                id={cityListId}
                role="listbox"
                aria-label="Cities"
                className="max-h-56 overflow-y-auto p-1"
              >
                {citiesLoading ? (
                  <li className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-gray-500">
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Loading cities for {country}...</span>
                  </li>
                ) : null}

                {!citiesLoading && citiesError ? (
                  <li className="px-3 py-2.5 text-xs text-gray-600">
                    {citiesError}
                  </li>
                ) : null}

                {!citiesLoading &&
                  !country &&
                  !trimmedCityQuery ? (
                  <li className="px-3 py-3 text-center text-xs text-gray-500">
                    Select a country to browse cities, or type your city above.
                  </li>
                ) : null}

                {!citiesLoading &&
                  filteredCities.map((cityName) => {
                    const isSelected =
                      city.trim().toLowerCase() === cityName.toLowerCase();
                    return (
                      <li key={cityName} role="presentation">
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectCity(cityName)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? "bg-[#EEF2FF] font-medium text-[#335CFF]"
                              : "text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          <span className="truncate">{cityName}</span>
                          {isSelected ? (
                            <Check className="size-3.5 shrink-0 text-[#335CFF]" />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}

                {!citiesLoading &&
                country &&
                cities.length > 0 &&
                filteredCities.length === 0 &&
                !trimmedCityQuery ? (
                  <li className="px-3 py-3 text-center text-xs text-gray-500">
                    No cities found.
                  </li>
                ) : null}

                {!citiesLoading &&
                trimmedCityQuery &&
                !hasExactCityMatch ? (
                  <li role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => handleSelectCity(trimmedCityQuery)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#335CFF] hover:bg-gray-50"
                    >
                      <span className="truncate">
                        Use &ldquo;{trimmedCityQuery}&rdquo;
                      </span>
                    </button>
                  </li>
                ) : null}

                {!citiesLoading &&
                country &&
                !citiesError &&
                cities.length === 0 &&
                !trimmedCityQuery &&
                selectedCountry ? (
                  <li className="px-3 py-3 text-center text-xs text-gray-500">
                    No city list available for {country}. Type your city above.
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {cityError ? (
            <p role="alert" className="text-xs text-red-600">
              {cityError}
            </p>
          ) : null}
        </div>
      </div>

      {cityClearedNotice ? (
        <p className="text-[11px] text-gray-500">
          City selection was cleared after changing country. Choose a city for{" "}
          {country} if you&rsquo;d like to display one.
        </p>
      ) : null}

      {showLegacyNote ? (
        <p className="text-[11px] text-gray-500">
          Current saved location:{" "}
          <span className="font-medium text-gray-700">{legacyLocation}</span>.
          Pick a Country and City above to update it.
        </p>
      ) : null}
    </div>
  );
}
