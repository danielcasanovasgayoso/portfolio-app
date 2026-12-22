"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Segmented } from "@/components/ui/segmented";
import { updateLocale } from "@/actions/settings";
import { locales, type Locale } from "@/i18n/config";

const languageLabels: Record<Locale, string> = {
  en: "English",
  es: "Español",
};

export function LanguageSwitcher() {
  const t = useTranslations("settings");
  const currentLocale = useLocale() as Locale;
  const [locale, setLocale] = useState<Locale>(currentLocale);
  const [isLoading, setIsLoading] = useState(false);

  const handleLocaleChange = async (newLocale: Locale) => {
    if (newLocale === locale || isLoading) return;

    setIsLoading(true);
    setLocale(newLocale);

    await updateLocale(newLocale);
    // Force full page reload to apply new locale across all components
    window.location.reload();
  };

  return (
    <Segmented
      label={t("language")}
      value={locale}
      onChange={handleLocaleChange}
      disabled={isLoading}
      options={locales.map((loc) => ({ value: loc, label: languageLabels[loc] }))}
    />
  );
}
