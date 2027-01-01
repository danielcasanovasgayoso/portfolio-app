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
  const total = f(standalone ? debt : net);
  const stack = Math.max(f(value).length, f(debt).length) > 12;
  return (
    <article className="@container dark bg-hero-gradient rounded-xl shadow-ambient p-4 sm:p-8 text-foreground">
      <span className="label-sm">{t(standalone ? "balance" : detail ? "net" : "total")}</span>
      <p
        className="mt-2 font-bold leading-tight tracking-tight sensitive-amount wrap-anywhere"
        style={{ fontSize: `clamp(1.125rem, ${155 / Math.max(12, total.length)}cqi, 2.75rem)` }}
      >
        {total}
      </p>
      {!standalone && (
        <div
          className={`mt-5 grid gap-y-3 divide-border ${stack ? "divide-y @min-[28rem]:grid-cols-2 @min-[28rem]:divide-x @min-[28rem]:divide-y-0" : "grid-cols-2 divide-x"}`}
        >
          <div className="pr-2">
            <span className="label-sm">{t(detail ? "value" : "assets")}</span>
            <p className="mt-1 text-sm @min-[18rem]:text-base font-semibold sensitive-amount wrap-anywhere">
              {f(value)}
            </p>
          </div>
          <div className={stack ? "pt-3 @min-[28rem]:pt-0 @min-[28rem]:pl-3" : "pl-2"}>
            <span className="label-sm">{t(detail ? "balance" : "debt")}</span>
            <p className="mt-1 text-sm @min-[18rem]:text-base font-semibold sensitive-amount wrap-anywhere">
              {f(debt)}
            </p>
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
          "sensitive-amount font-semibold tabular-nums min-w-0 wrap-anywhere " +
          (strong ? "text-base text-primary-text" : "text-foreground")
        }
      >
        {children}
      </span>
    </div>
  );
}
