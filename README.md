# SUVARI — Classic Egyptian Men's Fashion & Accessories

Production-oriented bilingual (Arabic RTL / English LTR) luxury e-commerce platform and independent admin dashboard for **SUVARI**.

## Architecture
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, GSAP + ScrollTrigger, Three.js PBR studio showcases, Recharts.
- **Database & Auth**: Firebase Firestore (Enterprise Edition with `firebase-applet-config.json`), Firebase Storage (for uploaded product/banner media URLs), and Google Authentication with role-based access control (`/admins/{uid}`).
- **Security**: Hardened `firestore.rules` implementing strict schema validation, PII isolation (`orders` vs non-PII `orderTracking`), atomic `orders`/`orderTracking` batch creation, verified admin RBAC, and append-only `auditLogs`.

## Key Storefront Features
- GSAP cinematic logo reveal (skippable, honors `prefers-reduced-motion`).
- Chiaroscuro luxury editorial hero & ScrollTrigger craftsmanship chapters.
- Interactive Three.js **3D Studio Atelier** with procedural multi-part PBR models (Leather Belt, Onyx Cufflinks, Faceted Lapel Pin), finish swatches, exploded view slider, collapsible control dock, software-WebGL detection, and photography fallback. Honestly labeled as procedural previews replaceable with official SUVARI GLB assets.
- Live catalog filtering by category, color variant, search query, and price sort.
- Product Detail Pages with multi-image galleries, variant selectors, stock checks, and optional 3D preview toggle.
- Cash on Delivery (COD) checkout supporting all **27 Egyptian governorates**, free shipping threshold, coupon code validation, and real order confirmation receipts.
- Public non-PII Order Tracking verified by order number + last 4 phone digits.
- About, Contact (persisted inquiries), Terms, Privacy, and Return & Exchange Policy pages.

## Independent Admin Dashboard (`/#/admin`)
- Protected by Google Sign-In and verified admin email / `/admins/{uid}` role records.
- **Overview**: KPIs, order status chart, recent orders, and explicit one-click **"Initialize SUVARI Starter Catalog"** button.
- **Products & Categories**: Full CRUD, SKU generator, cost & selling prices, stock quantities, status, image ordering, color/size variants, 3D model assignment.
- **Media Library**: Multi-file upload + mobile camera capture to Firebase Storage, hero banner / logo assignment, URL registration.
- **Promotions**: Percentage and fixed-amount coupon codes with dates and activation toggle.
- **Orders**: Search, filter, status workflow (`pending` → `confirmed` → `shipped` → `delivered` / `cancelled`) with atomic sync to public tracking and status history log.
- **Customers & Inquiries**: Customer directory derived from live orders plus inquiry management.
- **Shipping**: Editable delivery fees, ETAs, and active toggle for all 27 Egyptian governorates.
- **Reports**: Revenue, gross profit, sales count, inventory valuation, best-sellers, date filter, and CSV export.
- **Settings & Audit Log**: Brand info, logo, hero headlines, free shipping threshold, admin RBAC roster, and append-only audit trail.

## Development & Build
```bash
npm install
npm run dev      # Starts Vite dev server on port 3000
npm run lint     # TypeScript strict type-check (tsc --noEmit)
npm run build    # Production bundle in dist/
```

## First-Time Setup
1. Sign in to `/#/admin` with the authorized Google account (`medomazika388@gmail.com`).
2. On the Overview tab, click **Initialize Catalog** once to populate the 6 categories, 6 studio-photographed products, 27 Egyptian governorates, default settings, and 2 coupon codes (`SUVARI10`, `ATELIER200`).
3. Review and harden `firestore.rules` before broad public launch.
