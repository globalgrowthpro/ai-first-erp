# Database Copy (`database_copy`)

This folder contains a complete copy of the database schema, migrations, and TypeScript types for **AI-First ERP**, ready to deploy into a new Supabase project.

## Contents

- `migrations/` — All **59** chronological SQL migration files copied from `supabase/migrations/`.
- `full_schema.sql` — Single consolidated SQL file combining all 59 migrations in exact chronological order.
- `config.toml` — Supabase project configuration (copied from `supabase/config.toml`).
- `types.ts` — Generated Supabase TypeScript types (copied from `src/integrations/supabase/types.ts`).

## How to Use in a New Supabase Project

### Option A: Using Supabase CLI (Recommended)
1. Copy `migrations/` and `config.toml` into the new project's `supabase/` folder.
2. Update `project_id` inside `config.toml` to match your new Supabase project reference ID.
3. Link and push migrations:
   ```bash
   supabase link --project-ref <YOUR_NEW_PROJECT_ID>
   supabase db push
   ```

### Option B: Using Supabase Dashboard SQL Editor
1. Open your new Supabase project → **SQL Editor**.
2. Paste and run `full_schema.sql` (or run the files in `migrations/` one by one in filename order).

## Notes
- Update your new project's `.env` with the new `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- If your new project does not need the Wazeer-specific seed data, review or skip the `*_seed_*.sql` migration files in `migrations/` before running.
