# Android update 1.0.3

## Scope

This update changes the native Android client and adds `/api/mobile/*` services.
No files in `client/`, web pages, or existing browser API contracts were changed.
The existing order creator is reused; the new shared-delivery calculation is
enabled only by the dedicated Android order route, never by client request data.

## Requirements covered

| Area | Implementation |
| --- | --- |
| Home banners | Automatic rotation, previous/next controls, selectable indicators and destination links |
| Catalog | Two square-image product cards per row, manufacturer marker/name, price/currency and quantity |
| Companies | Horizontally scrolling logo strip and server-side company filtering |
| Search and header | Explicit search button and keyboard search action; notification/account shortcuts |
| Product details | Primary-first swipeable image gallery, Arabic/English names, province, manufacturer, origin, public listing company, code, description and specifications |
| Seller privacy | Allowlisted Android API projections exclude contact metadata, personal seller identity and delivery-provider internals from products, cart and favorites |
| Reporting | Small flag icon opens a problem-report dialog, rather than a permanent section |
| Delivery | Mandatory TopDent-managed delivery; seller availability remains in the private listing form |
| Cart | Destination and speed selection; server-calculated groups share a fee by equal tariff/speed |
| Accounting | Merchant sub-orders stay separate; shared fees are allocated in integer cents and reconcile with the parent invoice |
| Registration/profile | Governorate selection from the server's province catalog, not free text |
| Customer dashboard | Own listings with edit/resubmission; awaiting approval, delivery, completed and closed order sections, with pagination |
| Listing form | New/used condition, both names, description, quantity, price, SYP/USD, manufacturer, origin, defects, optional university, editable autofilled contact/province, seller delivery availability and images |
| Listing errors | Strict-schema-compatible payload, private contacts nested in metadata, Arabic/Persian number normalization, field-level server errors, retained upload results on retry and duplicate-submit protection |
| Listing edits | Owner/company-scope checks and transactional save/images, stale-write conflict detection, mandatory resubmission for approval |
| Roles | Fresh server-verified access at startup; customer navigation excludes operations/admin routes; driver dashboard contains assigned deliveries only; company managers are not platform admins |
| Android reliability | Safe-area handling, back navigation, session-expiry handling, keyboard resize mode, app error boundary and stable root entry point |

## Server rollout required

Deploy the backend changes and apply migration
`012_mobile_listing_review.sql` **before distributing the new Android client**.
Run the repository's migration command using the backend's existing secrets:

```sh
npm --prefix server run migrate
```

Do not put database, signing or authentication secrets in the Android app.
No production database migrations or deployment are performed merely by editing
the repository. The migration adds one service-only transactional function; it
does not rewrite catalog data or change the existing website's order calculation.

The existing **Build TopDent Android APK** workflow runs on a push/merge to
`main` that changes `mobile/**`. Application id remains `com.topdent.app`;
Android version is `1.0.3`, version code `4`.

## Verification

- Mobile ESLint.
- Backend JavaScript syntax checks.
- Existing backend tests plus Android contract, privacy, role, currency,
  image ordering, API authorization, web-quote regression and shared-fee tests.
- Transactional listing edit tested against a disposable PostgreSQL 16 database
  with the repository's migrations applied, including stale writes and rejected
  image ownership. Set `MOBILE_TEST_DATABASE_URL` to a **test-only** database to
  run this optional integration test; it never reads `DATABASE_URL`.
- Android Metro export, including an optimized Hermes bundle.

Commands:

```sh
npm --prefix mobile run lint
npm --prefix server run check
npm --prefix server test
# Against an initialized disposable database only:
MOBILE_TEST_DATABASE_URL=postgresql://localhost/topdent_test npm --prefix server test
```

Local dependency installation encountered a blocked `cross-spawn@7.0.6`;
the npm lock now uses the permitted compatible `7.1.2`. The sandbox's memory
limit also required serial, low-memory tooling. Production bundle verification
does not replace a native APK build or testing on a physical Android device.

## Physical-device acceptance still needed

Use test accounts for customer, company manager, platform admin and driver.
Check registration, keyboard behavior, gallery/camera permissions, new and used
listing submission/edit/review, product photos, role-specific navigation, and
checkout/delivery grouping against a deployed test backend. No physical-device
session, live purchase, production database change or Play Store submission is
claimed by this update.
