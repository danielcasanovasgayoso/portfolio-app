"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Segmented } from "@/components/ui/segmented";
import { updateTheme } from "@/actions/settings";
import { Sun, Moon, Monitor } from "lucide-react";

interface ThemeToggleProps {
  currentTheme: string;
}

type Theme = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "theme";
const THEME_CHANGE_EVENT = "theme-change";

export function ThemeToggle({ currentTheme }: ThemeToggleProps) {
  const t = useTranslations("settings");
  const [theme, setTheme] = useState<Theme>(currentTheme as Theme);
  const [isLoading, setIsLoading] = useState(false);

  const themes: { value: Theme; icon: typeof Sun; labelKey: "themeLight" | "themeDark" | "themeSystem" }[] = [
    { value: "light", icon: Sun, labelKey: "themeLight" },
    { value: "dark", icon: Moon, labelKey: "themeDark" },
    { value: "system", icon: Monitor, labelKey: "themeSystem" },
  ];

  const handleThemeChange = async (newTheme: Theme) => {
    if (newTheme === theme || isLoading) return;

    const previousTheme = theme;
    setIsLoading(true);
    setTheme(newTheme);
    localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));

    const result = await updateTheme(newTheme);
    if (!result.success) {
      // Roll back optimistic state on failure so DB and UI stay in sync.
      setTheme(previousTheme);
      localStorage.setItem(THEME_STORAGE_KEY, previousTheme);
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    }
    setIsLoading(false);
  };

  return (
    <Segmented
      label={t("appearance")}
      value={theme}
      onChange={handleThemeChange}
      disabled={isLoading}
      options={themes.map(({ value, icon: Icon, labelKey }) => ({
        value,
        label: (
          <>
            <Icon className="h-4 w-4" aria-hidden />
            {t(labelKey)}
          </>
        ),
      }))}
    />
  );
}
