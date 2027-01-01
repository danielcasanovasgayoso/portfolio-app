"use client";
import { useId, useState, useTransition } from "react";
import { Box, Car, Bike, CreditCard, TrendingDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { SubPageHeader } from "@/components/layout/PageHeader";
import { Choice, DateField, Field } from "./Fields";
import { Button } from "@/components/ui/button";
import { savePersonalItem } from "@/actions/personal";
import { PersonalItemSchema, type PersonalRecord, type PersonalAsset } from "@/lib/personal";
import { monthAt } from "@/services/personal.calc";

const percent = (x: number) => Number((100 * x).toFixed(6));
const box = "@container space-y-5 rounded-xl bg-card p-4 sm:p-6 shadow-ambient";
const grid = "grid grid-cols-1 @min-[28rem]:grid-cols-2 gap-4 [&>:only-child]:col-span-full";
const heading = "flex items-center gap-2.5 text-base font-semibold";
const icon = "size-5 shrink-0 text-primary-text";
const column = "mx-auto w-full max-w-3xl px-4 md:px-8";

export function PersonalForm({
  item,
  today,
  addFinance = false,
  onCancel,
}: {
  item?: PersonalRecord;
  today: string;
  addFinance?: boolean;
  onCancel?: () => void;
}) {
  const t = useTranslations("personal"),
    c = useTranslations("common");
  const router = useRouter();
  const formId = useId();
  const asset = item?.payload.asset,
    loan = item?.payload.loan;
  const [standalone, setStandalone] = useState(!!item && !asset);
  const [financed, setFinanced] = useState(!!loan || addFinance);
  const [type, setType] = useState<PersonalAsset["type"]>(asset?.type ?? "car");
  const AssetIcon = { car: Car, motorcycle: Bike, other: Box }[type];
  const [method, setMethod] = useState<PersonalAsset["method"]>(asset?.method ?? "tiered");
  const [purchase, setPurchase] = useState(asset?.purchase ?? today);
  const [start, setStart] = useState(loan?.start ?? "");
  const [error, setError] = useState("");
  const [pending, run] = useTransition();
  const loanDate = start || (standalone ? today : purchase);
  const [first, setFirst] = useState(loan?.first ?? "");
  const [tiers, setTiers] = useState(
    (asset?.rates ?? [0.2, 0.15, 0.12, 0.1, 0.1, 0.08]).map((x) => String(percent(x))),
  );
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "");
    const num = (key: string) => Number(read(key));
    const parsed = PersonalItemSchema.safeParse({
      name: read("name"),
      asset: standalone
        ? null
        : {
            type,
            method,
            purchase,
            registered: read("registered") || purchase,
            price: num("price"),
            floor: num("floor"),
            annualLoss: num("annualLoss"),
            rates: method === "tiered" ? tiers.map((x) => Number(x) / 100) : [num("annual") / 100],
            valuations:
              asset?.valuations ??
              (read("current") ? [{ date: today, value: num("current") }] : []),
          },
      loan:
        standalone || financed
          ? {
              principal: num("principal"),
              rate: num("rate") / 100,
              months: num("months"),
              fee: num("fee"),
              start: loanDate,
              first: read("first"),
              balloon: num("balloon"),
              events: loan?.events ?? [],
            }
          : null,
    });
    if (!parsed.success) {
      const path = parsed.error.issues[0]?.path[0];
      setError(t(path === "loan" ? "invalidLoan" : path === "asset" ? "invalidAsset" : "invalid"));
      return;
    }
    if (loan && !parsed.data.loan && !window.confirm(t("removeLoan"))) return;
    setError("");
    run(async () => {
      try {
        const result = await savePersonalItem(
          parsed.data,
          item ? { id: item.id, revision: item.revision } : undefined,
        );
        if (!result.success) {
          setError(t(result.code === "NOT_FOUND" ? "stale" : "failed"));
          return;
        }
        if (item) onCancel?.();
        else router.replace("/personal/" + result.data.id);
        router.refresh();
      } catch {
        setError(t("failed"));
      }
    });
  }
  return (
    <div className="personal-editor">
      <div className="mx-auto w-full max-w-3xl">
        <SubPageHeader
          title={item ? t("edit") : t("add")}
          backHref="/personal"
          backLabel={c("back")}
          actions={
            onCancel ? (
              <Button
                variant="ghost"
                disabled={pending}
                onClick={onCancel}
                className="px-3 text-primary-text"
              >
                {c("cancel")}
              </Button>
            ) : undefined
          }
        />
      </div>
      <main className="min-w-0 overflow-y-auto scroll-py-5">
        <form id={formId} onSubmit={submit} className={column + " space-y-4 py-4 sm:py-6"}>
          {!item && (
            <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
              {[false, true].map((v) => (
                <button
                  type="button"
                  className="min-h-11 rounded-md px-2 py-2 text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
                  key={String(v)}
                  aria-pressed={standalone === v}
                  onClick={() => {
                    setStandalone(v);
                    setError("");
                  }}
                >
                  {t(v ? "standaloneLoan" : "asset")}
                </button>
              ))}
            </div>
          )}
          <section className={box}>
            <h2 className={heading}>
              {standalone ? (
                <CreditCard className={icon} aria-hidden />
              ) : (
                <AssetIcon className={icon} aria-hidden />
              )}
              {t(standalone ? "loan" : "assetDetails")}
            </h2>
            <div className={grid}>
              <Field
                name="name"
                type="text"
                label={t("name")}
                defaultValue={item?.payload.name}
                maxLength={100}
              />
              {!standalone && (
                <Choice
                  label={t("type")}
                  value={type}
                  onChange={(e) => {
                    const next = e.target.value as typeof type;
                    setType(next);
                    if (!item) setMethod(next === "other" ? "manual" : "tiered");
                  }}
                >
                  {(["car", "motorcycle", "other"] as const).map((x) => (
                    <option key={x} value={x}>
                      {t(x)}
                    </option>
                  ))}
                </Choice>
              )}
            </div>
            {!standalone && (
              <>
                <div className={grid}>
                  <DateField
                    label={t("purchase")}
                    max={today}
                    value={purchase}
                    onChange={setPurchase}
                  />
                  {type !== "other" && (
                    <DateField
                      name="registered"
                      label={t("registered")}
                      max={purchase}
                      optional
                      defaultValue={asset?.registered}
                    />
                  )}
                </div>
                <div className={grid}>
                  <Field name="price" label={t("price")} min={0.01} defaultValue={asset?.price} />
                  {!asset && <Field name="current" label={t("current")} required={false} />}
                </div>
              </>
            )}
          </section>
          {!standalone && (
            <section className={box}>
              <h2 className={heading}>
                <TrendingDown className={icon} aria-hidden />
                {t("method")}
              </h2>
              <Choice
                label={t("calculation")}
                value={method}
                onChange={(e) => setMethod(e.target.value as typeof method)}
              >
                {(["manual", "linear", "percentage", "tiered"] as const).map((x) => (
                  <option key={x} value={x}>
                    {t(x)}
                  </option>
                ))}
              </Choice>
              {method === "tiered" && (
                <>
                  <p className="text-sm text-muted-foreground">{t("tierHint")}</p>
                  <div className="grid grid-cols-2 @min-[23rem]:grid-cols-3 gap-3">
                    {tiers.map((v, i) => (
                      <Field
                        key={i}
                        label={t("year", { year: i + 1 })}
                        max={100}
                        value={v}
                        onChange={(e) =>
                          setTiers(tiers.map((x, j) => (j === i ? e.target.value : x)))
                        }
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 [&>button]:min-h-11">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={tiers.length >= 100}
                      onClick={() => setTiers([...tiers, tiers.at(-1) ?? "0"])}
                    >
                      {t("more")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={tiers.length === 1}
                      onClick={() => setTiers(tiers.slice(0, -1))}
                    >
                      {t("less")}
                    </Button>
                  </div>
                </>
              )}
              {method !== "manual" && (
                <div className={grid}>
                  {method === "linear" && (
                    <Field
                      name="annualLoss"
                      label={t("annualLoss")}
                      defaultValue={asset?.annualLoss}
                    />
                  )}
                  {method === "percentage" && (
                    <Field
                      name="annual"
                      label={t("annual")}
                      max={100}
                      defaultValue={percent(asset?.rates[0] ?? 0.1)}
                    />
                  )}
                  <Field name="floor" label={t("floor")} defaultValue={asset?.floor ?? 0} />
                </div>
              )}
            </section>
          )}
          <section className={box}>
            {!standalone ? (
              <label className={heading + " relative min-h-11 cursor-pointer"}>
                <CreditCard className={icon} aria-hidden />
                {t("linked")}
                <input
                  className="peer sr-only"
                  type="checkbox"
                  checked={financed}
                  onChange={(e) => setFinanced(e.target.checked)}
                />
                <span
                  aria-hidden
                  className="ml-auto flex h-7 w-[3rem] shrink-0 items-center rounded-full bg-control p-1 transition-colors after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-[1.25rem] peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
                />
              </label>
            ) : (
              <h2 className={heading}>{t("terms")}</h2>
            )}
            {(standalone || financed) && (
              <>
                <div className={grid}>
                  <Field
                    name="principal"
                    label={t("principal")}
                    min={0.01}
                    defaultValue={loan?.principal}
                  />
                  <Field
                    name="rate"
                    label={t("rate")}
                    max={100}
                    step={0.001}
                    defaultValue={loan ? percent(loan.rate) : undefined}
                  />
                  <Field
                    name="months"
                    label={t("months")}
                    min={1}
                    max={600}
                    step={1}
                    defaultValue={loan?.months}
                  />
                  <Field name="fee" label={t("fee")} defaultValue={loan?.fee ?? 0} />
                  <DateField label={t("start")} max={today} value={loanDate} onChange={setStart} />
                  <DateField
                    name="first"
                    label={t("first")}
                    min={loanDate}
                    max="2200-01-01"
                    value={first || monthAt(loanDate, 1)}
                    onChange={setFirst}
                  />
                </div>
                <Field name="balloon" label={t("balloon")} defaultValue={loan?.balloon ?? 0} />
                <p className="text-sm text-muted-foreground">{t("loanHint")}</p>
              </>
            )}
          </section>
        </form>
      </main>
      <footer className="border-t border-border bg-background pt-3">
        <div className={column}>
          {error && (
            <p role="alert" className="mb-3 max-h-[20dvh] overflow-y-auto text-sm text-destructive">
              {error}
            </p>
          )}
          <Button disabled={pending} className="w-full font-semibold" type="submit" form={formId}>
            {pending ? c("loading") : c("save")}
          </Button>
        </div>
      </footer>
    </div>
  );
}
