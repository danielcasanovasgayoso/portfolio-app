-- Per-user benchmark for the investments performance comparison: the ISIN of
-- one of the user's own assets. NULL keeps the default market index.
ALTER TABLE "Settings" ADD COLUMN "benchmarkIsin" TEXT;
