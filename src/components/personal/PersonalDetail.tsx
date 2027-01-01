"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Plus } from "lucide-react";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/control";
import { useFormatters } from "@/lib/use-formatters";
import { gainTextClass } from "@/lib/formatters";
import { deletePersonalItem, savePersonalItem } from "@/actions/personal";
import type { PersonalItem, PersonalRecord, PersonalLoan } from "@/lib/personal";
import { personalSnapshot } from "@/services/personal.calc";
import { Amounts, Line } from "./Amounts";
import { PersonalForm, Field } from "./PersonalForm";

const panel = "bg-card shadow-ambient rounded-xl p-5 space-y-3";
export function PersonalDetail({ item, today }: { item: PersonalRecord; today: string }) {
  const t = useTranslations("personal"),
    c = useTranslations("common");
  const { formatCurrency: f, formatPercent, formatNumber, formatDate } = useFormatters();
  const router = useRouter();
  const [editing, setEditing] = useState<"edit" | "finance" | null>(null);
  const [error, setError] = useState("");
  const [pending, run] = useTransition();
  const { name, asset, loan } = item.payload;
  const snapshot = personalSnapshot(item.payload, today);
  const next = snapshot.schedule.find((r) => r.date > today);
  const change = snapshot.value - (asset?.price ?? 0);
  const identity = { id: item.id, revision: item.revision };
  function persist(payload: PersonalItem | null) {
    setError("");
    run(async () => {
      try {
        const result = payload
          ? await savePersonalItem(payload, identity)
          : await deletePersonalItem(identity);
        if (!result.success) {
          setError(
            t(
              result.code === "NOT_FOUND"
                ? "stale"
                : result.code === "VALIDATION_ERROR"
                  ? "invalid"
                  : "failed",
            ),
          );
          return;
        }
        if (!payload) router.replace("/personal");
        router.refresh();
      } catch {
        setError(t("failed"));
      }
    });
  }
  function add(e: React.FormEvent<HTMLFormElement>, valuation: boolean) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date")),
      amount = Number(data.get("amount"));
    if (valuation && asset) {
      if (asset.valuations.some((v) => v.date === date)) {
        setError(t("duplicate"));
        return;
      }
      persist({
        ...item.payload,
        asset: { ...asset, valuations: [...asset.valuations, { date, value: amount }] },
      });
    } else if (loan) {
      if (loan.events.some((v) => v.date === date)) {
        setError(t("duplicate"));
        return;
      }
      const mode = data.get("mode") as PersonalLoan["events"][number]["mode"];
      persist({
        ...item.payload,
        loan: { ...loan, events: [...loan.events, { date, mode, amount }] },
      });
    }
  }
  function events(valuation: boolean) {
    const entries = valuation ? asset?.valuations : loan?.events;
    return (
      <>
        {entries &&
          [...entries]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((x) => (
              <div
                key={x.date}
                className="flex items-center justify-between flex-wrap gap-1 text-sm"
              >
                <span>
                  {formatDate(x.date)}
                  {"mode" in x && (
                    <span className="block text-xs text-muted-foreground">{t(x.mode)}</span>
                  )}
                </span>
                <span className="flex gap-1 items-center">
                  <span className="sensitive-amount">{f("amount" in x ? x.amount : x.value)}</span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={pending}
                    aria-label={c("delete") + " " + formatDate(x.date)}
                    onClick={() => {
                      if (!window.confirm(t("removeEvent"))) return;
                      if (valuation && asset)
                        persist({
                          ...item.payload,
                          asset: {
                            ...asset,
                            valuations: asset.valuations.filter((v) => v.date !== x.date),
                          },
                        });
                      else if (loan)
                        persist({
                          ...item.payload,
                          loan: { ...loan, events: loan.events.filter((v) => v.date !== x.date) },
                        });
                    }}
                  >
                    <Trash2 />
                  </Button>
                </span>
              </div>
            ))}
        <details>
          <summary className="cursor-pointer rounded-xl py-3 bg-primary/10 text-primary-text flex items-center justify-center gap-2 text-sm font-medium">
            <Plus className="size-4" />
            {t(valuation ? "appraise" : "adjust")}
          </summary>
          <form onSubmit={(e) => add(e, valuation)} className="mt-4 space-y-3">
            {!valuation && (
              <label className="block text-sm">
                {t("operation")}
                <select className={controlClass + " w-full mt-1"} name="mode">
                  {(["reduce", "shorten", "balance"] as const).map((x) => (
                    <option key={x} value={x}>
                      {t(x)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Field
              label={t("date")}
              name="date"
              type="date"
              min={valuation ? asset?.purchase : loan?.start}
              max={today}
              defaultValue={today}
              step={1}
            />
            <Field label={t("amount")} name="amount" />
            <Button disabled={pending} className="w-full" type="submit">
              {c("save")}
            </Button>
          </form>
        </details>
      </>
    );
  }
  if (editing)
    return (
      <PersonalForm
        item={item}
        today={today}
        addFinance={editing === "finance"}
        onCancel={() => setEditing(null)}
      />
    );
  return (
    <div className="pb-nav">
      <SubPageHeader
        title={name}
        backHref="/personal"
        backLabel={c("back")}
        actions={
          <>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t("edit")}
              onClick={() => setEditing("edit")}
              disabled={pending}
            >
              <Pencil />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={c("delete")}
              disabled={pending}
              onClick={() => {
                if (window.confirm(t("confirm"))) persist(null);
              }}
            >
              <Trash2 />
            </Button>
          </>
        }
      />
      <SubPageMain>
        <Amounts {...snapshot} standalone={!asset} detail />
        {asset && (
          <section className={panel}>
            <h2 className="font-semibold text-lg">{t("valuation")}</h2>
            <Line label={t("purchase")}>{formatDate(asset.purchase)}</Line>
            <Line label={t("paid")}>{f(asset.price)}</Line>
            <Line label={t("method")}>{t(asset.method)}</Line>
            <Line label={t("change")} strong>
              <span className={gainTextClass(change)}>
                {f(change)} · {formatPercent(change / asset.price)}
              </span>
            </Line>
            <p className="text-xs text-muted-foreground">{t("appraisalHint")}</p>
            {events(true)}
          </section>
        )}
        {loan ? (
          <section className={panel}>
            <h2 className="font-semibold text-lg">{t("finance")}</h2>
            <Line label={t("capital")}>{f(loan.principal)}</Line>
            <Line label={t("tin")}>{formatNumber(loan.rate * 100)} %</Line>
            {loan.fee > 0 && <Line label={t("feePaid")}>{f(loan.fee)}</Line>}
            {loan.balloon > 0 && <Line label={t("extra")}>{f(loan.balloon)}</Line>}
            {next && (
              <Line label={t("next") + " · " + formatDate(next.date)} strong>
                {f(next.payment)}
              </Line>
            )}
            <p className="text-xs text-muted-foreground">{t("scheduleHint")}</p>
            {events(false)}
            <details>
              <summary className="cursor-pointer text-sm font-semibold py-3 text-primary-text">
                {t("schedule")}
              </summary>
              <div className="overflow-auto max-h-80">
                <table className="w-full text-xs text-right tabular-nums whitespace-nowrap">
                  <thead className="sticky top-0 bg-card">
                    <tr>
                      {(["date", "payment", "interest", "balance"] as const).map((x) => (
                        <th className="p-2 first:text-left" key={x}>
                          {t(x)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.schedule.map((r) => (
                      <tr key={r.kind + r.date} className="border-t">
                        <td className="text-left p-2">
                          {formatDate(r.date)}
                          {r.kind !== "payment" && <div>{t(r.kind)}</div>}
                        </td>
                        <td className="p-2 sensitive-amount">{f(r.payment)}</td>
                        <td className="p-2 sensitive-amount">{f(r.interest)}</td>
                        <td className="p-2 sensitive-amount">{f(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        ) : (
          <Button className="w-full" variant="outline" onClick={() => setEditing("finance")}>
            {t("addLoan")}
          </Button>
        )}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </SubPageMain>
    </div>
  );
}
