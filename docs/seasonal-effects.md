# Seasonal Effects Scheduler — V4.6.12

Management Mode → Seasonal Effects lets Admin and Super Admin create, edit, delete, enable and disable shared schedules. The existing global enable switch and manual effects remain available. In scheduled mode, no eligible schedule means no effect; V4.6.11's fixed recurring calendar is replaced by explicit dated schedules.

Initial schedule: snow, December 1, 2026 through January 5, 2027 inclusive, 8 seconds, all staff, enabled, priority 0. Dates use Asia/Phnom_Penh regardless of device timezone. One matching schedule wins by highest priority, latest start date, then lowest UUID. A winning None schedule suppresses animation. Management audience includes admin, super_admin, manager, marketing and marketing_manager, obtained from the server role function, independently of whether Management Mode is open.

Timed animations retain V4.6.11's once-per-tab-session behavior, including reloads. Continuous animations pause when hidden. Reduced-motion devices never animate. The layer remains decorative, print-hidden and pointer-transparent. Global configuration refreshes every minute while visible and on reconnect/return. Read failures fail closed. Edits and deletes include the row's revision so a stale client cannot silently overwrite a newer change.

## Data and permissions

Apply database/seasonal-effect-schedules.sql once to the existing Sales Tracking project msxvnaintafqdgheutfu before publishing. It adds only showroom_effect_schedules, its role policies and revision trigger and seeds the requested schedule. Public reads expose decorative configuration only. Database policies enforce Admin/Super Admin writes, including direct API attempts; revision and ID metadata cannot be written by clients. No legacy settings, catalog, pricing, promotion, quotation or order tables are changed.

## Verification and release

19 focused tests pass: Cambodia midnight/end-date boundaries, invalid values, deterministic overlaps, audiences, timing, reduced motion, shared CRUD, stale updates/deletes, failed writes, role loss, database grants/RLS and release metadata. Full baseline V4.6.11: 131/137 pass, six failures. Full V4.6.12: 136/142 pass, the same six failures (campaign database expectations, missing Deluxe Arte data, three campaign integration fixtures and obsolete PWA cache assertion). Live database role tests passed for all eight active account roles, including stale-delete protection; all test writes were rolled back. No security-advisor finding referenced the new table or revision trigger.

Deployment uses the existing GitHub Pages main branch. No hosting migration. Remote rollback branch baseline-v4.6.11-20261203 preserves production commit 6ccda6f, including the newer header label and photo signatures. Rollback by reverting the V4.6.12 frontend commit; leave the isolated schedule table in place. V4.6.11 ignores that table and continues using its settings. Before activation, settings were enabled=true, automatic=false, effect=snow, duration=15, revision=8. Deployment enables scheduled mode; restore automatic=false if rolling back to those manual settings.

## V4.6.13 loading correction

V4.6.12 called .catch() directly on the Supabase RPC query builder. The pinned supabase-js 2.116.0 builder is thenable but has no .catch method. This caused schedule loading to fail, disabled the schedule editor and suppressed scheduled animation. The original async test double concealed the mismatch. V4.6.13 normalizes the builder with Promise.resolve before catching failures, and the test double now mirrors the actual thenable contract. Before the fix, two regression tests failed; after it, the focused suite passes. A read-only smoke test using the exact live SDK against production data loaded the 8-second snow schedule and enabled the editor. No schedule, permissions or database data changed in this correction.
