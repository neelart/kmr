# Kamoraa — Relationship Wellness Platform (V01.1)

## Product
Couples wellness platform: guided card experiences, daily ideas, couple games. Wellness language only (never explicit).

## V01.1 Upgrade Scope
- **Demo users** seeded: Partner A + Partner B (`Admin@1a`), auto-linked
- **Tinder-style swipe deck** on Home for daily ideas + Instagram story strip
- **Stripe + Razorpay** payment integrations (replaces mock; mock kept for compat)
- **Region-based gateway routing**: India → Razorpay, elsewhere → Stripe
- **Admin settings page** to paste Razorpay keys without redeploy
- **QR improvements**: loading state, partner-specific label, digital shuffle for subscribers
- **Backend**: payment_transactions collection, webhook endpoint, idempotent activation

## Tech stack
- **Backend**: FastAPI + Motor (MongoDB) + JWT + bcrypt + emergentintegrations.Stripe + razorpay SDK
- **Frontend**: Expo SDK 54, React Native 0.81, Expo Router 6, expo-web-browser, expo-localization, React Native Animated + PanResponder (native swipe, no heavy libs)
- **Storage**: MongoDB (local)

## Design
Warm burgundy (#5B1025) + gold (#D4AF37) + cream (#FDFBF7). Elegant serif display + clean sans body. Light & dark mode. Tasteful never explicit.

## Key features
1. Auth (email/password JWT) + couple invite codes + **pre-seeded demo couple**
2. 4 decks (Blooming free, Romance, Passion, Kamasutra premium) with unlock levels
3. Card reveal with dual Partner A / Partner B content toggle
4. In-app QR scanner (expo-camera) + **digital shuffle for subscribers** + partner-specific view label
5. Daily limit (5 cards/day free) + unlimited paid
6. **Tinder swipe card stack** on Home (saves ← right, skips ← left) + Instagram story strip (Romantic/Playful/Intimate)
7. Truth & Dare game (2 sets × 10) + Random challenge generator
8. **Payments**: Stripe Checkout (default, sk_test_emergent) + Razorpay (mock until admin enables live keys)
9. Profile with memory preferences, important dates, theme toggle, linked partner
10. Admin panel: dashboard, decks, cards + bulk JSON import, users, couples, unlock codes, subscriptions, **payment settings**

## Seed
- Admin user (Admin@1a)
- **Partner A + Partner B demo couple** (both `Admin@1a`)
- 4 decks × 5 cards = 20 cards
- 10 daily feed items (romantic/playful/intimate)
- 3 Romance unlock codes
- 20 Truth & Dare questions (2 sets)

## Payment flow
- **Stripe (default)**: `/api/subscription/stripe/checkout` → returns Stripe Checkout URL → opened via expo-web-browser → status polled via `/api/subscription/stripe/status/{id}` → idempotent activation + webhook at `/api/webhook/stripe`.
- **Razorpay**: `/api/subscription/razorpay/create-order` → mock order IDs when admin hasn't configured keys (auto-verifies client-side); switches to live when admin toggles enable in `/admin/settings`. `/api/subscription/razorpay/verify` checks HMAC signature in live mode.
- Both write to `payment_transactions` with `{session_id/order_id, status, payment_status, plan, amount, currency, user_id}`.

## Smart growth hooks
1. Couple invite codes = viral loop (1 purchase → 2 users).
2. Region auto-detection lowers payment-gateway friction (Indian users never see foreign currency).
