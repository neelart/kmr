# Kamoraa (KMR)

Kamoraa is a couples wellness app with a mobile-first experience and a built-in web admin panel for managing content, users, couples, access codes, and subscriptions.

## Project Intro

This repository contains the full stack for the Kamoraa platform:

- **Mobile app** (Expo / React Native) for end users
- **Web admin** (served from the same Expo app under `/admin`) for operations and content control
- **Backend API** (FastAPI + MongoDB) for authentication, couples, cards/decks, subscriptions, and admin workflows

## Current Status (high-level)

The project is already functional across core areas, including:

- Authentication and role-aware access
- Couple linking and couple-aware data model
- Deck/card content flow with admin CRUD
- Admin dashboard and management sections (users, couples, decks, cards, subscriptions, unlock codes)
- Subscription plan and subscription record handling
- Theme-aware UI support

Some advanced modules (for example full chat, notification pipelines, and production payment gateway wiring) may still require additional implementation or hardening depending on release goals.

## Notes

- Primary code areas:
  - `frontend/` → app + admin UI
  - `backend/` → API + business logic
  - `memory/PRD.md` → product scope and V01 feature intent
