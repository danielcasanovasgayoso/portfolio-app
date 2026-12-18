"use server";

import { cookies } from "next/headers";
import { defaultLocale, isLocale, type Locale } from "./config";

const COOKIE_NAME = "NEXT_LOCALE";

export async function getUserLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const value = cookieStore.get(COOKIE_NAME)?.value;
  // The cookie is client-controlled: anything but a supported locale would
  // break loading the message catalog.
  return isLocale(value) ? value : defaultLocale;
}

export async function setUserLocale(locale: Locale) {
  // Callable as a server action with any value, so validate at runtime.
  if (!isLocale(locale)) throw new Error("Unsupported locale");
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
  });
}
