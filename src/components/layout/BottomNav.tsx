"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LayoutDashboard, Wallet, TrendingUp, Home, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

// The five app domains, always reachable: Dashboard, Wallet, Investments,
// Goods and Settings. Domain-specific actions (add movement, add
// transaction, add property) live inside each domain's screens.
const navItems = [
  { href: "/summary", labelKey: "dashboard", icon: LayoutDashboard },
  { href: "/wallet", labelKey: "wallet", icon: Wallet },
  { href: "/investments", labelKey: "investments", icon: TrendingUp },
  { href: "/real-estate", labelKey: "goods", icon: Home },
  { href: "/settings", labelKey: "settings", icon: Settings },
] as const;

const sectionKey = "goods-section";
const defaultSection = () => "/real-estate";
function lastSection() {
  try {
    return localStorage.getItem(sectionKey) === "/personal" ? "/personal" : defaultSection();
  } catch {
    return defaultSection();
  }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(sectionKey, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(sectionKey, callback);
  };
}

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const saved = useSyncExternalStore(subscribe, lastSection, defaultSection);
  const section = pathname.startsWith("/personal") ? "/personal"
    : pathname.startsWith("/real-estate") ? "/real-estate" : null;
  useEffect(() => {
    if (!section) return;
    try {
      localStorage.setItem(sectionKey, section);
      window.dispatchEvent(new Event(sectionKey));
    } catch { /* Storage is optional. */ }
  }, [section]);

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      {/* Every destination keeps its label, so none depends on knowing the icon.
          Equal columns: the bar does not shift when the active tab changes. */}
      <ul className="grid grid-cols-5 rounded-lg border border-border bg-card p-1 shadow-lg shadow-black/10 dark:shadow-black/40">
        {navItems.map((item) => {
          const href = item.labelKey === "goods" ? section ?? saved : item.href;
          const isActive = pathname.startsWith(href);

          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={href}
                prefetch={true}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-md pt-2 pb-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-primary/10 text-primary-text"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <item.icon className="h-5 w-5" aria-hidden />
                <span
                  className={cn(
                    "text-[10px] leading-none whitespace-nowrap min-[360px]:text-[11px]",
                    isActive ? "font-semibold" : "font-medium"
                  )}
                >
                  {t(item.labelKey)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
