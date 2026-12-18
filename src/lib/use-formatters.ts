import { useLocale } from "next-intl";
import { getFormattersFor, type Formatters } from "./formatters";

/**
 * Formatters for the current UI language. Works in client components and in
 * synchronous server components (next-intl resolves the locale in both).
 * Async server components use `getFormatters()` from ./formatters.server.
 */
export function useFormatters(): Formatters {
  return getFormattersFor(useLocale());
}
