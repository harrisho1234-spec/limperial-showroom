# Seasonal Effects Manager — V4.6.11

Management Mode → Seasonal Effects is visible to signed-in Management Admin and Super Admin accounts. Changes are persisted in the existing Sales Tracking Supabase project, in the singleton `showroom_effect_settings` table. Existing products, prices, campaigns, quotations and orders are not modified.

Default: enabled, automatic, snow, eight seconds. The automatic schedule uses Cambodia time: December 1–31 snow, January 1–3 golden particles, April 13–16 flower petals, otherwise none. Turn off automatic scheduling to select a manual effect (including none). Duration choices are 5, 8, 15 seconds or continuous.

Opening effects wait for staff authorization and verified shared settings. Timed effects play once per browser tab session, including reloads; continuous effects pause when hidden. Reduced-motion users never animate. The decorative layer has 24 CSS particles, is hidden from assistive technology and printing, and never receives pointer input. Shared settings refresh on reconnect, returning to the tab and every minute while visible. A failed initial read produces no animation. A failed later read retains the last verified configuration. Save failures and conflicting edits are shown explicitly.

## Deployment and verification

Apply `database/seasonal-effects.sql` once to project `msxvnaintafqdgheutfu` before publishing the static frontend through the repository's existing GitHub Pages deployment. No new hosting service or build is required. The database script creates only the dedicated settings table, its policies, and revision trigger; table permissions allow public reads of decorative configuration and only Admin/Super Admin updates. No client may insert or delete rows or write revision metadata.

Six new test groups cover calendar boundaries, timings/session behavior, reduced motion, authorization, shared saves/conflicts, and database policies/constraints. Release tests pass after updating V4.6.11 expectations. The untouched V4.6.10 baseline has six existing failures in the full suite: campaign database expectations, missing Deluxe Arte data, three stale campaign integration fixtures and an obsolete PWA cache-name assertion. These are outside this change. Live transactional permission checks passed and were rolled back, preserving default settings. No security-advisor findings reference the new table or trigger.

The local preview browser could not reach the local server; browser visual and real administrator form-save verification were not completed. Automated DOM tests cover the new form behavior; they are not a substitute for signed-in browser verification.

Rollback: revert the frontend release commit. The dedicated database table can remain without affecting earlier app versions. Administrators can disable effects globally in the new settings without a deployment.
