import { z } from "zod";

// Investment transaction types enum (transfers are flattened into IN/OUT)
export const TransactionTypeEnum = z.enum([
  "BUY",
  "SELL",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "DIVIDEND",
  "FEE",
]);

/** Messages of the schemas below, by the key that translates them in the forms. */
export const FIELD_ERRORS = {
  invalidNumber: "Must be a valid number",
  assetRequired: "Asset is required",
  assetNameRequired: "Asset name is required when creating a new asset",
  amountPositive: "Amount must be greater than zero",
} as const;

// Decimal string validator (accepts numbers or numeric strings, allows comma as decimal separator)
const decimalString = z
  .string()
  .transform((val) => val.replace(",", "."))
  .pipe(z.string().regex(/^-?\d*\.?\d+$/, FIELD_ERRORS.invalidNumber));

export const AssetClassEnum = z.enum(["FUND", "ETF", "STOCK", "PENSION"]);

// Base transaction schema (without refinements)
const TransactionBaseSchema = z.object({
  assetId: z.string().min(1, FIELD_ERRORS.assetRequired),
  type: TransactionTypeEnum,
  date: z.date(),
  shares: decimalString,
  pricePerShare: decimalString.optional().or(z.literal("")),
  totalAmount: decimalString,
  fees: decimalString.optional().or(z.literal("")),
  // Mirror the cash leg in the Wallet domain (BUY → withdrawal, SELL → deposit)
  walletSync: z.boolean().optional(),
  // New asset fields (when assetId === "__new__")
  newAssetName: z.string().optional(),
  newAssetIsin: z.string().optional(),
  newAssetCategory: AssetClassEnum.optional(),
});

// New asset name required when assetId is "__new__"
const newAssetRefinement = (data: { assetId?: string; newAssetName?: string }) => {
  if (data.assetId === "__new__" && (!data.newAssetName || data.newAssetName.trim() === "")) {
    return false;
  }
  return true;
};

// Create transaction schema with refinements
export const TransactionCreateSchema = TransactionBaseSchema.refine(
  newAssetRefinement,
  {
    message: FIELD_ERRORS.assetNameRequired,
    path: ["newAssetName"],
  }
);

export type TransactionCreateInput = z.infer<typeof TransactionCreateSchema>;

// Update transaction schema (partial)
export const TransactionUpdateSchema = TransactionBaseSchema.partial();

export type TransactionUpdateInput = z.infer<typeof TransactionUpdateSchema>;

// ---------------------------------------------------------------------------
// Wallet (cash)
// ---------------------------------------------------------------------------

export const CashMovementTypeEnum = z.enum(["DEPOSIT", "WITHDRAWAL"]);

export const CashMovementInputSchema = z.object({
  type: CashMovementTypeEnum,
  date: z.date(),
  amount: decimalString.refine((v) => parseFloat(v) > 0, {
    message: FIELD_ERRORS.amountPositive,
  }),
  note: z.string().max(200).optional().or(z.literal("")),
});

export type CashMovementInput = z.infer<typeof CashMovementInputSchema>;

// ---------------------------------------------------------------------------
// Real Estate
// ---------------------------------------------------------------------------

export const MortgageTypeEnum = z.enum(["FIXED", "VARIABLE"]);
export const AmortizationModeEnum = z.enum(["REDUCE_TERM", "REDUCE_INSTALLMENT"]);

export const PropertyOwnerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  sharePct: z.coerce.number().min(0).max(100),
  isSelf: z.coerce.boolean().default(false),
});

// Rates are stored as fractions (e.g. 0.10 for 10%).
export const PropertyInputSchema = z.object({
  name: z.string().min(1, "Name is required"),
  purchaseDate: z.coerce.date(),
  currency: z.string().default("EUR"),
  purchasePrice: z.coerce.number().nonnegative(),
  vatRate: z.coerce.number().min(0).max(1),
  transferTaxRate: z.coerce.number().min(0).max(1),
  purchaseCosts: z.coerce.number().nonnegative(),
  owners: z.array(PropertyOwnerSchema).default([]),
});

export type PropertyInput = z.infer<typeof PropertyInputSchema>;

export const MortgageInputSchema = z
  .object({
    loanAmount: z.coerce.number().positive(),
    downPayment: z.coerce.number().nonnegative(),
    termMonths: z.coerce.number().int().positive(),
    annualInterestRate: z.coerce.number().min(0).max(1),
    type: MortgageTypeEnum.default("FIXED"),
    startDate: z.coerce.date(),
    // Optional interest-only first payment (broken first period).
    initialInterestAmount: z.coerce.number().nonnegative().optional(),
    initialInterestDate: z.coerce.date().optional(),
  })
  .refine(
    (d) => !!d.initialInterestAmount === !!d.initialInterestDate,
    {
      message:
        "Interest-only first payment needs both an amount and a date",
      path: ["initialInterestAmount"],
    }
  );

export type MortgageInputForm = z.infer<typeof MortgageInputSchema>;

export const ValuationInputSchema = z.object({
  date: z.coerce.date(),
  value: z.coerce.number().nonnegative(),
  note: z.string().optional(),
});

export const PartialAmortizationInputSchema = z.object({
  date: z.coerce.date(),
  amount: z.coerce.number().positive(),
  mode: AmortizationModeEnum.default("REDUCE_TERM"),
});

// Transaction filters schema
export const TransactionFiltersSchema = z.object({
  types: z.array(TransactionTypeEnum).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  assetId: z.string().optional(),
  page: z.coerce.number().min(1).default(1),
  perPage: z.coerce.number().min(1).max(100).default(20),
});

export type TransactionFiltersInput = z.infer<typeof TransactionFiltersSchema>;
