import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

export async function GoodsTabs({ personal = false }: { personal?: boolean }) {
  const t = await getTranslations("nav");
  return (
    <nav
      aria-label={t("goods")}
      className="mx-4 mb-5 grid grid-cols-2 rounded-lg bg-muted p-1 md:mx-8"
    >
      {(["realEstate", "personal"] as const).map((key) => {
        const active = (key === "personal") === personal;
        return (
          <Link
            key={key}
            href={key === "personal" ? "/personal" : "/real-estate"}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md text-center text-sm py-2.5 font-medium",
              active ? "bg-card shadow-sm text-foreground" : "text-muted-foreground",
            )}
          >
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
