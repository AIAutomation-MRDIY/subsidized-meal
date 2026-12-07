# Subsidized Meal Ordering — Changelog

## Baseline — existing features
The uploaded project already included:
- Weekly menu cycles with a Draft → Publish → Order → Cutoff → Closed lifecycle
- One-meal-per-day ordering, checkout, and payment via HitPay
- A subsidy rule engine (percentage / fixed-per-item / fixed-per-day-cap, scoped to all staff or one department, with priority)
- Role-based access: Admin, Finance, Analytics, Employee
- Restaurant and dish catalogue management
- LDAP and OIDC (SSO) login, alongside local email/password
- Finance and Analytics dashboards, CSV exports
- Kitchen production-count sheet
- An audit log

---

## 1 — Core bug fixes and small features 6 Aug 2026
1. **Fixed: paying for part of the week locked the whole week.**
   Removed the one-order-per-person-per-cycle database constraint; a person can now have multiple orders (and multiple deliveries) for the same week, so paying for some days no longer blocks ordering the rest.
   *Files: `schema.prisma`, `orders.ts`, `menu/actions.ts`, `menu/page.tsx`, `menu-ordering.tsx`*

2. **Feature: dishes grouped by restaurant.**
   Both the employee ordering screen and the admin planner's dish list/dropdown now group dishes under a restaurant heading instead of one flat list.
   *Files: `menu-ordering.tsx`, `admin/cycles/[id]/planner.tsx`*

3. **Fixed: a cancelled week could never be re-planned.**
   Removed the unique constraint that let a cancelled `MenuCycle` permanently occupy its calendar week; only a still-live cycle blocks re-creating that week now.
   *Files: `schema.prisma`, `admin/cycles/actions.ts`, `admin/cycles/[id]/page.tsx`, `admin/cycles/page.tsx`, `prisma/seed.ts`*

---

## 2 — Delivery sites 7 Aug 2026
1. **New feature: delivery site selection, chosen per order at checkout.**
   New `DeliverySite` model; a required "Deliver to" dropdown in the checkout summary; `validateForCheckout` now rejects checkout without one.
   *Files: `schema.prisma`, `orders.ts`, `menu/actions.ts`, `menu/page.tsx`, `menu-ordering.tsx`*

2. **New: admin CRUD for delivery sites**, mirroring the existing Restaurants admin pattern.
   *New files: `admin/delivery-sites/{actions.ts, page.tsx, site-form.tsx}`; nav link added to `layout.tsx`*

3. **Kitchen counts and Finance/Analytics reporting** extended to break down by delivery site, not just dish.
   *Files: `kitchen/page.tsx`, `reporting.ts`, `api/exports/[type]/route.ts`*

4. **Seed data:** editable `DELIVERY_SITES` list added to `prisma/seed.ts`, with sample historical orders randomly assigned a site.

---

## 3 — User menu 10 Aug 2026
1. **New: dropdown user menu**, replacing the always-visible name/sign-out block in the header. Holds profile info, a "My orders" shortcut, a "Help & support" mailto link, and Sign out.
   *New file: `src/components/user-menu.tsx`; edited: `app/(app)/layout.tsx`*

---

## 4 — Full internationalisation (English / Bahasa Malaysia / 中文) 11 Aug 2026
1. **Infrastructure:** installed `next-intl`; cookie-based locale (no `/en/`, `/ms/` URL segments); language switcher added to the user-menu dropdown.
   *New: `src/i18n/{config.ts, request.ts, actions.ts}`, `messages/{en,ms,zh}.json`; edited: `next.config.mjs`, `src/app/layout.tsx`, `user-menu.tsx`*

2. **Translated, batch by batch, until the whole app was covered:**
   - Employee ordering flow: `/menu`, `/orders`, `/orders/[reference]`
   - App shell, login, forbidden/access-denied page
   - Admin catalogue: Restaurants, Dishes, Delivery Sites
   - Admin operations: Subsidies, Users
   - Admin: Weekly Menus (cycles list, detail, planner, schedule form) — the largest batch
   - Insights: Finance, Analytics (incl. chart legends), Kitchen
   - Shared components: `action-form.tsx`, `day-tabs.tsx`

   Final state: **464 translation keys**, verified identical across all three languages, with zero missing/extra keys in any locale file.

3. **Fixed: dates, weekdays, and week ranges weren't actually translating.**
   `formatDate`/`formatDateTime`/`formatWeekRange` in `cycle.ts` had `'en-GB'` hardcoded; ~40 call sites across ~10 files were updated to thread the current locale through.
   *Files: `cycle.ts`, `reporting.ts`, and 10 page files*

4. **Fixed: the cycle-phase badge (Draft/Published/Open/Closed/…) stayed in English.**
   Replaced the static `CYCLE_PHASE_LABEL` export with a per-file translated map.
   *Files: `admin/cycles/page.tsx`, `admin/cycles/[id]/page.tsx`, `kitchen/page.tsx`*

---

## 5 — HitPay payment gateway, production debugging 21 Aug 2026
1. **Fixed: `APP_URL` hardcoded to `localhost`**, which HitPay's sandbox rejected (`"localhost not work for this field"`). Changed to prefer an explicit `APP_URL` override, then fall back to Vercel's auto-injected `VERCEL_URL` (updates itself every deploy, no manual env-var edits needed), then `localhost` for local dev.

2. **Fixed: Vercel Deployment Protection silently blocking HitPay's webhook.** Added Vercel's official "Protection Bypass for Automation" secret to the webhook URL, so the webhook passes through even with Deployment Protection re-enabled — no need to leave the whole app unprotected.

3. **Improved diagnostics for a 2xx-with-HTML response** (`SyntaxError: Unexpected token '<'`): added an `Accept: application/json` header, and a content-type check that logs the real response body server-side instead of crashing straight into an unreadable `JSON.parse` error.
   *All 3 changes: `src/lib/hitpay.ts`*

---

## 6 — Pagination 24 Aug 2026
1. **New reusable pagination component** — Previous/Next, "Showing X–Y of Z", preserves other filters in the URL.
   *New files: `src/components/pagination.tsx`*
2. **Applied to `/admin/users`**: replaced the flat `take: 300` cap with real `count` + `skip`/`take` pagination, 25 rows per page.
   *Files: `admin/users/page.tsx`*
3. **Added a shared `<Pagination>`** - component (`src/components/pagination.tsx`) and applied it to every admin table that could grow without bound, replacing flat row caps with real `skip`/`take` paging:
   *Users, Restaurants, Dishes, Subsidy rules, Delivery sites, Cycles*

---

## 7 - Export Order History, payment method not stored in db 24 Aug 2026
1. **Added a month picker + "Download CSV"**
   *Files: `src/app/api/exports/[type]/route.ts`*
2. **added `fetchPaymentType()`, which calls HitPay's `GET /v1/payment-requests/{id}`**
   *Files: ` src/lib/hitpay.ts`*

---

## 8 - Settings page for admin 25 Aug 2026
1. **Added pages for admin to edit site name, logo, favicon, support email and maintenance banner with the default logo of Mr DIY logo**
   *Files: `prisma/schema.prisma`, `public/uploads/branding/`(for image upload), `src/app/layout.tsx`, `src/app/login/page.tsx`, `src/app/(app)/admin/settings`,`src/app/(app)/layout.tsx`, `src/lib/settings.ts`*

---

## 9 - Mobile Sliding UI 27 Aug 2026
1. **Updated chevron and scrollbar in mobile ui to notify user it is scrollable**
   *Files: `src/components/scroll-fade-row.tsx`*

---

## 10 - Integration with Joget 9 Sept 2026
1. **Updated Integration with Joget throught IFrame**
2. **Intergrated login function with Joget Sign In**
   *Files: `src/lib/session.ts` — createSession() now accepts a crossSiteEmbed option controlling the cookie's SameSite/Secure attributes, needed specifically for the iframe case.*

---

## 11 - Reduce Latency during usage of the system 10 - 11 Sept 2026
1. **Added Read Caching Layer to reduce the latency of waiting the query from database**
   *Files: `src/lib/cache.ts`, `lib/settings.ts` - cached read: getActiveDeliverySites, getActiveSubsidyRules, getRestaurantsForDropdown, getSiteSettingsCached, getDeliverySitesPage, getRestaurantsPage, getSubsidyRulesPage, getDepartments, getAnalyticsDashboard*
2. **repriceOrder reads subsidy rules from cache**
   *Files: `src/lib/orders.ts` - Reads from getActiveSubsidyRules instead from repriceOrder*
3. **Menu page reads run in parallel instead of sequentially**
   *Files: `src/app/(app)/menu/page.tsx` - Same queries, same data is restructured into 3 different batch using Promise all where each of them runs independently*
   1. Batch 1 (nothing here depends on anything else): auth check, the open-cycle lookup, cached delivery sites, cached subsidy rules, translations, locale, and the ?day= query param.
   2. Batch 2 (both only need cycle.id): the user's orders for this cycle, and the day-tabs list.
   3. Batch 3: the active day's dishes, then capacity-remaining (this one genuinely has to wait on Batch 3's own result).

---

## 12 - Fix Embed hide both top bar in website views and embedded view - 14 Sept 2026
1. **Uncomment condition checking for embedded view and website view**
   *Files: `src\app\(app)\layout.tsx`, `src\app\login\actions.ts` - uncomment condition checking & reads value to determine whether it is embedded*
2. **Fix website view and embedded view will force logged in into the same account in same browser and add new error page for account deactivated and joget user do not have email**
   *Files: `src\app\login\actions.ts`, `src\app\api\auth\joget-identify\route.ts`, `src\lib\session.ts` - added params, page and redirect page for new error page and checking embedding*

---

## 13 - Fix embedded view cannot proceed with payment in payment gatewat - 14 Sept 2026
1. **Added Popup page for user to proceed payment in embedded view**
   *Files: `src\app\(app)\orders\[reference]\payment-status.tsx`, `src\app\api\orders\[reference]\status\route.ts`, `src\app\(app)\menu\actions.ts`, `src\app\(app)\menu\menu-ordering.tsx`, `src\app\(app)\orders\[reference]\page.tsx` - Popup window with new added page and redirect url to proceed payment and checking once payment done*

---

## 14 - UI update to differentiate pending payment and paid with update tags for meals in cart - 14 Sept 2026
1. **Added pending, in cart, cancelled, refunded tags in cart and differentiate pending payment and paid**
   *Files: `src\app\(app)\menu\page.tsx`, `src\app\(app)\menu\menu-ordering.tsx`*

---

## 15 - Fix: language switcher not showing in embedded view 14 Sept 2026
1. **Add language switcher on top of the side bar as top menu is hidden**
   *Files: `src\app\(app)\layout.tsx`, `src\components\language-switcher.tsx`, `src\i18n\actions.ts` - determine the cookie whether it is embedded or web view and display it based on the session*

---

## 16 - Fix: Last Sign In from did not record and display in admin's user & roles tab - 15 Sept 2026
1. **Add checking and write to database from whether the logged in user is embedded or from webview**
   *Files: `src\lib\auth.ts`*

---

## 17 - added code id and export function for Admin's restaurant and dishes tab - 15 Sept 2026
1. **Added Code and export function for Restaurant tab**
   *Files: `prisma\schema.prisma`, `src\app\(app)\admin\restaurants\actions.ts`, `src\app\(app)\admin\restaurants\forms.tsx`, `src\app\(app)\admin\restaurants\page.tsx`, `src\app\api\exports\[type]\route.ts`, `src\lib\codes.ts`*
2. **Added Code and export function for Restaurant tab**
   *Files: `prisma\schema.prisma`, `src\app\(app)\admin\dishes\dish-form.tsx`, `src\app\(app)\admin\dishes\page.tsx`*

---

## 18 - Fix: role did not update from joget role - 16 Sept 2026
1. **Checked and added write to database based on the roles given from joget(embedded)**
   *Files: `src\lib\auth.ts`*

---

## 19 - Add: CSV upload for menu adding - 18 Sept 2026
1. **Added upload csv function in Weekly Menus**
   *Files: `src\app\(app)\admin\cycles\[id]\import-dialog.tsx`, `src\app\(app)\admin\cycles\[id]\page.tsx`, `src\app\(app)\admin\cycles\actions.ts`, `src\app\(app)\admin\cycles\actions.ts`, `src\lib\menu-import.ts`*

---

## 20 - Set Deadlock on Subsidy and Enable login using email and staff id - 21 Sept 2026
1. **Set Deadlock on Subsidy for current serving cycle**
   *Files: `src\app\(app)\admin\cycles\actions.ts`, `src\app\(app)\menu\page.tsx`, `src\lib\orders.ts`, `src\lib\subsidy.ts`, `tests\logic.ts`*
2. **Enabled login using email and staff id**
   *Files: `src\app\(app)\admin\users\actions.ts`, `src\app\(app)\admin\users\user-forms.tsx`, `src\app\(app)\menu\actions.ts`, `src\app\(app)\menu\menu-ordering.tsx`, `src\app\(app)\menu\page.tsx`, `src\app\api\auth\joget-identify\route.ts`, `src\app\login\actions.ts`, `src\app\login\login-form.tsx`, `src\lib\auth.ts`, `src\lib\auth\providers.ts`, `src\lib\session.ts`*

---

## 21 - Added default delivery site - 22 Sept 2026
1. **Add default delivery site**
   *Files: `src\app\(app)\admin\delivery-sites\actions.ts`, `src\app\(app)\admin\users\actions.ts`, `src\app\(app)\admin\users\actions.ts`, `src\app\(app)\admin\users\user-forms.tsx`, `src\app\globals.css`, `src\lib\orders.ts`*

---

## 22 - Add new role and added user confirmation on receival of the meal -23 Sept 2026
1. **Add reception role for the deliver of meals to site**
   *Files: `src\app\(app)\admin\users\actions.ts`, `src\app\(app)\admin\users\page.tsx`, `src\app\(app)\admin\users\user-forms.tsx`, `src\app\(app)\layout.tsx`, `src\app\(app)\reception\actions.ts`, `src\app\(app)\reception\delivery-row.tsx`, `src\app\(app)\reception\page.tsx`, `src\components\action-form.tsx`, `src\components\action-form.tsx`, `src\lib\rbac.ts`*
2. **Added user receival confirmation of meals**
   *Files: `src\app\(app)\admin\settings\actions.ts`, `src\app\(app)\admin\settings\page.tsx`, `src\app\(app)\layout.tsx`, `src\app\(app)\menu\page.tsx`, `src\app\(app)\menu\today-receipt-panel.tsx`, `src\app\(app)\my-meals\page.tsx`, `src\lib\meal-receipt.ts`, `src\lib\settings.ts`*

---

## 23 - Add receive button for user, Finance Recon page and Kitchen shows order and the employee ordered - 24 Sept 2026
1. **Add receive button and cutoff time for receive confirmation**
   *Files: `src\app\(app)\admin\settings\actions.ts`, `src\app\(app)\admin\settings\page.tsx`, `src\app\(app)\layout.tsx`, `src\app\(app)\menu\page.tsx`, `src\app\(app)\menu\today-receipt-panel.tsx`, `src\app\(app)\my-meals\page.tsx`, `src\lib\meal-receipt.ts`, `src\lib\settings.ts`*
2. **Add finance reconciliation page and kitchen show order details with each employee info**
   *Files: `src\app\(app)\finance\page.tsx`, `src\app\(app)\kitchen\page.tsx`, `src\app\api\exports\[type]\route.ts`*

---

## 24 - Fix: Settings unable to change - 25 Sept 2026
1. **Fixed: Unable to save any changed settings**
   *Files: `src\app\(app)\admin\settings\page.tsx`*

---

## 25 - Add staff id in order history extraction, Add configurable meals limit per day, Finance reconciliation page shows table - 28 Sept 2026
1. **Add staff id in the extraction of order history**
   *Files: `src\app\api\exports\[type]\route.ts`*
2. **Add configurable meal limit per day**
   *Files: `src\app\(app)\admin\settings\actions.ts`, `src\app\(app)\admin\settings\page.tsx`, `src\app\(app)\menu\page.tsx`, `src\lib\orders.ts`, `src\lib\settings.ts`*
3. **Show reconciliation table instead of export function only**
   *Files: `src\app\(app)\finance\page.tsx`, `src\app\api\exports\[type]\route.ts`*

---

## 26 - Add Audit Log for finance and admin, Add admin upload vendor invoice, Modify finance view details, Add notification upon change of delivery site - 29 Sept 2026
1. **Add audit log for finance and admin to check the usage of the app**
   *Files: `src\app\(app)\admin\audit\page.tsx`, `src\app\api\exports\[type]\route.ts`, `src\app\(app)\layout.tsx`, `src\lib\rbac.ts`*
2. **Add admin upload invoice of vendor and needed finance to approve**
   *Files: `src\app\(app)\admin\invoices\actions.ts`, `src\app\(app)\admin\invoices\invoice-dialogs.tsx`, `src\app\(app)\admin\invoices\page.tsx`, `src\app\(app)\finance\page.tsx`, `src\app\(app)\layout.tsx`*
3. **Modify Finance Reconciliation Page to be able to view the table**
   *Files: `src\app\(app)\finance\order-detail-dialog.tsx`, `src\app\(app)\finance\order-detail-dialog.tsx`*
4. **Add Notification when changing delivery site during order**
   *Files: `src\app\(app)\menu\menu-ordering.tsx`, `src\app\(app)\menu\page.tsx`*

---

## 33 — Sortable tables, unified filters, dashboard cleanup — 7 Dec 2026

1. **Sortable column headers across all tables.**
   Every admin and user-facing table (My Orders, My Meals, Users, Restaurants, Dishes, Weekly Menus, Delivery Sites, Subsidies, Invoices, Audit Log, Companies) now has clickable ↑ ↓ ↕ sort headers. Clicking a header sorts ascending; clicking again sorts descending. Admin tables sort server-side via URL params; My Meals sorts client-side per section.
   *Files: `orders/page.tsx`, `my-meals/meals-table.tsx`, `admin/users/page.tsx`, `admin/restaurants/page.tsx`, `admin/dishes/page.tsx`, `admin/cycles/page.tsx`, `admin/delivery-sites/page.tsx`, `admin/subsidies/page.tsx`, `admin/invoices/page.tsx`, `admin/audit/page.tsx`, `admin/companies/companies-table.tsx`*

2. **My Meals: page-level filters (status + restaurant) beside service week.**
   Removed the per-week status badge filter from inside the table; replaced it with a page-level filter bar containing Service Week, Status, and (when the user has orders at multiple restaurants) Restaurant dropdowns. Filtering is server-side via URL params. Status values: Upcoming / Confirmed / Auto-confirmed / Pending / Not received. Labels appear above each dropdown for clarity.
   *Files: `my-meals/page.tsx`, `my-meals/meals-table.tsx`*

3. **My Orders: status filter + stat tile removal.**
   Added a status filter (Paid, Awaiting Payment, Pending, Cancelled, Refunded, Refund Pending, Refund Failed) to the order history filter bar beside the existing service week picker. Removed the "Orders Placed" and "You Have Paid" stat tiles from the page.
   *Files: `orders/page.tsx`*

4. **Admin → Restaurants: search + status filter.**
   Added a free-text search box (matches name, code, cuisine, contact name) and an Active / Inactive status filter to the Restaurants section header.
   *Files: `admin/restaurants/page.tsx`*

5. **Admin → Weekly Menus: status filter.**
   Added a Draft / Published / Closed / Fulfilled / Cancelled status filter to the Cycles section header.
   *Files: `admin/cycles/page.tsx`*

6. **Admin → Subsidies: status filter.**
   Added an Active / Inactive status filter to the Subsidy Rules section header.
   *Files: `admin/subsidies/page.tsx`*

7. **Admin → Audit Log: filter moved into section header; standardised style.**
   Moved the filter form from a standalone bar above the Section into the Section's `action` prop, matching every other admin table. Removed field labels; set explicit widths so all inputs fit in one row. Changed the submit button from `btn-primary` to `btn-secondary` to match other admin filters.
   *Files: `admin/audit/page.tsx`*

8. **Filter UI standardisation.**
   All admin table filters now use the same compact no-label style: `text-xs` inputs/selects with `!py-1`, `btn-secondary btn-sm` submit button, all inside the Section `action` prop. Previously the audit log filter used a different style and lived outside the section.

9. **My Overview dashboard: stat tile removal + dish image in Upcoming Meals.**
   Removed the Orders, Amount Paid, and Meals stat tiles from the overview page. Added a dish image thumbnail (or food icon fallback) to each row in the Upcoming Meals section.
   *Files: `dashboard/page.tsx`*

10. **Translation fixes.**
    Added 3 missing translation keys to `ms.json` and `zh.json` (orderDetail namespace). Fixed 2 untranslated placeholders in `zh.json` (receipt email notice, dish tags label).
    *Files: `messages/ms.json`, `messages/zh.json`*

---

## 32 — Vendor invoice workflow, notifications coverage, dish images, branding — 3 Dec 2026

1. **Refactored: vendor invoice workflow — Admin approves, Finance pays.**
   Replaced the single in-list review dialog with a dedicated detail page (`/admin/invoices/[id]`). Dispute action removed — workflow is now: Admin uploads → Admin approves (after offline HOD approval) → Finance marks as paid. Each role sees only the action relevant to them.
   *New files: `src/app/(app)/admin/invoices/[id]/page.tsx`, `src/app/(app)/admin/invoices/[id]/delete-button.tsx`*
   *Files: `src/app/(app)/admin/invoices/page.tsx`, `src/app/(app)/admin/invoices/actions.ts`, `src/app/(app)/admin/invoices/invoice-dialogs.tsx`*

2. **New: `invoice:pay` capability for Finance role.**
   Finance can view the invoice list and detail page, and mark approved invoices as paid. Admin retains `invoice:manage` (upload, approve, edit, delete). Both capabilities are checked on the list and detail pages.
   *Files: `src/lib/rbac.ts`, `src/app/(app)/layout.tsx`*

3. **New: entity field on vendor invoices.**
   Added `companyId` (FK → `CompanyInfo`) to `VendorInvoice`. Entity dropdown added to upload dialog and detail edit form (required). Entity column shown in the invoice list table.
   *Schema: `prisma/schema.prisma` — `companyId` on `VendorInvoice`*
   *Files: `src/app/(app)/admin/invoices/actions.ts`, `src/app/(app)/admin/invoices/invoice-dialogs.tsx`, `src/app/(app)/admin/invoices/page.tsx`, `src/app/(app)/admin/invoices/[id]/page.tsx`*

4. **Invoice fields now required: invoice number, invoice date, file.**
   Previously optional — all three are now required at upload and enforced server-side in `uploadSchema`. Invoice number and date are also required when editing.

5. **Upload dialog: service week shows full date range.**
   Cycle dropdown now shows "28 Dec - 1 Jan 2026" instead of just the start date, matching how weeks are displayed everywhere else in the app.
   *File: `src/app/(app)/admin/invoices/invoice-dialogs.tsx`*

6. **New: bell notifications for all email-triggered events.**
   Previously only order confirmation created a bell notification. Now all six events create one:
   - Employee: refund queued, refund succeeded, refund failed (max attempts)
   - Admins: refund failed (broadcast), meal not received (broadcast), invoice uploaded (broadcast)
   *Files: `src/lib/refund.ts`, `src/app/(app)/menu/actions.receipt.ts`, `src/app/(app)/admin/invoices/actions.ts`*

7. **Fixed: branding — all pages now use settings logo and site name.**
   Removed last hardcoded "MR DIY" string from `select-company/page.tsx` body text. Deleted `src/components/los-logo.tsx` (dead code — no longer imported anywhere). Every logo and site name in the UI now reads from `getSiteSettings()`.

8. **New: dish images shown in the ordering menu.**
   When a dish has an image uploaded (via the admin catalogue), it is displayed as a 56×56 rounded thumbnail in the ordering row. Dishes without an image show a consistent fork icon placeholder, keeping all rows the same height.
   *Files: `src/app/(app)/menu/menu-ordering.tsx`, `src/app/(app)/menu/page.tsx`*

9. **Fixed: React key warning in CompaniesTable.**
   Moved the `key` prop from the inner `<tr>` to the outer `<Fragment>` in the entity rows map.
   *File: `src/app/(app)/admin/companies/companies-table.tsx`*

---

## 31 — Profile page, notification bell, dashboard and menu UX cleanup — 30 Nov 2026

1. **New: user profile page (`/profile`).**
   Shows account details (name, email, staff ID, department, role, last login). LOCAL auth users can change their password from this page; SSO/LDAP/Joget users see a message directing them to their organisation's directory.
   *New files: `src/app/(app)/profile/page.tsx`, `src/app/(app)/profile/actions.ts`*

2. **Updated: user menu dropdown — removed department, added My Profile link.**
   The `department` field is no longer shown under the user's name in the dropdown header; role label is kept. A "My Profile" link has been added to the top of the menu items. "My Profile" also appears in the sidebar nav under an **Account** group for all logged-in users.
   *Files: `src/components/user-menu.tsx`, `src/app/(app)/layout.tsx`*

3. **New: in-app notification bell.**
   A bell icon in the header shows unread notification count. Clicking it opens a dropdown of the last 15 notifications with mark-as-read and mark-all-as-read. Notifications are polled every 10 seconds (3 seconds on the order confirmation page to catch the payment webhook promptly).
   *New files: `src/components/notification-bell.tsx`, `src/app/api/notifications/route.ts`, `src/app/notifications/actions.ts`, `src/lib/notifications.ts`*
   *Schema: added `Notification` model to `prisma/schema.prisma`*

4. **Notifications fire on order paid and cycle published.**
   - Order paid: triggered from every payment path — HitPay webhook, Betterpay webhook, Adaptis webhook, and fully-subsidised checkout (which bypasses the gateway).
   - Cycle published: fires only when ordering opens immediately (`orderOpenAt ≤ now`); future-dated cycles do not fire a notification at publish time.
   *Files: `src/app/api/webhooks/hitpay/route.ts`, `src/app/api/webhooks/betterpay/route.ts`, `src/app/api/webhooks/adaptis/route.ts`, `src/app/(app)/menu/actions.ts`, `src/app/(app)/admin/cycles/actions.ts`*

5. **Removed: "Order placed" badge from the menu page header.**
   The badge that showed when all orderable days were locked has been removed. The header now always shows the ordering-open status and cutoff time while ordering is active, regardless of how many days have already been ordered. "Awaiting payment" badge is kept.
   *Files: `src/app/(app)/menu/page.tsx`*

6. **Simplified: dashboard order status banner.**
   The "Order placed — RM X" banner on the dashboard has been replaced with a simple "Ordering is open" notice that only appears when the current cycle's ordering window is open. It shows the week range and closing time with an "Order Now" link. No order status or amount is displayed.
   *Files: `src/app/(app)/dashboard/page.tsx`*

---

## 30 — RBAC: invoice:manage capability, Finance gets kitchen + audit, Analytics gets audit — 27 Nov 2026

1. **New capability: `invoice:manage`.**
   Split vendor invoice access out of `catalogue:manage` into a dedicated `invoice:manage` capability. Upload, review, approve, dispute, delete, and file download are now gated on `invoice:manage` instead of `catalogue:manage`.
   *Files: `src/lib/rbac.ts`, `src/app/(app)/admin/invoices/actions.ts`, `src/app/(app)/admin/invoices/page.tsx`, `src/app/api/invoices/[id]/file/route.ts`, `src/app/(app)/layout.tsx`*

2. **Finance role: added `invoice:manage` and `kitchen:view`.**
   Finance can now review and approve vendor invoices (separating the upload step from approval) and view kitchen production counts (useful for reconciling invoices against meals served).

3. **Analytics role: added `audit:view`.**
   Analytics users can now view the audit log alongside Admin and Finance. Reception and Employee roles remain excluded.

---

## 29 — Await all transactional email sends, dev blob skip, copy-last-week skips cancelled — 27 Nov 2026

1. **Fixed: transactional emails silently dropped on Vercel.**
   Vercel serverless functions terminate immediately after the response is returned. Fire-and-forget `.then().catch()` email chains were killed before they completed, so order confirmed, refund, meal-not-received, and invoice-upload emails were never delivered in production. Converted every send to an `await`ed call; errors are still caught locally so an SMTP failure cannot break the main request flow.
   *Files: `src/lib/refund.ts` (refund queued, refund success, refund failed employee + admin broadcast), `src/app/api/webhooks/hitpay/route.ts` (order confirmed), `src/app/(app)/menu/actions.receipt.ts` (meal not received admin alert), `src/app/(app)/admin/invoices/actions.ts` (invoice uploaded admin alert)*

2. **Fixed: Vercel Blob upload timeout in local development.**
   When `BLOB_READ_WRITE_TOKEN` is present locally (e.g. pulled via `vercel env pull`), the upload timed out after 10 s because the Blob service is unreachable from local networks. Blob upload is now skipped entirely when `NODE_ENV=development`, falling back immediately to base64 inline storage.
   *Files: `src/app/(app)/admin/invoices/actions.ts`*

3. **Fixed: "Copy Last Week" did nothing when the previous week was cancelled.**
   The action looked up exactly the calendar week before the current one. If that week was cancelled, no source was found and nothing was copied, with no feedback. Now both the button visibility check and the copy action find the most recent non-cancelled week before the current one, transparently skipping any cancelled weeks in between.
   *Files: `src/app/(app)/admin/cycles/actions.ts`, `src/app/(app)/admin/cycles/[id]/page.tsx`*

---

## 28 — Remove legacy kitchen exports, fix SMTP connection leak, event-driven test email — 25 Nov 2026

1. **Removed: old kitchen CSV export buttons (Export CSV, Per-employee CSV).**
   The two export buttons on the Kitchen page have been replaced by the Admin Weekly Excel and Vendor Excel templates added in an earlier release. The old buttons and their backend handlers (`/api/exports/kitchen` and `/api/exports/kitchen-employees`) have been removed.
   *Files: `src/app/(app)/kitchen/page.tsx`, `src/app/api/exports/[type]/route.ts`*

2. **Fixed: SMTP connection leak in `sendEmail()`.**
   `nodemailer.createTransport()` was creating a new connection per call but never closing it. Added `transporter.close()` in a `finally` block so the SMTP connection is always released after each send, preventing connection exhaustion on Mailtrap's free tier.
   *Files: `src/lib/email.ts`*

3. **Reworked: `GET /api/test-email` now simulates real system events.**
   The test endpoint previously sent templates to an arbitrary `?to=` address with placeholder data. It now accepts `?event=<name>`, looks up a real record from the database (most recent relevant record by default, or a specific ID via `&order=`, `&item=`, or `&invoice=`), and sends to the actual recipient the production system would use — the employee on a specific order, or the first admin for admin-broadcast events. Responds immediately (fire-and-forget); result visible in SMTP inbox seconds later.
   *Files: `src/app/api/test-email/route.ts`*

---

## 27 — LOS branding, reconciliation fixes, RBAC separation, superAdmin bypass — 12 Nov 2026

1. **New: LOS brand identity applied across the entire UI.**
   Created `src/components/los-logo.tsx` — a reusable `<LOSLogo>` component (three sizes: `sm` for the header, `md` for select-company, `lg` for login/complete-profile) with a red-gradient fork+knife icon and bold "LOS" wordmark. Applied to login page, app-shell header, select-company, and complete-profile pages, replacing the old logo image + site-name text.
   *Files: `src/components/los-logo.tsx` (new), `src/app/login/page.tsx`, `src/app/(app)/layout.tsx`, `src/app/select-company/page.tsx`, `src/app/complete-profile/page.tsx`*

2. **Browser tab title changed to "LOS".**
   Updated `DEFAULT_SETTINGS.siteName` and the Prisma schema default from `"MR DIY Food Ordering"` to `"LOS"`. (Existing DB rows must be updated via Admin → Settings or Prisma Studio.)
   *Files: `src/lib/settings.ts`, `prisma/schema.prisma`*

3. **Fixed: order-status badge wrapping and alignment.**
   Added `whitespace-nowrap` to prevent multi-line badge text (e.g. "Refund Failed") and `justify-center` to horizontally center text inside every badge. `REFUND_FAILED` badge colour changed to rose to distinguish it from plain CANCELLED.
   *Files: `src/app/globals.css`, `src/components/ui.tsx`*

4. **Fixed: finance reconciliation — stale alert and inaccurate status filters.**
   Removed the stale global `hitpayConfigured` alert (it only checked a deprecated env var, not entity-based credentials). Fixed the order aggregate to include `PAID`, `REFUND_PENDING`, `REFUND_FAILED` and `REFUNDED` (was only `PAID`), and the payment aggregate to include `SUCCEEDED` and `REFUNDED`, so both sides of the reconciliation cover the same universe and no false discrepancies appear for in-flight refunds. Added `REFUND_PENDING` and `REFUND_FAILED` to the reconciliation table row filter.
   *Files: `src/app/(app)/finance/page.tsx`*

5. **New: per-entity HitPay reconciliation breakdown in Finance.**
   The Finance reconciliation page now shows a breakdown table per entity — PAID orders total vs HitPay collected vs difference vs status — so finance staff can pinpoint which entity has a gap.
   *Files: `src/app/(app)/finance/page.tsx`*

6. **New: REFUND_FAILED admin notification on Bulk Refund page.**
   The Bulk Refund page now fetches all `REFUND_FAILED` orders (no limit) and displays an amber warning banner listing each failed order with its reference (linked to the order detail), employee name, staff ID, food items, amount, and service week — so an admin can immediately identify and retry the correct order.
   *Files: `src/app/(app)/admin/bulk-refund/page.tsx`*

7. **RBAC: Finance access separated from Admin role.**
   Removed `finance:view` and `finance:export` from the ADMIN capability set. Finance is a different department and now has exclusive access to revenue, reconciliation, and CSV exports. Admin retains all other capabilities unchanged.
   *Files: `src/lib/rbac.ts`*

8. **Fixed: superAdmin could not access Finance after RBAC separation.**
   `requireCapability` and `assertCapability` in `session.ts` now short-circuit the capability check for `superAdmin` users, so a superAdmin retains full access regardless of role. The app-shell nav was also updated to show all navigation items for superAdmin.
   *Files: `src/lib/session.ts`, `src/app/(app)/layout.tsx`*

---
