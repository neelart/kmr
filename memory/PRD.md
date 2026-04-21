# Kamoraa — Relationship Wellness Platform (V01)

## Product
Couples wellness platform: guided card experiences, daily ideas, couple games. Wellness language only (never explicit).

## V01 Scope
- **Mobile app** (Expo Router, iOS + Android)
- **Web admin panel** (served from same Expo app at `/admin/*` routes)

## Tech stack
- **Backend**: FastAPI + Motor (MongoDB) + JWT (bearer tokens for mobile, cookies for admin web)
- **Frontend**: Expo SDK 54, React Native 0.81, Expo Router 6
- **Storage**: MongoDB (local-first via API, backend-ready)

## Design
Warm burgundy (#5B1025) + gold (#D4AF37) + cream (#FDFBF7). Elegant serif display + clean sans body. Light & dark mode.

## Key features
1. Auth (email/password JWT) + couple invite codes
2. 4 decks (Blooming free, Romance, Passion, Kamasutra premium) with unlock levels
3. Card reveal with dual Partner A / Partner B content toggle
4. QR card resolver (role-specific content shown)
5. Daily limit (5 cards/day free) + unlimited paid
6. Daily idea swipe card
7. Truth & Dare game (2 sets × 10 questions)
8. Mock subscription (₹399/mo, ₹3,499/yr, ₹999 Kamasutra add-on)
9. Profile with preferences, theme toggle, linked partner
10. Admin panel: dashboard, decks, cards (+ bulk JSON import), users, couples, unlock codes, subscriptions

## Seed
- Admin user (Admin@1a)
- 4 decks × 5 cards = 20 cards
- 10 daily feed items (romantic/playful/intimate)
- 3 Romance unlock codes
- 20 Truth & Dare questions (2 sets)

## Smart growth hook
Couple invite codes = built-in viral loop (one partner must invite the other, effectively doubling signups per acquisition).
