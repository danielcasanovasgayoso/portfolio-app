"use client";

import { useId, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon, ChevronDown, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { enGB, es } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { controlClass } from "@/components/ui/control";
import { cn } from "@/lib/utils";

// Align controls at the bottom of their grid row when one caption wraps.
const field = "flex min-w-0 flex-col justify-end gap-1.5 text-sm font-medium";
const control = cn(controlClass, "block w-full max-w-full font-normal tabular-nums");

export function Field({
  label,
  type = "number",
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={field}>
      <span>{label}</span>
      <input
        type={type}
        {...(type === "number" && {
          inputMode: props.step === 1 ? "numeric" : "decimal",
          min: 0,
          max: 1e9,
          step: 0.01,
        })}
        required
        {...props}
        className={control}
      />
    </label>
  );
}

export function Choice({
  label,
  ...props
}: { label: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className={field}>
      <span>{label}</span>
      <span className="relative min-w-0">
        <select {...props} className={cn(control, "appearance-none pr-10")} />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </span>
    </label>
  );
}

// Keep calendar dates in local time. Converting to UTC before formatting can
// change the day. The hidden value preserves the existing ISO FormData contract.
export function DateField({
  label,
  name,
  value,
  defaultValue,
  onChange,
  optional = false,
  min = "1900-01-01",
  max,
}: {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (date: string) => void;
  optional?: boolean;
  min?: string;
  max: string;
}) {
  const id = useId();
  const t = useTranslations("common");
  const locale = useLocale() === "es" ? es : enGB;
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(defaultValue ?? "");
  const date = value ?? selected;
  const canClear = optional && !!date;
  const first = parseISO(min);
  const last = parseISO(max);
  const month = !date || date > max ? last : date < min ? first : parseISO(date);

  function change(next: string) {
    if (onChange) onChange(next);
    else setSelected(next);
    setOpen(false);
  }

  return (
    <div className={field}>
      <label htmlFor={id}>{label}</label>
      <div className="relative min-w-0">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            id={id}
            type="button"
            className={cn(
              control,
              "flex items-center gap-2 text-left hover:bg-muted/50",
              canClear && "pr-11",
              !date && "text-muted-foreground",
            )}
          >
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {date ? format(parseISO(date), "dd/MM/yyyy") : t("pickDate")}
          </DialogTrigger>
          <DialogContent className="w-[19rem] max-w-[calc(100vw-1rem)] justify-items-center max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] overflow-y-auto gap-0 p-0">
            <DialogTitle className="w-full px-4 pr-11 pt-3 pb-2 text-sm">{label}</DialogTitle>
            <Calendar
              className="[--cell-size:min(2.4rem,12vw)]"
              mode="single"
              locale={locale}
              selected={date ? parseISO(date) : undefined}
              defaultMonth={month}
              startMonth={first}
              endMonth={last}
              disabled={[{ before: first }, { after: last }]}
              onSelect={(day) => {
                if (day) change(format(day, "yyyy-MM-dd"));
                else if (optional) change("");
              }}
            />
          </DialogContent>
        </Dialog>
        {canClear && (
          <button
            type="button"
            aria-label={t("clearDate")}
            onClick={() => change("")}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {name && <input type="hidden" name={name} value={date} />}
    </div>
  );
}
