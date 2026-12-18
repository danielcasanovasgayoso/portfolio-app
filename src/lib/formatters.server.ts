import { getLocale } from "next-intl/server";
import { getFormattersFor, type Formatters } from "./formatters";

/** Formatters for the current UI language, for async server components. */
export async function getFormatters(): Promise<Formatters> {
  return getFormattersFor(await getLocale());
}
