# Kamoraa — Relationship Wellness Platform

A cross-platform Expo mobile app (iOS + Android) with a built-in web-based admin
panel for couples wellness experiences: guided card decks, love tasks, private
couple chat, memory calendar, love analytics, learning hub, and a single-vendor
Kamoraa Store — architected to grow into a marketplace.

## Access

| Surface | URL | Credentials |
|---|---|---|
| Mobile / Web preview | `/` (Expo Router `/(tabs)`) | Partner A `partnera@kamoraa.com` / `Admin@1a` · Partner B `partnerb@kamoraa.com` / `Admin@1a` |
| Web Admin | `/admin/login` | Username `Admin` · Password `Admin@1a` |

All demo credentials are also stored in `/app/memory/test_credentials.md`.

## Stack
- **Frontend:** Expo Router (React Native + web), Reanimated, react-native-webview, react-native-razorpay, @react-native-community/datetimepicker, expo-notifications
- **Backend:** FastAPI, Motor (async MongoDB), JWT auth
- **Payments:** Stripe Checkout (env or admin-key override), Razorpay (Native/Web checkout with signature verification + safe mock fallback)
- **Hosted preview:** Frontend on port `3000`, backend on `0.0.0.0:8001`, all API routes under `/api`

## Feature summary

### Cards, Games, Decks
- Digital + physical decks (Blooming, Romance, Passion, Kamasutra)
- Dual partner content via QR scan and Tinder-style swipe (`/(tabs)`)
- Truth & Dare with daily quota per free tier
- Card instructions localized to the user's **energy role** (masculine/feminine)

### Store — single-vendor, marketplace-ready
- Categories: Decks · Gifts · Wellness with structured `/api/store/categories` metadata (icon, colour, count)
- **Featured products carousel** on Store home (`is_featured` flag, admin-toggleable)
- **Inventory tracking:** every checkout decrements `stock`; out-of-stock guards on `/orders`
- **Coupons:** percent or flat discount, min-order and max-cap rules, usage limits, expiry — seeded with `LOVE10` (10% off up to ₹300 on ₹500+ orders)
- **`vendor_id`** field on every product (defaults to `"kamoraa"`) — future multi-vendor migration only needs a Vendors collection + filter
- **Order preview** endpoint `/api/orders/preview` returns subtotal, discount, out-of-stock warnings
- Full admin CRUD for products, orders, coupons, and inventory

### Payments
- **Stripe** checkout for subscriptions AND product orders (`/api/orders/stripe-checkout`, `/api/subscription/stripe/checkout`)
- **Native Razorpay SDK** (`react-native-razorpay`) with web fallback via `checkout.razorpay.com` — verifies HMAC signature server-side
- **Cash on Delivery**
- Admin can override Stripe & Razorpay keys at `/admin/settings` (env used as fallback)

### Subscriptions v2
- Tiers: **Free Love · Pro Love · Unlimited Love · Kamasutra**
- Monthly ↔ Yearly toggle with computed savings badge
- Endpoint: `/api/subscription/plans-v2`

### Learning Hub
- **Videos** (YouTube playlists) played inside the app (WebView / iframe) — no external redirects
- **Articles** with cover image, tags, categories, read-minutes
- **Search bar** (server-side substring across title / excerpt / content / tags via `/api/articles?q=...`)
- Categories with tab switcher (`Videos` / `Articles`)
- Full admin CRUD at `/admin/learning` (playlists) and `/admin/articles` (articles)

### Love Task System
- Daily task with per-partner instructions
- **Partner-synced step checklist** (both partners see who checked what)
- Accept / skip / reschedule / complete flows
- Admin CRUD at `/admin/tasks`

### Private Couple Chat
- One-to-one text messaging between linked partners
- Pushes in-app notification to the other partner on new message
- Media sharing intentionally NOT enabled

### Memory Calendar
- Native date picker + edit after save
- Optional **device-local reminder** via `expo-notifications`
- Partner-sync toggle (`sync_with_partner`)

### Love Notebook
- Couple-shared journal with **edit** and **sync-with-partner** toggle

### Love Analytics
- Positive-only motivational messages
- Weekly tasks completed, active days, notebook entries

### Notifications
- In-app notifications for chat, task activity, order status
- Admin order-status changes push a notification with the new state

### AI Settings (admin)
- Configure provider / model / system prompt / temperature / max tokens
- Enabled toggle so the app doesn't call any LLM until turned on
- Ready for the future in-app AI assistant

## Architecture

```
/app
├── backend
│   ├── server.py                 # Main FastAPI app + legacy routes
│   └── routers                   # NEW: modular feature routers
│       ├── __init__.py
│       ├── articles.py           # Learning Hub articles + search
│       ├── coupons.py            # Coupons + validation logic
│       ├── ai_settings.py        # AI Assistant configuration
│       └── extras.py             # Store featured / categories / order preview / featured toggle
├── frontend
│   ├── app                       # Expo Router pages (mobile + web admin)
│   │   ├── (tabs)                # Home · Decks · Store · Games · Profile
│   │   ├── admin                 # Web admin (dashboard, decks, cards, tasks,
│   │   │                          #             learning, articles, users, couples,
│   │   │                          #             codes, subscriptions, products,
│   │   │                          #             coupons, orders, themes, ai-settings, settings)
│   │   └── …                     # subscription, cart, chat, calendar, notebook, learning …
│   └── src                       # Shared UI, hooks, and platform helpers
│       ├── razorpay.ts           # NEW: cross-platform Razorpay wrapper
│       ├── scan-fab.tsx          # Floating scan / shuffle button
│       ├── local-reminders.ts    # Calendar → expo-notifications
│       └── …
└── memory
    ├── PRD.md
    └── test_credentials.md
```

### `server.py` modularization
New features live in the `backend/routers/` package. Each router imports the
shared MongoDB handle, models, and dependency helpers from `server.py`. The
routers are mounted at the end of `server.py`:

```python
from routers import articles, coupons, ai_settings, extras
app.include_router(articles.router)
app.include_router(coupons.router)
app.include_router(ai_settings.router)
app.include_router(extras.router)
```

Legacy endpoints remain in `server.py` unchanged so that existing clients are
never broken. New endpoints or future rewrites should be added under
`backend/routers/`.

## Key API endpoints

Authentication is Bearer JWT unless stated. All routes are prefixed with `/api`.

### Content
- `GET  /articles?q=&category=`     — list & search articles
- `GET  /articles/{id}`             — article detail
- `GET  /learning`                  — YouTube playlists
- `*    /admin/articles*`           — admin CRUD (create / patch / delete)
- `*    /admin/learning*`           — admin CRUD for playlists

### Store
- `GET  /store/products?category=`  — product list
- `GET  /store/featured`            — featured carousel
- `GET  /store/categories`          — category metadata (icon, colour, count)
- `POST /orders/preview`            — subtotal / discount / out-of-stock preview
- `POST /orders`                    — create order (COD by default), applies coupon + decrements stock
- `POST /orders/stripe-checkout`    — order payment via Stripe
- `POST /orders/razorpay/create-order` + `/verify`
- `PATCH /admin/products/{id}/featured` — toggle featured

### Coupons
- `POST /coupons/validate`          — client-side apply preview
- `*    /admin/coupons*`            — admin CRUD

### Subscriptions
- `GET  /subscription/plans-v2`     — 4 tiers with monthly/yearly pricing & savings
- `POST /subscription/stripe/checkout`
- `POST /subscription/razorpay/create-order` + `/verify`

### Admin
- `GET/PUT /admin/settings/stripe`  — Stripe API key override
- `GET/PUT /admin/settings/razorpay` — Razorpay keys
- `GET/PUT /admin/ai-settings`      — AI Assistant configuration

## Development

```bash
# Backend
sudo supervisorctl restart backend

# Frontend (Metro / Expo web)
sudo supervisorctl restart expo
```

Backend logs: `/var/log/supervisor/backend.err.log`, `.out.log`
Frontend logs: `/var/log/supervisor/expo.err.log`, `.out.log`

### Environment variables
- `backend/.env` — `MONGO_URL`, `DB_NAME`, `JWT_SECRET`, admin & demo credentials, `STRIPE_API_KEY` (fallback)
- `frontend/.env` — `EXPO_PACKAGER_PROXY_URL`, `EXPO_PACKAGER_HOSTNAME`, `EXPO_PUBLIC_BACKEND_URL`

**Never modify** `EXPO_PACKAGER_*`, `MONGO_URL`, or ports.

## Notes on native builds
- The **Razorpay native SDK** and Expo local **notifications** require a development or production build. In Expo Go / web preview they gracefully fall back (mock verify for Razorpay, silent no-op for notifications).
