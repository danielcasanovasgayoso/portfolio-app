-- Personal access tokens for the MCP endpoint. Only a SHA-256 hash of each
-- token is stored.
CREATE TABLE "ApiToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenPrefix" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash");

CREATE INDEX "ApiToken_userId_idx" ON "ApiToken"("userId");

-- The app reaches this table through Prisma as the table owner, which RLS does
-- not restrict. Enabling RLS with no policies keeps the token hashes out of
-- reach of Supabase's public Data API (anon / authenticated roles).
ALTER TABLE "ApiToken" ENABLE ROW LEVEL SECURITY;
