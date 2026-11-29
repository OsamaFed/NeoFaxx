# Database migrations

This directory holds numbered PostgreSQL migrations. The baseline schema lives
at `0001_baseline.sql`; future migrations are added alongside it as `NNNN_description.sql`.

## Naming and ordering

- Files use the form `NNNN_description.sql` where `NNNN` is at least four digits
  (e.g. `0001_baseline.sql`, `0012_add_recipe_fats.sql`).
- Versions sort numerically, then by filename, so `0002_...` always runs after `0001_...`.

## Checksums

- Each applied migration records a sha256 checksum of its raw file bytes in the
  `schema_migrations` bookkeeping table.
- Checksums are immutable once applied: a mismatch fails the whole run.
- To change a migration, add a new file with a new version instead of editing an
  already-applied one.

## Transaction rules

- Migration files must not contain `BEGIN`, `COMMIT` or `ROLLBACK` statements;
  the runner owns the transaction per migration.
- Do not use `CREATE INDEX CONCURRENTLY`; it is illegal inside a transaction.

## Schema

- The production target schema is `public`.

## Running

- `npm run db:migrate` runs pending migrations.
- Migrations never run at app startup; they are invoked explicitly via the CLI.
