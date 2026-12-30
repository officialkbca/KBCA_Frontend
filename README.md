# KBCA Website

The website of the Kondapur Bengali Cultural Association, [kbcahyd.co.in](https://www.kbcahyd.co.in). It covers events, memberships, registrations, donations and member profiles, plus a dashboard for the committee.

It's a React 18 + TypeScript app built with Vite and hosted on Vercel. Most data comes from the FastAPI back end in the separate `KBCA_Backend` repo. A few Vercel functions in `api/` talk to the database and Cashfree directly.

| | |
|---|---|
| Live site | `https://www.kbcahyd.co.in` |
| Hosting | Vercel (deploys `main` automatically) |
| Back end | `https://kbca-backend-kfz8.onrender.com` (`KBCA_Backend` repo) |
| Database | PostgreSQL on Supabase, shared with the back end |
| Payments | Cashfree |

## Run it locally

You need Node.js 18 or later.

```bash
npm install
npm run dev          # http://localhost:5173
```

Set `VITE_API_URL` to say which back end to call. Without it, calls go to the dev server itself, and login, memberships and bookings don't work. Use a back end running on your machine (see the `KBCA_Backend` README) rather than the live one:

```bash
VITE_API_URL=http://localhost:8000 npm run dev
```

The Vercel functions in `api/` don't run under `npm run dev`. Without them, the dashboard and the Cashfree webhook don't work locally. Use `vercel dev` if you need them.

## Checks before a pull request

```bash
npx tsc --noEmit -p .   # type check: must pass
npm run build           # production build: must pass
```

`npm run lint` currently fails because the ESLint setup is missing the `react-hooks` plugin. Fixing that is a separate task.

## Settings

Set these in Vercel's project settings, or in a local `.env` file that is never committed.

**Used in the browser** (must start with `VITE_`, and are visible to anyone, so never put secrets here):

| Setting | What it's for |
|---|---|
| `VITE_API_URL` | Back-end address. |
| `VITE_CASHFREE_MODE` | `production` or `sandbox`. Must match `CASHFREE_ENV` on the back end. |
| `VITE_GOOGLE_CLIENT_ID` | Google sign-in. |
| `VITE_DASHBOARD_TABLE` | Optional: the dashboard tab that opens first. |
| `VITE_BOARD_COMMITTEE_PASSWORD`, `VITE_BOARD_VOLUNTEER_PASSWORD` | To-do board access. |

**Used only by the Vercel functions in `api/`** (server-side, can hold secrets):

| Setting | What it's for |
|---|---|
| `DATABASE_URL` / `SUPABASE_DB_URL`, `SUPABASE_SSL_CA`, `DB_CA_CERT`, `DB_SSL_REJECT_UNAUTHORIZED` | Database connection for the dashboard and payment records. |
| `SECRET_KEY` | Checks login tokens. Must match the back end. |
| `INTERNAL_WEBHOOK_SECRET` | Sent when forwarding payments to the back end. Must match the back end. |
| `BACKEND_URL` / `API_URL` | Back-end address for the functions. |
| `CASHFREE_APP_ID`, `CASHFREE_SECRET`, `CASHFREE_ENV`, `CASHFREE_API_VERSION` | Cashfree. |

## Pages

All pages are served by `src/App.tsx`, which picks one from the address. Larger pages load only when visited.

| Address | Component | What it is |
|---|---|---|
| `/` | `Hero`, `About`, `Events`, `EventCalendar`, `Team`, `Footer`… | Home page. |
| `/membership` | `Membership.tsx` | Bronze, Silver and Gold memberships, buying and upgrading, and digital membership cards. |
| `/membership/policy` | `Membership.tsx` (`MembershipPolicy`) | The Membership Policy 2027 as a full page. |
| `/haate-khori` | `HaateKhori.tsx` | Haat-e-Khori booking. |
| `/bijoya`, `/bijoya-sammilani` | `BijoyaSammilani.tsx` | Bijoya Sammilani. |
| `/chaduibhati` | `Chaduibhati.tsx` | Chaduibhati (picnic). |
| `/donate` | `Donate.tsx` | Saraswati Puja donations. |
| `/dashboard` | `Dashboard.tsx` | Committee dashboard. Founding Members only. |
| `/bills` | `BillsDashboard.tsx` | Volunteer reimbursement bills. |
| `/todo` | `TodoBoard.tsx` | Committee to-do board. |

Pop-ups shown on every page (in `App.tsx`'s `renderModals`) are:
- the login window;
- the profile window (`UserProfileModal.tsx`), with the Info, Benefits, Bookings and Alerts tabs;
- the event registration pop-ups;
- the cookie notice;
- the Member Agreement.

## How the code is organised

```
api/                  Vercel functions (run on the server)
  supabase-dashboard.ts   Dashboard tables. Checks the caller is a Founding Member.
  cashfree-webhook.ts     Receives Cashfree payment events and forwards them to the back end.
  cashfree-order-status.ts, _cashfreeDb.ts   Payment status records (cashfree_orders table).
src/
  App.tsx             Picks the page, holds the pop-ups.
  api.ts              apiFetch(): calls the back end with the login token, and renews it when it expires.
  components/         One component (and usually one .css file) per section or page.
  content/            Text kept out of the components: membership tiers and benefits,
                      the Membership Policy and FAQ (HTML), and the Member Agreement.
  hooks/              useCurrentUser (login state from /me), the payment hooks for each feature,
                      useScrollReveal (scroll animations).
  utils/              API helpers and types for memberships, Haat-e-Khori, Bijoya, Chaduibhati,
                      Cashfree and cookies.
  assets/             Images.
  index.css           Colours, fonts and site-wide styles.
```

## How things work

**Login.** `useCurrentUser` keeps the token in `localStorage` and loads the member from the back end's `/me`. `apiFetch` adds the token to every call and renews it once when the back end says it has expired.

**Payments.** Each paid feature has a hook in `src/hooks/` (for example `useMembershipPayment`):
1. The hook asks the back end to create an order.
2. It opens Cashfree's checkout (`CashfreeCheckoutOverlay`).
3. When the member returns, it asks the back end to confirm the order.

Cashfree also notifies `api/cashfree-webhook.ts`, which forwards the payment to the back end, so a payment is confirmed even if the member closes the page. The back end's README lists the order-ID prefix for each feature.

**Membership benefits.** All benefit wording lives in `src/content/membership.ts`, and both the membership page and the profile's Benefits tab read it from there. Older memberships map to the 2027 tiers as follows:
- Founding and Lifetime Members: Gold, with voting rights at General Body Meetings (GBM) and Elections.
- Yearly and Yearly Individual Members: Silver.

**Member Agreement.** Every active member must accept it once. Until they do, `/me` returns `agreement_required: true`, and `MemberAgreement.tsx` shows a pop-up on every page except `/membership/policy`. The pop-up can't be closed. The member must scroll to the end, tick the box and press **Accept and continue**, or log out. The back end records each acceptance in the `member_agreements` table, and the dashboard's Members view shows it in the **Agreement Accepted** column.
- The wording is in `src/content/memberAgreement.ts`.
- If you change it, raise `AGREEMENT_VERSION` there **and** `MEMBER_AGREEMENT_VERSION` in the back end's `constants.py`, and update the version in the Members query in `api/supabase-dashboard.ts`. Every member is then asked to accept again.

**Dashboard.** `/dashboard` lists the tabs in `KNOWN_TABLES` in `Dashboard.tsx`. Each tab's SQL is in `api/supabase-dashboard.ts`, and only tables in `ALLOWED_TABLES` can be read. Hiding a tab doesn't touch the data. Most tabs sort columns alphabetically; tabs in `SERVER_ORDERED_TABLES`, such as Members, keep the order the SQL returns.

## Deploying

Vercel deploys `main` automatically when a pull request is merged.

When a change touches both repos, merge the **back end first** and wait for Render to deploy it. Then merge the website. Otherwise the website may call an endpoint, or query a table, that doesn't exist yet.

## Working on this repo

- Branch from the latest `main`. Run the type check and build, check the change at desktop and phone widths, then open a pull request into `main`.
- Commit only the files you changed. Never commit `.env` files, `dist/`, `tsconfig.tsbuildinfo` or `.DS_Store`.
- Keep the mobile layout plain and readable: normal text sizes, nothing shrunk or cut off.
- Never test with live Cashfree keys or real member data.

## Contact

- Email: support@kbcahyd.co.in
- Facebook: [KBCA](https://www.facebook.com/profile.php?id=61589405496972)
- Instagram: [@_kbcaofficial](https://www.instagram.com/_kbcaofficial/)

© 2026 Kondapur Bengali Cultural Association
