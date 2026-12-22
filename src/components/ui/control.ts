/**
 * Look shared by every form control: text inputs, selects and date pickers.
 * 16px on phones, because iOS zooms the page into anything smaller on focus.
 */
export const controlClass =
  "h-11 min-w-0 rounded-md border border-input bg-card px-3 text-[16px] text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm";
