import { useTranslations } from "next-intl";
import { useFormatters } from "@/lib/use-formatters";

export function Amounts({
  value,
  debt,
  net,
  standalone = false,
  detail = false,
}: {
  value: number;
  debt: number;
  net: number;
  standalone?: boolean;
  detail?: boolean;
}) {
  const t = useTranslations("personal");
  const { formatCurrency: f } = useFormatters();
  return (
    <article className="dark bg-hero-gradient rounded-xl shadow-ambient p-5 sm:p-8 text-foreground">
      <span className="label-sm">{t(standalone ? "balance" : detail ? "net" : "total")}</span>
      <p className="mt-2 text-3xl font-bold tracking-tight min-[360px]:text-4xl sm:text-5xl sensitive-amount break-words">
        {f(standalone ? debt : net)}
      </p>
      {!standalone && (
        <div className="grid grid-cols-2 divide-x divide-border mt-5">
          <div className="pr-3">
            <span className="label-sm">{t(detail ? "value" : "assets")}</span>
            <p className="mt-1 font-semibold sensitive-amount break-words">{f(value)}</p>
          </div>
          <div className="pl-3">
            <span className="label-sm">{t(detail ? "balance" : "debt")}</span>
            <p className="mt-1 font-semibold sensitive-amount break-words">{f(debt)}</p>
          </div>
        </div>
      )}
    </article>
  );
}
export function Line({
  label,
  children,
  strong = false,
}: {
  label: string;
  children: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div
      className={
        "flex items-baseline flex-wrap justify-between gap-x-3 gap-y-1 text-sm " +
        (strong ? "pt-3 border-t font-semibold" : "text-muted-foreground")
      }
    >
      <span>{label}</span>
      <span
        className={
          "sensitive-amount font-semibold tabular-nums " +
          (strong ? "text-base text-primary-text" : "text-foreground")
        }
      >
        {children}
      </span>
    </div>
  );
}
