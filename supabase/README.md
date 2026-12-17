# KME Projects on Supabase (live mode)

With `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set at build time, Projects stores everything in the shared KME Supabase
project and signs people in with Supabase Auth (the same accounts as the other KME apps). Without them it behaves as before:
Firebase sign-in, or the browser demo with sample data.

1. In the Supabase SQL editor run `migrations/0001_profiles.sql` (shared by every KME app; safe to run again), then `migrations/0002_projects.sql`.
2. Add people under Authentication, then make the Owner: `update public.profiles set role = 'Owner' where email = '…';`.
3. In this repository: Settings, Secrets and variables, Actions, Variables: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the anon key is public by design; never use the service_role key). Re-run the Pages workflow.

Project roles are the ones the app already had (owner, admin, member, viewer) and are enforced by the database:
viewers read; members add and move tasks, sprints, subtasks and comments and edit their own tasks; admins also manage members, invites and
any task; only the owner deletes a project. Issue keys (CORE-12) and the project owner are set by the database. Joining is by invite code
(`projectId:inviteId`) through `pm_join()`, which decides the role from the invite.

`tests/policies.check.mjs` runs both migrations on an in-memory Postgres (`@electric-sql/pglite`, install it in a scratch folder) and tries to break the rules: 58 checks.
Unit tests (`bun run test`) cover the data layer against a fake client. **Not yet tested against a real Supabase project.**
KME BI still reads Projects from the browser demo bus; it does not read these tables yet.
