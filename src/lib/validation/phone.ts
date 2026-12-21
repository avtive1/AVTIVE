import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";

export type CountryCallingOption = {
  iso: CountryCode;
  name: string;
  dialCode: string; // e.g. "+1", "+92", "+44"
  flag: string; // Unicode regional indicator flag e.g. "🇺🇸"
};

export function isoToFlagEmoji(iso: string): string {
  const upper = iso.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "🌐";
  const base = 0x1f1e6;
  return String.fromCodePoint(
    base + upper.charCodeAt(0) - 65,
    base + upper.charCodeAt(1) - 65
  );
}

let cachedOptions: CountryCallingOption[] | null = null;

/**
 * Full ITU/ISO-3166 country calling code dataset powered by `libphonenumber-js`
 * and `Intl.DisplayNames` (no manually maintained incomplete lists).
 */
export function getAllCountryCallingOptions(): CountryCallingOption[] {
  if (cachedOptions) return cachedOptions;

  let displayNames: Intl.DisplayNames | null = null;
  try {
    displayNames = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    displayNames = null;
  }

  const options: CountryCallingOption[] = getCountries().map((iso) => {
    let name: string = iso;
    try {
      name = displayNames?.of(iso) ?? iso;
    } catch {
      name = iso;
    }
    return {
      iso,
      name,
      dialCode: `+${getCountryCallingCode(iso)}`,
      flag: isoToFlagEmoji(iso),
    };
  });

  options.sort((a, b) => a.name.localeCompare(b.name));
  cachedOptions = options;
  return options;
}

const PREFERRED_ISO_BY_DIAL: Record<string, CountryCode> = {
  "+1": "US",
  "+44": "GB",
  "+61": "AU",
  "+7": "RU",
  "+212": "MA",
  "+358": "FI",
  "+47": "NO",
  "+599": "CW",
};

export function findCountryOptionByDialCode(
  dialCode: string | null | undefined,
  preferredIso?: CountryCode
): CountryCallingOption {
  const all = getAllCountryCallingOptions();
  if (preferredIso) {
    const exactIso = all.find((item) => item.iso === preferredIso);
    if (exactIso) return exactIso;
  }

  const cleaned = (dialCode ?? "").trim();
  const normalized = cleaned
    ? cleaned.startsWith("+")
      ? `+${cleaned.replace(/\D/g, "")}`
      : `+${cleaned.replace(/\D/g, "")}`
    : "+1";

  const preferred = PREFERRED_ISO_BY_DIAL[normalized];
  if (preferred) {
    const match = all.find((item) => item.iso === preferred);
    if (match) return match;
  }

  const byDial = all.find((item) => item.dialCode === normalized);
  if (byDial) return byDial;

  return all.find((item) => item.iso === "US") ?? all[0];
}

/**
 * Strips any duplicated leading dial code from a national phone string so
 * saving `countryCode="+92"` + `phone="+92 300 1234567"` never produces `+92 +92 ...`.
 */
export function stripDuplicateDialPrefix(
  rawPhone: string,
  dialCode: string
): string {
  const trimmed = rawPhone.trim();
  if (!trimmed) return "";

  const dialDigits = dialCode.replace(/\D/g, "");
  if (!dialDigits) return trimmed;

  // Matches "+92 300...", "0092 300...", or "(+92) 300..."
  const prefixRegex = new RegExp(
    `^(?:\\(\\s*)?(?:\\+|00)${dialDigits}(?:\\s*\\))?[\\s.-]*`
  );
  if (prefixRegex.test(trimmed)) {
    return trimmed.replace(prefixRegex, "").trim();
  }
  return trimmed;
}

export type NormalizedPhoneResult =
  | {
      valid: true;
      empty: boolean;
      iso?: CountryCode;
      countryCode: string;
      nationalNumber: string;
      e164: string;
      international: string;
    }
  | {
      valid: false;
      empty: false;
      message: string;
    };

/**
 * Validates and normalizes an international phone number (either as a single E.164/freeform
 * string or as separate `countryCode` + `phone` fields) using `libphonenumber-js`.
 */
export function validateAndNormalizePhone(input: {
  countryCode?: string | null;
  phone?: string | null;
  defaultCountry?: CountryCode;
}): NormalizedPhoneResult {
  const rawPhone = (input.phone ?? "").trim();
  const rawCode = (input.countryCode ?? "").trim();

  if (!rawPhone) {
    return {
      valid: true,
      empty: true,
      countryCode: rawCode || "+1",
      nationalNumber: "",
      e164: "",
      international: "",
    };
  }

  const dialOption = findCountryOptionByDialCode(
    rawCode || "+1",
    input.defaultCountry
  );
  const effectiveDialCode = rawCode.startsWith("+")
    ? `+${rawCode.replace(/\D/g, "")}`
    : dialOption.dialCode;

  // If the phone itself starts with "+" or "00", let libphonenumber parse the full number directly.
  let candidate: string;
  if (rawPhone.startsWith("+")) {
    candidate = rawPhone;
  } else if (rawPhone.startsWith("00") && rawPhone.replace(/\D/g, "").length >= 9) {
    candidate = `+${rawPhone.slice(2)}`;
  } else {
    const cleanedNational = stripDuplicateDialPrefix(rawPhone, effectiveDialCode);
    candidate = `${effectiveDialCode}${cleanedNational.replace(/^0+/, "")}`;
  }

  // Reject strings containing unexpected alphabetic letters (excluding common formatting)
  if (/[a-zA-Z]/.test(rawPhone)) {
    return {
      valid: false,
      empty: false,
      message: "Phone number cannot contain letters. Enter digits only.",
    };
  }

  const parsed =
    parsePhoneNumberFromString(candidate) ??
    parsePhoneNumberFromString(rawPhone, dialOption.iso);

  if (!parsed || !parsed.isPossible()) {
    return {
      valid: false,
      empty: false,
      message:
        "Please enter a valid international phone number (check the country calling code and digit length).",
    };
  }

  const totalDigits = parsed.number.replace(/\D/g, "").length;
  if (totalDigits < 7 || totalDigits > 15) {
    return {
      valid: false,
      empty: false,
      message:
        "Phone number length is outside international standards (7 to 15 digits).",
    };
  }

  const normalizedCountryCode = `+${parsed.countryCallingCode}`;
  const intl = parsed.formatInternational();
  const subscriberWithoutTrunk = intl.startsWith(normalizedCountryCode)
    ? intl.slice(normalizedCountryCode.length).trim()
    : parsed.nationalNumber;

  return {
    valid: true,
    empty: false,
    iso: parsed.country,
    countryCode: normalizedCountryCode,
    nationalNumber: subscriberWithoutTrunk,
    e164: parsed.number,
    international: intl,
  };
}

/**
 * Parses a saved phone value (single string or split `countryCode` + `phone`)
 * cleanly for editing without duplicating the calling code.
 */
export function splitSavedPhoneForEdit(
  rawPhone: string | null | undefined,
  rawCountryCode?: string | null
): {
  iso: CountryCode;
  countryCode: string;
  nationalInput: string;
} {
  const phone = (rawPhone ?? "").trim();
  const code = (rawCountryCode ?? "").trim();

  if (phone.startsWith("+")) {
    const parsed = parsePhoneNumberFromString(phone);
    if (parsed) {
      const cc = `+${parsed.countryCallingCode}`;
      const opt = findCountryOptionByDialCode(cc, parsed.country);
      return {
        iso: parsed.country ?? opt.iso,
        countryCode: cc,
        nationalInput: parsed.nationalNumber,
      };
    }
  }

  const opt = findCountryOptionByDialCode(code || "+1");
  if (!phone) {
    return {
      iso: opt.iso,
      countryCode: opt.dialCode,
      nationalInput: "",
    };
  }

  const stripped = stripDuplicateDialPrefix(phone, opt.dialCode);
  const combined = `${opt.dialCode}${stripped}`;
  const parsed = parsePhoneNumberFromString(combined);
  if (parsed) {
    const cc = `+${parsed.countryCallingCode}`;
    const resolved = findCountryOptionByDialCode(cc, parsed.country);
    return {
      iso: parsed.country ?? resolved.iso,
      countryCode: cc,
      nationalInput: parsed.nationalNumber,
    };
  }

  return {
    iso: opt.iso,
    countryCode: opt.dialCode,
    nationalInput: stripped,
  };
}
