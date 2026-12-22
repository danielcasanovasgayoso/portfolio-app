"use client";

import { useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { enGB, es } from "react-day-picker/locale";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { controlClass } from "@/components/ui/control";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

// Everything else (id, aria-*) goes to the trigger, so it works in FormControl.
interface DatePickerProps
  extends Omit<React.ComponentProps<typeof PopoverTrigger>, "value" | "onChange"> {
  value: Date | undefined;
  /** Only receives `undefined` when `clearable`. */
  onChange: (value: Date | undefined) => void;
  /** Shown while there is no date. */
  placeholder?: string;
  /** Adds a button that empties the field. */
  clearable?: boolean;
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  clearable = false,
  className,
  ...props
}: DatePickerProps) {
  const t = useTranslations("common");
  const locale = useLocale() === "es" ? es : enGB;
  const [open, setOpen] = useState(false);
  const canClear = clearable && !!value;

  return (
    <div className={cn("relative w-full", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          className={cn(
            controlClass,
            "flex w-full items-center gap-1.5 px-2.5 text-left hover:bg-muted/50",
            canClear && "pr-9",
            !value && "text-muted-foreground"
          )}
          {...props}
        >
          <CalendarIcon
            className={cn(
              "hidden h-4 w-4 shrink-0 text-muted-foreground",
              // The clear button takes its place on phones
              canClear ? "sm:block" : "min-[360px]:block"
            )}
            aria-hidden
          />
          <span className="truncate tabular-nums">
            {value ? format(value, "dd/MM/yyyy") : (placeholder ?? t("pickDate"))}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            locale={locale}
            selected={value}
            defaultMonth={value}
            onSelect={(date) => {
              // Picking the selected day again deselects it: only empty the
              // field when that is allowed.
              if (date || clearable) onChange(date);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {canClear && (
        <button
          type="button"
          aria-label={t("clearDate")}
          onClick={() => onChange(undefined)}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
