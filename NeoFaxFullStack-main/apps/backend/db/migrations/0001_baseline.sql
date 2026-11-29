
CREATE SCHEMA IF NOT EXISTS "public";
CREATE TABLE IF NOT EXISTS "goals" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL CONSTRAINT "goals_user_id_key" UNIQUE,
	"calories" integer NOT NULL,
	"protein" numeric(10, 2) NOT NULL,
	"carbs" numeric(10, 2) NOT NULL,
	"fat" numeric(10, 2) NOT NULL
);
CREATE TABLE IF NOT EXISTS "meals" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"calories" integer NOT NULL,
	"protein" numeric(10, 2) NOT NULL,
	"carbs" numeric(10, 2) NOT NULL,
	"fat" numeric(10, 2) NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"micronutrients" jsonb,
	"serving_size" double precision,
	"serving_unit" text,
	"validation_status" text NOT NULL DEFAULT 'normal' CHECK (validation_status IN ('normal', 'warning'))
);
CREATE TABLE IF NOT EXISTS "oauth_accounts" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL,
	"provider" text NOT NULL,
	"provider_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "oauth_accounts_provider_provider_user_id_key" UNIQUE("provider","provider_user_id")
);
CREATE TABLE IF NOT EXISTS "revoked_tokens" (
	"jti" text PRIMARY KEY,
	"expires_at" timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS "refresh_rotations" (
	"jti" text PRIMARY KEY,
	"token" text NOT NULL,
	"refresh_token" text NOT NULL,
	"expires_at" timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS "users" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL CONSTRAINT "users_email_key" UNIQUE,
	"password" text,
	"created_at" timestamp DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "goals_pkey" ON "goals" ("id");
CREATE UNIQUE INDEX IF NOT EXISTS "goals_user_id_key" ON "goals" ("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "meals_pkey" ON "meals" ("id");
CREATE UNIQUE INDEX IF NOT EXISTS "oauth_accounts_pkey" ON "oauth_accounts" ("id");
CREATE UNIQUE INDEX IF NOT EXISTS "oauth_accounts_provider_provider_user_id_key" ON "oauth_accounts" ("provider","provider_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "revoked_tokens_pkey" ON "revoked_tokens" ("jti");
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users" ("email");
CREATE UNIQUE INDEX IF NOT EXISTS "users_pkey" ON "users" ("id");
CREATE INDEX IF NOT EXISTS "meals_user_id_date_idx" ON "meals" ("user_id","date");
-- Added after the table shipped. CREATE TABLE IF NOT EXISTS above does not alter
-- an existing table, so a database created before this column needs the ALTER.
-- Both statements are idempotent and safe to re-run.
ALTER TABLE "meals" ADD COLUMN IF NOT EXISTS "validation_status" text NOT NULL DEFAULT 'normal';
-- Serving metadata is optional for existing meals; never guess an old meal's weight.
ALTER TABLE "meals" ADD COLUMN IF NOT EXISTS "serving_size" double precision;
ALTER TABLE "meals" ADD COLUMN IF NOT EXISTS "serving_unit" text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meals_serving_check') THEN
    BEGIN
    ALTER TABLE "meals" ADD CONSTRAINT "meals_serving_check" CHECK (
      ("serving_size" IS NULL AND "serving_unit" IS NULL)
      OR ("serving_size" IS NOT NULL AND "serving_unit" IS NOT NULL
          AND "serving_size" > 0 AND "serving_size" <= 5000
          AND "serving_unit" IN ('g', 'ml', 'serving'))
    );
    EXCEPTION WHEN check_violation OR foreign_key_violation THEN
      RAISE NOTICE 'constraint meals_serving_check not added: existing rows violate it';
    END;
  END IF;
END $$;
-- Recipes are independent of logged meals: meal snapshots have no recipe FK.
CREATE TABLE IF NOT EXISTS "recipes" (
  "id" serial PRIMARY KEY,
  "user_id" integer NOT NULL,
  "name" text NOT NULL,
  "servings" integer NOT NULL CHECK (servings > 0 AND servings <= 100),
  "ingredients" jsonb NOT NULL,
  "calories" integer NOT NULL,
  "protein" numeric(10, 2) NOT NULL,
  "carbs" numeric(10, 2) NOT NULL,
  "fat" numeric(10, 2) NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "recipes_user_id_idx" ON "recipes" ("user_id");
ALTER TABLE "meals" ADD COLUMN IF NOT EXISTS "ingredients" jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recipes_user_id_fkey') THEN
    BEGIN
    ALTER TABLE "recipes" ADD CONSTRAINT "recipes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'constraint recipes_user_id_fkey not added: existing rows violate it';
    END;
  END IF;
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meals_validation_status_check') THEN
    BEGIN
    ALTER TABLE "meals" ADD CONSTRAINT "meals_validation_status_check" CHECK ("validation_status" IN ('normal', 'warning'));
    EXCEPTION WHEN check_violation OR foreign_key_violation THEN
      RAISE NOTICE 'constraint meals_validation_status_check not added: existing rows violate it';
    END;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "revoked_tokens_expires_at_idx" ON "revoked_tokens" ("expires_at");
CREATE INDEX IF NOT EXISTS "refresh_rotations_expires_at_idx" ON "refresh_rotations" ("expires_at");
CREATE INDEX IF NOT EXISTS "oauth_accounts_user_id_idx" ON "oauth_accounts" ("user_id");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'goals_user_id_fkey') THEN
    BEGIN
    ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'constraint goals_user_id_fkey not added: existing rows violate it';
    END;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meals_user_id_fkey') THEN
    BEGIN
    ALTER TABLE "meals" ADD CONSTRAINT "meals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'constraint meals_user_id_fkey not added: existing rows violate it';
    END;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'oauth_accounts_user_id_fkey') THEN
    BEGIN
    ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'constraint oauth_accounts_user_id_fkey not added: existing rows violate it';
    END;
  END IF;
END $$;
