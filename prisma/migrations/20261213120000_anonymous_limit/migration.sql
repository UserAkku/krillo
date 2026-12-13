CREATE TABLE "AnonymousLimit" (
  "ipHash" TEXT PRIMARY KEY,
  "startedAt" TIMESTAMPTZ(3) NOT NULL,
  "failed" BOOLEAN NOT NULL DEFAULT false
);
