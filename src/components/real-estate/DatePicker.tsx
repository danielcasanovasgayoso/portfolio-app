"use client";

import { format, parseISO } from "date-fns";
import { DatePicker as DateField } from "@/components/ui/date-picker";

interface DatePickerProps {
  value: string; // yyyy-MM-dd
  onChange: (value: string) => void;
  placeholder?: string;
}

/** The shared date picker for forms that keep the date as yyyy-MM-dd text. */
export function DatePicker({ value, onChange, ...props }: DatePickerProps) {
  return (
    <DateField
      value={value ? parseISO(value) : undefined}
      onChange={(date) => date && onChange(format(date, "yyyy-MM-dd"))}
      {...props}
    />
  );
}
