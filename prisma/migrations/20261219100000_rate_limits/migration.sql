-- Fixed-window request counters for rate limiting (src/lib/rate-limit.ts).
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- Same posture as every other table: no access through the public Data API.
ALTER TABLE "RateLimit" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "RateLimit" FROM anon, authenticated;
