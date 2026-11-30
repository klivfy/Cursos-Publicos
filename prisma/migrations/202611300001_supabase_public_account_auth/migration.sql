BEGIN;

ALTER TABLE "PublicAccount"
    ALTER COLUMN "email" DROP NOT NULL,
    ADD COLUMN "phone" VARCHAR(16),
    ADD COLUMN "supabaseUserId" TEXT,
    ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "PublicAccount_phone_key" ON "PublicAccount"("phone");
CREATE UNIQUE INDEX "PublicAccount_supabaseUserId_key" ON "PublicAccount"("supabaseUserId");

ALTER TABLE "PublicAccount"
    DROP CONSTRAINT "PublicAccount_email_canonical",
    DROP CONSTRAINT "PublicAccount_verified_credentials",
    ADD CONSTRAINT "PublicAccount_email_canonical" CHECK (
        "email" IS NULL OR (
            "email" <> '' AND "email" = lower(btrim("email")) AND "email" !~ '[[:space:]]'
        )
    ),
    ADD CONSTRAINT "PublicAccount_phone_e164" CHECK (
        "phone" IS NULL OR "phone" ~ '^\+[1-9][0-9]{7,14}$'
    ),
    ADD CONSTRAINT "PublicAccount_auth_identity" CHECK (
        ("email" IS NOT NULL OR "phone" IS NOT NULL)
        AND (("passwordHash" IS NULL) = ("emailVerifiedAt" IS NULL)
             OR "supabaseUserId" IS NOT NULL)
    );

COMMIT;
