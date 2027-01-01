import { z } from "zod";

export const todayISO = () => new Date().toISOString().slice(0, 10);
const date = z.iso.date().refine((d) => d >= "1900-01-01" && d <= "2200-01-01");
const past = date.refine((d) => d <= todayISO());
const amount = z.number().min(0).max(1e9).multipleOf(0.01);
const rate = z
  .number()
  .min(0)
  .max(1)
  .refine((v) => v === 0 || v >= 0.000001);
export const valuationSchema = z.object({ date: past, value: amount });
export const eventSchema = z
  .object({
    date: past,
    amount,
    mode: z.enum(["shorten", "reduce", "balance"]),
  })
  .refine((e) => e.mode === "balance" || e.amount > 0);
function uniqueDates(rows: { date: string }[]) {
  return new Set(rows.map((v) => v.date)).size === rows.length;
}

export const personalLoanSchema = z
  .object({
    principal: amount.positive(),
    rate,
    months: z.int().min(1).max(600),
    start: past,
    first: date,
    balloon: amount,
    fee: amount,
    events: z.array(eventSchema).max(1000).refine(uniqueDates),
  })
  .refine(
    (l) =>
      l.first >= l.start && l.balloon <= l.principal && l.events.every((e) => e.date >= l.start),
    { message: "loanDates" },
  );

export const assetSchema = z
  .object({
    type: z.enum(["car", "motorcycle", "other"]),
    purchase: past,
    registered: past,
    price: amount.positive(),
    floor: amount,
    method: z.enum(["manual", "linear", "percentage", "tiered"]),
    annualLoss: amount,
    rates: z.array(rate).min(1).max(100),
    valuations: z.array(valuationSchema).max(5000).refine(uniqueDates),
  })
  .refine(
    (a) =>
      a.registered <= a.purchase &&
      a.floor <= a.price &&
      a.valuations.every((v) => v.date >= a.purchase),
    { message: "assetDates" },
  );

export const PersonalItemSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    asset: assetSchema.nullable(),
    loan: personalLoanSchema.nullable(),
  })
  .refine((x) => x.asset !== null || x.loan !== null);
export const identitySchema = z.object({ id: z.uuid(), revision: z.int().positive() });
export const backupItemSchema = z.object({ id: z.uuid(), payload: PersonalItemSchema });
export type PersonalItem = z.infer<typeof PersonalItemSchema>;
export type PersonalAsset = z.infer<typeof assetSchema>;
export type PersonalLoan = z.infer<typeof personalLoanSchema>;
export type PersonalRecord = z.infer<typeof identitySchema> & { payload: PersonalItem };
