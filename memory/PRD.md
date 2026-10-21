# Kamoraa — Relationship Wellness Platform (V01.2)

## Product
Couples wellness platform: guided card experiences, daily ideas, couple games, store, and order tracking. Wellness language only.

## V01.2 Upgrade Scope
- **Kamoraa Store** (mobile tab): browse products by category (Decks / Gifts / Wellness), product detail with custom-message support, cart, COD checkout
- **Orders**: user order history with progress tracker (processing → shipped → delivered)
- **Advanced card interactions**: Tinder-style swipe (existing) + tap-to-flip animation on deck card (front=title, back=instructions + role content) + shuffle button + skipped-card revisit
- **Theme system**: 4 themes (Light Premium, Dark Elegant, Romantic, Minimal Modern) with admin-controlled default + enabled list, synced to all clients via `/api/themes`
- **Admin**: Products CRUD with category filter, Orders list + status update, Themes management

## Tech stack (unchanged)
- Backend: FastAPI + Motor MongoDB + JWT + Stripe + Razorpay
- Frontend: Expo SDK 54, React Native 0.81, Expo Router 6, Animated + PanResponder (no heavy animation libs)

## Key features (V01.2 total)
1. Auth (JWT) + couple invite codes + demo couple (both password `Admin@1a`)
2. 4 decks + 20 cards (dual Partner A/B content + QR)
3. In-app QR scanner + digital shuffle for subscribers
4. Daily limit (5/day free) + unlimited paid
5. Home: Tinder-style swipe + IG story strip
6. Deck detail: tap-to-flip animation + shuffle + skip-revisit
7. Truth & Dare + Random challenge
8. Payments: Stripe default + Razorpay (India, admin-configurable)
9. **Kamoraa Store** with 12 seeded products, cart (AsyncStorage), COD checkout
10. **Order tracking**: user progress bar + admin status workflow
11. **4 themes** + admin global controls
12. Admin panel: Dashboard + Decks + Cards + Users + Couples + Codes + Subscriptions + **Products** + **Orders** + **Themes** + Payment Settings

## Seed
- Admin user + demo couple (Partner A/B)
- 4 decks × 5 cards + 10 daily feed + 3 unlock codes + 20 T&D
- **12 store products** (4 decks, 4 gifts, 4 wellness)

## Data models added
- `products`: {id, name, category, description, price_inr, image_url, is_active, stock, is_premium, customizable, deck_slug}
- `orders`: {id, user_id, items[], total, status, payment_method, payment_status, shipping_address, created_at, updated_at}
- `app_settings` (themes entry): {key: "themes", default_theme, enabled[]}

## Endpoints added
- `GET /api/store/products[?category]`, `GET /api/store/products/{id}`
- `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`
- `GET /api/themes` (public auth), `GET|PUT /api/admin/themes` (admin)
- `GET|POST|PATCH|DELETE /api/admin/products`
- `GET|PATCH /api/admin/orders`

## Smart growth hooks
1. Couple invite codes (viral loop)
2. Regional payment auto-routing
3. **Deck product auto-unlock**: buying a physical deck from the store auto-unlocks the matching digital deck — 2× perceived value per purchase.

## AI Coach (Gemini) — added
- Model: `gemini-3-flash-preview` (fallback `gemini-2.5-flash` on 503), user's own key in `backend/.env` `GEMINI_API_KEY` (admin can override via `/admin/ai-settings`)
- `routers/ai_coach.py`: `GET /api/ai/status`, `GET|DELETE /api/ai/messages`, `POST /api/ai/chat/stream` (SSE), `POST /api/ai/generate/date-ideas`, `POST /api/ai/generate/love-task`, `POST /api/ai/love-task/save`
- Quota: free 5 AI requests/day (`ai_usage` collection, refunded on failure); paid tiers unlimited
- Collections: `ai_messages` {id,user_id,role,content,created_at}, `ai_usage` {user_id,date,count}; AI tasks saved in `love_tasks` with `couple_id` + `source:"ai"` (private to couple, excluded from daily pick)
- Frontend: `/coach` (streaming chat, suggestions, clear history), `/ideas` (Date ideas + Love Task generator → Save & start today → `/task/{id}`), Home "Ask Kamoraa" card
## Backlog
- Task Kit upsell (P2), Story Mode board games (P3), WebSockets for chat/task sync (P1), server.py modularization (P1)
