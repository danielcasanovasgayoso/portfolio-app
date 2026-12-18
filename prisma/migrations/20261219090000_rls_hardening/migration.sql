-- Defense in depth for Supabase's public Data API (PostgREST), which any
-- holder of the public anon key can call as the `anon` or `authenticated`
-- role.
--
-- The app reaches these tables only through Prisma as `postgres`, the table
-- owner, which has BYPASSRLS: enabling RLS without policies does not affect
-- it. For `anon` and `authenticated`, RLS with no policies denies every row,
-- so a privilege granted by mistake later still exposes nothing.

ALTER TABLE "Asset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CashMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Holding" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImportBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Mortgage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PartialAmortization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Price" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PriceCache" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Property" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PropertyOwner" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PropertyValuation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TickerMapping" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Transaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- The API roles still held TRUNCATE, TRIGGER, REFERENCES and MAINTAIN on
-- every table (RLS does not restrict TRUNCATE). None of them is needed.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- Tables and sequences that future migrations create (as `postgres`) start
-- without those privileges too.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
