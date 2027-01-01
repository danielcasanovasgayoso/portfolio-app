import Link from "next/link";
import { Car, Bike, Box, CreditCard, ChevronRight, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/PageHeader";
import { GoodsTabs } from "@/components/layout/GoodsTabs";
import { Amounts, Line } from "@/components/personal/Amounts";
import { requireAuth } from "@/lib/auth";
import { getPersonalOverview } from "@/services/personal.service";
import { getFormatters } from "@/lib/formatters.server";

const icons = { car: Car, motorcycle: Bike, other: Box, loan: CreditCard };

export default async function PersonalPage() {
  const user = await requireAuth();
  const [{ summary, items }, t, nav, { formatCurrency: f }] = await Promise.all([
    getPersonalOverview(user.id),
    getTranslations("personal"),
    getTranslations("nav"),
    getFormatters(),
  ]);
  return (
    <main className="pb-nav min-h-screen max-w-5xl mx-auto">
      <PageHeader
        title={nav("goods")}
        actions={
          <Link
            href="/personal/new"
            aria-label={t("add")}
            className="inline-flex items-center justify-center h-10 w-10 rounded-md bg-primary text-primary-foreground"
          >
            <Plus className="size-5" />
          </Link>
        }
      />
      <GoodsTabs personal />
      <div className="space-y-6 px-4 md:px-8">
        {!items.length ? (
          <section className="text-center rounded-xl bg-card p-8 shadow-ambient">
            <Car className="size-10 mx-auto text-primary-text mb-5" />
            <h2 className="font-semibold text-lg">{t("empty")}</h2>
            <p className="text-sm text-muted-foreground my-4">{t("intro")}</p>
            <Link
              className="inline-flex bg-primary rounded-xl text-primary-foreground text-sm font-medium px-5 py-3"
              href="/personal/new"
            >
              {t("add")}
            </Link>
          </section>
        ) : (
          <Amounts {...summary} />
        )}
        {[false, true].map((standalone) => {
          const group = items.filter((x) => (x.type === "loan") === standalone);
          if (!group.length) return null;
          return (
            <section key={String(standalone)}>
              <h2 className="mb-3 text-lg font-semibold">
                {t(standalone ? "standalone" : "assets")}
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {group.map((x) => {
                  const Icon = icons[x.type];
                  return (
                    <Link
                      key={x.id}
                      href={"/personal/" + x.id}
                      className="block min-w-0 rounded-xl bg-card shadow-ambient space-y-3 p-5 hover:bg-muted/50"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary-text">
                          <Icon className="size-5" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold wrap-anywhere">{x.name}</h3>
                          <span className="text-xs text-muted-foreground">{t(x.type)}</span>
                        </div>
                        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                      </div>
                      {!standalone && <Line label={t("value")}>{f(x.value)}</Line>}
                      {x.financed && !standalone && (
                        <Line label={t("linked")}>{f(x.debt ? -x.debt : 0)}</Line>
                      )}
                      <Line strong label={t(standalone ? "balance" : "net")}>
                        {f(standalone ? x.debt : x.net)}
                      </Line>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
