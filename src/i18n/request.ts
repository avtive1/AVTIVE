import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import {
  DEFAULT_UI_LOCALE,
  LOCALE_COOKIE_NAME,
  resolveUiLocale,
} from "./config";

export default getRequestConfig(async () => {
  let rawLocale = DEFAULT_UI_LOCALE as string;
  try {
    const cookieStore = await cookies();
    rawLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value ?? DEFAULT_UI_LOCALE;
  } catch {
    rawLocale = DEFAULT_UI_LOCALE;
  }

  const locale = resolveUiLocale(rawLocale);
  const messages = (await import(`../../messages/${locale}.json`)).default;

  return {
    locale,
    messages,
  };
});
