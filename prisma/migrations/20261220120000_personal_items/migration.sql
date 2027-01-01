CREATE TABLE "PersonalItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    CONSTRAINT "PersonalItem_pkey" PRIMARY KEY ("userId", "id")
);
ALTER TABLE "PersonalItem" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "PersonalItem" FROM anon, authenticated;
