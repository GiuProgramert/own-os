---
name: db-change
description: Change the PostgreSQL schema safely with Drizzle - edit the tables, generate the migration, review its SQL and apply it. Use when adding, changing, renaming or removing a table, column, index or constraint.
---

# Change the database schema

1. **Edit `apps/api/src/db/schema.ts`.** For the first table, replace `export {}`. Export the row types next to each table, and give multi-word columns a snake_case name in the database:

   ```ts
   export const posts = pgTable("posts", {
     id: integer().primaryKey().generatedAlwaysAsIdentity(),
     title: text().notNull(),
     createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
   });

   export type Post = typeof posts.$inferSelect;
   export type NewPost = typeof posts.$inferInsert;
   ```

2. **Generate the migration:** `pnpm db:generate --name add_posts`. It doesn't connect to the database.

   If it exits with `missing_hints`, it can't tell a rename from a new column or table. Don't guess: a wrong answer drops the data. Use what the user asked for, or ask them, then run it again with the hints it prints:

   ```bash
   pnpm db:generate --name rename_title --hints '[{"type":"rename","kind":"column","from":["public","posts","title"],"to":["public","posts","headline"]}]'
   ```

3. **Read the new `apps/api/drizzle/*/migration.sql`** and look for:
   - `DROP TABLE` or `DROP COLUMN`: loses data.
   - `SET NOT NULL`, or a new `NOT NULL` column without a default: fails if the table has rows.
   - A column type change: can fail or lose precision.
   - A new unique constraint: fails if there are duplicates.

   If the SQL is wrong and the migration hasn't been applied anywhere, delete its folder, fix the schema and generate it again. Never edit or delete an applied migration: add a new one.

4. **Ask before applying it.** Show the SQL and any risk from step 3, then run `pnpm db:migrate` only after the user agrees. It uses `DATABASE_URL` from `.env`: never print its value, and ask which database it is if that isn't clear.

5. **Update the code that uses the table** (the feature's repository, and the service's response mapping), then run `pnpm format`, `pnpm typecheck` and `pnpm lint`.

6. **Remind the user to commit** `schema.ts` and the whole new folder in `apps/api/drizzle` (`migration.sql` and `snapshot.json`) together.
