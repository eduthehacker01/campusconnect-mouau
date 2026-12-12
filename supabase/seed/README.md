# Local Testing Seed Scripts Only

These SQL files are strictly for **local / staging development testing** and are **never auto-run** in production deployments or by Supabase migrations (`supabase/migrations/`).

- `demo_dating_70_bots.sql`: Seeds sample dating profiles for local UI stress-testing.
- `demo_dating_test_accounts.sql`: Seeds test accounts for local dating flow checks.
- `remove_demo_dating_test_accounts.sql`: Cleans up those local test accounts.

**Do NOT execute these files against the production MOUAU Connect Supabase database.**
