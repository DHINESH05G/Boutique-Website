# LAURAA — Boutique Store (Women & Kids)

A complete, locally hosted boutique e-commerce site: a minimal/modern customer storefront for Women's and Kids' collections, plus a role-based admin panel for the owner and category-scoped staff.

- **Brand:** LAURAA — _A modern boutique for women & kids_
- **Stack:** React 19 + Vite + Tailwind CSS v4 · Three.js + React Three Fiber · Node.js + Express 5 · MySQL 8.4 · JWT · bcrypt · REST API
- **Status:** Fully working locally, and deployable to Render with the included `Dockerfile` + `render.yaml` (see [Deploying on Render](#deploying-on-render-free-demo)). Cloudinary uploads and a real payment gateway are deferred (see [Deferred](#deferred)).

---

## Quick start (Windows / PowerShell)

Prerequisites: **Node.js 20+**, **MySQL 8.4** running locally, and PowerShell 5+.

```powershell
# 1. Start MySQL (helper scripts use C:\Users\dhine\mysql by default;
#    see the script header for MYSQL_HOME / MYSQL_INI / MYSQLD_EXE overrides)
.\scripts\db-start.ps1
#    If PowerShell blocks scripts:  powershell -ExecutionPolicy Bypass -File .\scripts\db-start.ps1

# 2. Create the database + app user once (run as MySQL root):
#    mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS boutique_db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci; CREATE USER IF NOT EXISTS 'boutique'@'127.0.0.1' IDENTIFIED BY 'your_db_password'; GRANT ALL PRIVILEGES ON boutique_db.* TO 'boutique'@'127.0.0.1'; FLUSH PRIVILEGES;"
#    mysql -u root -p < database\schema.sql

# 3. Backend
cd backend
Copy-Item .env.example .env    # then fill DB_PASSWORD, JWT_SECRET, etc.
npm install
npm run db:seed                # demo categories, products, users, orders, coupons, reviews + placeholder SVGs
npm run dev                    # API on http://localhost:5000

# 4. Frontend (in a second terminal)
cd frontend
npm install
npm run dev                    # store on http://localhost:5173
```

- API health check: `http://localhost:5000/api/health`
- Vite proxies `/api` and `/uploads` to the backend in development.
- Production build: `cd frontend && npm run build` (output in `frontend/dist/`).

> **Stop MySQL:** `.\scripts\db-stop.ps1`
> **Reset demo data:** `cd backend && npm run db:seed` (wipes all business tables; uploaded files in `backend/uploads` are kept)

---

## Deploying on Render (free demo)

The repo ships a single-service Render Blueprint ([`render.yaml`](render.yaml)) and [`Dockerfile`](Dockerfile):

- One free Render **Docker web service** runs the Express API, the built React storefront (served by Express from the same origin with SPA fallback) and an embedded **MySQL 8** instance.
- On every fresh container start, `docker/entrypoint.sh` starts MySQL, creates the database/user, imports `database/schema.sql`, runs the demo seed (categories, 12 products, the 12 test logins above, orders, coupons, reviews) and starts the API on `$PORT` (`10000`).
- `SMS_PROVIDER=console` and `OTP_DEV_MODE=true` are set in the blueprint, so the login screen displays the OTP (and an Autofill button) — no real SMS is sent.
- Health check path: `/api/health`.

**Important — free plan is ephemeral:** Render's free web services have no persistent disk and spin down after 15 minutes of inactivity. The embedded database is rebuilt from the demo seed on every restart, redeploy or wake-up, so orders, newly registered accounts, admin edits and uploaded images are **not** kept between restarts. It is meant for demos/showcases. For persistent data, use a managed MySQL (e.g. a paid Render private MySQL service with a disk) and set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` to it instead of the embedded database.

To deploy from the dashboard: **New → Blueprint** → select this repository → apply `render.yaml`.

---

## Demo logins (mobile + OTP)

In development `SMS_PROVIDER=console` and `OTP_DEV_MODE=true`, so the OTP is printed in the backend terminal **and** returned as `devCode` by `POST /api/auth/request-otp`. On the login screen the code can be typed in manually (or use the dev autofill helper when present). OTPs expire in 5 minutes and have a resend cooldown; to clear cooldowns during testing run `DELETE FROM otp_codes;`.

Three test logins per role (all use mobile + OTP):

| Role | Mobile | Name | Access |
| --- | --- | --- | --- |
| **Owner** | `9876543210` | Aarohi Sharma | Everything, including Customers, Coupons, Staff, Categories and Discounts in reports |
| **Owner** | `9876543211` | Naina Kapoor | Same full owner access |
| **Owner** | `9876543212` | Vikram Sethi | Same full owner access |
| **Staff — Women's** | `9876500001` | Meera Nair | Women's category only: Orders, Products, Inventory, Categories (read-only), Sales reports |
| **Staff — Women's** | `9876500003` | Priya Deshmukh | Same Women's-category access |
| **Staff — Women's** | `9876500004` | Sana Khan | Same Women's-category access |
| **Staff — Kids'** | `9876500002` | Kavya Reddy | Kids' category only: Orders, Products, Inventory, Categories (read-only), Sales reports |
| **Staff — Kids'** | `9876500005` | Neha Joshi | Same Kids'-category access |
| **Staff — Kids'** | `9876500006` | Arjun Menon | Same Kids'-category access |
| **Customer** | `9812345678` | Ananya Iyer | Storefront, orders, wishlist, reviews (has delivered orders) |
| **Customer** | `9812345679` | Riya Verma | Storefront, orders, wishlist, reviews (has delivered orders) |
| **Customer** | `9812345680` | Diya Patel | Storefront, orders, wishlist, reviews (new account, no order history) |

New mobile numbers register automatically after OTP verification by entering a full name.

---

## Features

### Customer storefront
- **Home** — hero, Shop by world (Women / Kids), browse chips, featured edit, values, Kids banner, new arrivals.
- **Collections & search** — `/collections/:slug` (Women: Ethnic, Western, Dresses · Kids: Boys, Girls, Baby) and `/search`; search, category, size, colour and price filters, sort, pagination — all mirrored in URL query params so views are shareable.
- **Product details** — image gallery, colour/size variants with live stock, quantity picker, wishlist, accordions (description, fabric & care, shipping & returns), reviews with verified-buyer submission, related products.
- **Wishlist** — saved to the customer's account (guests are prompted to log in), synced with product cards and header count.
- **Cart & checkout** — quantity/stock checks, coupon apply/remove (server-validated), shipping calculation, **Cash on Delivery** (only payment method currently), address book or new address, order placement.
- **Orders** — order confirmation page, order history, order details and cancel while `pending` / `confirmed` / `processing` (restocks items and releases coupon usage).
- **Auth** — mobile number + OTP login/registration, JWT stored in `localStorage` (`btq_token`).
- **Contact Us** — validated message form saved to DB.

### Admin panel (`/admin`)
One panel with role-based access; owner sees everything, staff menus and API calls are restricted by category scope.

- **Overview** — scoped KPIs (revenue, orders, AOV, items sold, products, low stock, out of stock), status breakdown, recent orders, low-stock list, trend chart, quick actions.
- **Orders** — tabs with counts, filters, search, pagination; order detail with customer/shipping/payment cards and status flow: `pending → confirmed → processing → shipped → delivered` plus cancel with restock. Staff only see in-scope items and scoped totals.
- **Products** — list with filters/sort/pagination; create/edit form with images (upload, reorder, alt text), variants (size, colour + hex, SKU, price override, stock, threshold, active), removed variants deleted if unreferenced or soft-deactivated with a note if ordered.
- **Inventory** — variant-level stock overview, low-stock filters, adjust/set quantities and thresholds with a live preview of the result.
- **Categories** — owner: create/edit/delete top-level and sub-categories (with image URL preview, slug validation); staff: read-only tree.
- **Customers** (owner) — search, status filter, pagination, detail page with stats, contact info, addresses and order history; enable/disable accounts.
- **Coupons** (owner) — percentage/fixed discounts, min order, max discount cap, total and per-user limits, start/end windows, active toggle, delete.
- **Staff** (owner) — create staff by mobile, per-category permissions (`products`, `inventory`, `orders`, `reports`), enable/disable.
- **Sales reports** — date ranges (7d, 30d, 90d, this month, last month, custom), grouping by day/week/month, revenue/orders trend chart, summary cards, by-category and top-product tables, order status table, CSV export.

### Business rules
- **Shipping:** free above ₹2,999, flat ₹99 otherwise (computed on pre-discount subtotal). Mirrored in backend env: `FREE_SHIPPING_THRESHOLD`, `SHIPPING_FEE`.
- **Order numbers:** `ATL-YYMMDD-XXXX`. Orders start as `status = pending`, `payment_status = pending` (COD).
- **Coupons:** validated server-side against minimum order, date window (checked in SQL with `NOW()`), global/per-user limits and active flag; usage is recorded on order placement and released on cancellation.
- **Cancellation:** allowed while `pending`, `confirmed` or `processing`; restocks variants and decrements coupon usage.
- **Snapshots:** orders store shipping address, item name/price/images and leaf `category_id` so history stays intact and staff scoping works.
- **Reviews:** only signed-in customers with a **delivered** order containing the product can submit one review per product; the review appears immediately and updates the product rating.
- **Staff scoping:** enforced on the backend via permission checks and category scope (owner = all; staff = assigned top-level category + children; no scope = 403), not just hidden UI.

---

## Project structure

```
.
├─ README.md
├─ .gitignore
├─ scripts/
│  ├─ db-start.ps1          # start local MySQL
│  └─ db-stop.ps1           # stop local MySQL
├─ database/
│  └─ schema.sql            # full MySQL 8.4 schema (resets tables when re-run)
├─ backend/                 # Express API (port 5000)
│  ├─ .env / .env.example
│  ├─ uploads/              # local product/category images (git-ignored, regenerated by seed)
│  └─ src/
│     ├─ config/            # env.js, db.js (pool, transactions)
│     ├─ middleware/        # auth (JWT, roles, scopes), validate (Zod), upload (multer), errors
│     ├─ controllers/       # auth, catalog, cart, wishlist, addresses, orders, contact
│     │  └─ admin/          # dashboard, reports, products, inventory, categories, orders,
│     │                      # customers, coupons, staff
│     ├─ services/          # product queries, permissions/category scope, pricing helpers
│     ├─ routes/            # /api/* routers (admin routes mounted at /api/admin)
│     └─ scripts/seed.js    # demo data + placeholder SVG generator
└─ frontend/                # React + Vite + Tailwind v4 (port 5173)
   └─ src/
      ├─ config/brand.js    # brand name, contact details, shipping constants
      ├─ context/           # Auth, Cart, Wishlist, Toast
      ├─ layouts/           # CustomerLayout, AdminLayout
      ├─ routes/            # AppRoutes, AdminRoute (auth + permission guard)
      ├─ components/        # common, header, footer, product, order, admin (AdminUI, TrendChart)
      ├─ pages/             # Home, Collections, Search, ProductDetails, Wishlist, Cart, Checkout,
      │                     # OrderConfirmation, Account, Orders, Contact, Login, admin/*
      ├─ services/          # api.js (axios), catalog, auth, cart, order, admin services
      └─ utils/             # format.js, admin.js
```

### Environment variables (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (default `5000`) |
| `NODE_ENV` | `development` / `production` |
| `CLIENT_URL` | Frontend origin for CORS (`http://localhost:5173`) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection (`boutique_db`) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Token signing secret and lifetime (`7d`) |
| `SMS_PROVIDER` | `console` in development (prints OTP) |
| `OTP_DEV_MODE` | `true` returns `devCode` in the API response for local testing |
| `OTP_EXPIRES_MINUTES` | OTP validity (default 5) |
| `FREE_SHIPPING_THRESHOLD`, `SHIPPING_FEE` | Shipping rule overrides (default `2999`, `99`) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Reserved for Cloudinary image hosting (not wired yet; uploads are local under `/uploads/products/...`) |

Change storefront copy/contact/shipping display values in `frontend/src/config/brand.js`.

### Local image uploads
Admin image uploads accept `jpg`, `png`, `webp`, `avif`, `gif` up to **5 MB** — up to 8 images per product request (`images` field), or one category photo via `POST /api/admin/uploads/category` (`image` field). Files are stored under `backend/uploads/products/` or `backend/uploads/categories/` and served at `/uploads/...` with revalidation on each request. The category form and product form can take a photo with the device camera or upload an existing file; category photos fill in the image URL automatically. Seed data uses free-licence Pexels photographs for every product (two photos per product under `frontend/public/images/products/`), as well as category cards and the "Inside the boutique" editorial section (all served at `/images/...`, see `frontend/public/images/CREDITS.md`). The interactive 3D boutique on the homepage is an original procedural Three.js / React Three Fiber model (`frontend/src/components/boutique/`), lazy-loaded with a photo fallback and reduced effects on mobile / `prefers-reduced-motion`.

---

## Scripts

| Where | Command | What it does |
| --- | --- | --- |
| root | `.\scripts\db-start.ps1` | Start local MySQL 8 on port 3306 |
| root | `.\scripts\db-stop.ps1` | Stop local MySQL |
| backend | `npm run dev` | Start API with `node --watch` |
| backend | `npm start` | Start API without watch |
| backend | `npm run db:seed` | Wipe business tables and reseed demo data + product images |
| frontend | `npm run dev` | Vite dev server with HMR (proxying `/api` + `/uploads`) |
| frontend | `npm run build` | Production build to `frontend/dist/` |
| frontend | `npm run preview` | Preview the production build |

---

## Deferred

These are intentionally not implemented yet and planned for the next phase:

- **Hosting & domain** purchase/deployment
- **Cloudinary** image hosting (env placeholders exist; integration pending)
- **Online payment gateway** — checkout currently supports Cash on Delivery only; attempting `online` payment returns `400 ONLINE_PAYMENT_UNAVAILABLE`
- Real SMS provider for OTP (console provider works locally)
