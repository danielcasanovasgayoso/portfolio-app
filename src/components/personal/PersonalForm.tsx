"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import { controlClass } from "@/components/ui/control";
import { Button } from "@/components/ui/button";
import { savePersonalItem } from "@/actions/personal";
import { PersonalItemSchema, type PersonalRecord, type PersonalAsset } from "@/lib/personal";
import { monthAt } from "@/services/personal.calc";

export function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block min-w-0 text-sm font-medium space-y-1.5">
      <span>{label}</span>
      <input
        type="number"
        step="0.01"
        min="0"
        max="1000000000"
        required
        {...props}
        className={controlClass + " w-full block"}
      />
    </label>
  );
}

const percent = (x: number) => Number((100 * x).toFixed(6));
const box = "space-y-4 rounded-xl bg-card p-5 shadow-ambient";
const grid = "grid grid-cols-1 min-[390px]:grid-cols-2 gap-3";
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
  const asset = item?.payload.asset,
    loan = item?.payload.loan;
  const [standalone, setStandalone] = useState(!!item && !asset);
  const [financed, setFinanced] = useState(!!loan || addFinance);
  const [type, setType] = useState<PersonalAsset["type"]>(asset?.type ?? "car");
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
    <div className="pb-nav">
      <SubPageHeader
        title={item ? t("edit") : t("add")}
        backHref="/personal"
        backLabel={c("back")}
        actions={
          onCancel ? (
            <Button size="sm" variant="ghost" onClick={onCancel}>
              {c("cancel")}
            </Button>
          ) : undefined
        }
      />
      <SubPageMain>
        <form onSubmit={submit} className="space-y-4 mx-auto max-w-xl">
          {!item && (
            <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
              {[false, true].map((v) => (
                <button
                  type="button"
                  className="rounded-md py-2.5 text-sm font-medium aria-pressed:bg-card aria-pressed:shadow-sm"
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
            <Field
              name="name"
              type="text"
              label={t("name")}
              defaultValue={item?.payload.name}
              maxLength={100}
            />
            {!standalone && (
              <>
                <label className="block text-sm font-medium">
                  {t("type")}
                  <select
                    className={controlClass + " w-full mt-1.5"}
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
                  </select>
                </label>
                <div className={grid}>
                  <Field
                    label={t("purchase")}
                    type="date"
                    min="1900-01-01"
                    max={today}
                    step={1}
                    value={purchase}
                    onChange={(e) => setPurchase(e.target.value)}
                  />
                  {type !== "other" && (
                    <Field
                      name="registered"
                      label={t("registered")}
                      type="date"
                      min="1900-01-01"
                      max={purchase}
                      step={1}
                      required={false}
                      defaultValue={asset?.registered}
                    />
                  )}
                  <Field name="price" label={t("price")} min={0.01} defaultValue={asset?.price} />
                  {!asset && <Field name="current" label={t("current")} required={false} />}
                </div>
              </>
            )}
          </section>
          {!standalone && (
            <section className={box}>
              <label className="block font-semibold">
                {t("method")}
                <select
                  className={controlClass + " w-full mt-2 font-normal"}
                  value={method}
                  onChange={(e) => setMethod(e.target.value as typeof method)}
                >
                  {(["manual", "linear", "percentage", "tiered"] as const).map((x) => (
                    <option key={x} value={x}>
                      {t(x)}
                    </option>
                  ))}
                </select>
              </label>
              {method === "linear" && (
                <Field name="annualLoss" label={t("annualLoss")} defaultValue={asset?.annualLoss} />
              )}
              {method === "percentage" && (
                <Field
                  name="annual"
                  label={t("annual")}
                  max={100}
                  defaultValue={percent(asset?.rates[0] ?? 0.1)}
                />
              )}
              {method === "tiered" && (
                <>
                  <p className="text-sm text-muted-foreground">{t("tierHint")}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
                  <div className="flex flex-wrap gap-2">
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
                <Field name="floor" label={t("floor")} defaultValue={asset?.floor ?? 0} />
              )}
            </section>
          )}
          <section className={box}>
            {!standalone ? (
              <label className="flex gap-3 items-center font-semibold">
                <input
                  className="size-5 accent-primary"
                  type="checkbox"
                  checked={financed}
                  onChange={(e) => setFinanced(e.target.checked)}
                />
                {t("linked")}
              </label>
            ) : (
              <h2 className="font-semibold">{t("loan")}</h2>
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
                  <Field
                    label={t("start")}
                    type="date"
                    min="1900-01-01"
                    max={today}
                    step={1}
                    value={loanDate}
                    onChange={(e) => setStart(e.target.value)}
                  />
                  <Field
                    name="first"
                    label={t("first")}
                    type="date"
                    min={loanDate}
                    max="2200-01-01"
                    step={1}
                    value={first || (loanDate ? monthAt(loanDate, 1) : "")}
                    onChange={(e) => setFirst(e.target.value)}
                  />
                </div>
                <Field name="balloon" label={t("balloon")} defaultValue={loan?.balloon ?? 0} />
                <p className="text-sm text-muted-foreground">{t("loanHint")}</p>
              </>
            )}
          </section>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button disabled={pending} className="w-full" type="submit">
            {pending ? c("loading") : c("save")}
          </Button>
        </form>
      </SubPageMain>
    </div>
  );
}
