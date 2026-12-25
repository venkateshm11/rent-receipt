# Chennakeshava Nilaya – Rent Receipt Manager (PWA)

A production-ready, mobile-first Progressive Web Application for managing **26 residential flats** in **Chennakeshava Nilaya**, generating professional PDF rent receipts in the browser, sharing via WhatsApp / Web Share API, tracking monthly collections (1st–5th window, IST), and storing permanent, immutable payment records in Cloud Firestore (Spark plan compatible).

---

## Key Features

- **Owner-only Security**: Firebase Authentication (Email/Password) + strict allowlist (`owners/{uid}`) enforced by Cloud Firestore Security Rules. Zero public read/write access.
- **Dashboard (`Home`)**: Real-time summary for all 26 flats — active tenants, vacant flats, collected rent (INR), paid/partially paid/pending counts, collection-window banner (days 1–5 open vs. day 6+ overdue in `Asia/Kolkata`), and quick actions.
- **Tenant Management (`Tenants`)**: Required Tenant Name, Flat Number, Monthly Rent Amount (INR), and WhatsApp Mobile Number (default `+91` Indian country code with validation & editing). Transactional `flatOccupancy/{flatNumber}` lock prevents duplicate active occupancy. Direct WhatsApp icon beside each tenant opens their chat. Editing or moving out a tenant **never** alters or deletes historical payment records.
- **Atomic Receipt Generation (`Receipts`)**:
  - Auto-populates tenant name, flat number, and monthly rent.
  - Sequential receipt numbering (`CN-2026-001`, etc.) assigned atomically inside a Firestore transaction.
  - Duplicate-payment prevention (`paymentLocks/{tenantId}_{year}_{MM}`) with explicit owner confirmation workflow for partial or additional payments.
  - Client `idempotencyKey` (`receiptIdempotency/{key}`) protects against interrupted/retried submissions creating duplicate receipts.
  - Late payment support: records actual payment date even after the 5th of the month.
  - Offline safety: saving payments and issuing receipts are disabled while offline.
- **Client-Side PDF Generation & Sharing**:
  - Uses `jsPDF` directly in the browser — **zero Firebase Storage uploads**.
  - Includes Indian currency formatting (`Rs. 15,000.00`), Amount in Words (Crore/Lakh/Thousand/Hundred), payment mode, reference, and authorised signature block.
  - Supports Android/iOS native Web Share API (`navigator.share({ files })`) to share the actual PDF file via WhatsApp, falling back to downloading the PDF and opening the tenant's WhatsApp chat with a pre-filled message (never claiming a receipt is sent before you finish sharing).
  - Historical PDFs are always regenerated from **immutable payment snapshots**.
- **Payment History (`History`)**: Filter by month, year, flat number, tenant (including moved-out tenants), and status; search by receipt number. No delete button exists — corrections use an auditable **Cancel Receipt** workflow.
- **Backup & Data Safety (`Settings`)**:
  - Export Tenants CSV, Payments CSV, and Complete JSON Backup (settings, tenants, payments, counters, audit logs).
  - Validated JSON Restore with preview summary, warnings, confirmation checkbox, and typed `RESTORE` guard.
  - Existing immutable payments are never silently overwritten.
- **Installable Android PWA**: Service worker app shell caching, custom icons, maskable icon, splash screen metadata, and clear offline indicator.

---

## Technology Stack

- React 19 + Vite 6 + TypeScript (strict)
- Tailwind CSS v4
- Firebase Authentication + Cloud Firestore (Spark plan compatible)
- `jsPDF` for browser PDF generation
- `vite-plugin-pwa` (Workbox)
- Deployable on Vercel

---

## 1. Local Setup

```bash
npm install
cp .env.example .env.local
```

Fill `.env.local` with your Firebase Web App SDK values, then run:

```bash
npm run dev
```

For production verification:

```bash
npm run typecheck
npm run build
npm run preview
```

---

## 2. Firebase Setup (Spark Plan Compatible)

1. **Create a Firebase Project** in [Firebase Console](https://console.firebase.google.com/). Stay on the free **Spark** plan.
2. **Register a Web App**: Project Settings → General → Your apps → Add Web App. Copy the `firebaseConfig` values into `.env.local` (and Vercel Environment Variables).
3. **Enable Authentication**: Build → Authentication → Sign-in method → enable **Email/Password**.
   - Create your owner account under **Users → Add user** (do **not** hardcode passwords in code).
   - Copy the generated **UID**.
4. **Create Cloud Firestore Database**: Build → Firestore Database → Create database (Standard edition, choose `asia-south1` / Mumbai for low latency in India). Start in **production mode** (locked).
5. **Deploy Security Rules & Indexes** (requires Firebase CLI):
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use <your-project-id>
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```
   *(Alternatively, paste `firestore.rules` into Firestore → Rules in the console.)*
6. **Authorise the Owner Account** (required for strict security rules):
   In Firestore Database → Data → start collection `owners` → Document ID = **your Auth UID**:
   ```json
   {
     "email": "owner@yourdomain.com",
     "name": "Owner",
     "role": "owner",
     "active": true
   }
   ```
   If you sign in before adding this document, the app displays a helpful **Account Not Authorised** screen with a one-click Copy UID button.

---

## 3. Firestore Schema

| Collection | Document ID | Purpose | Client Delete |
|---|---|---|---|
| `owners` | `{uid}` | Authorized owner allowlist (`email`, `name`, `role`, `active`). Managed only in Console/Admin SDK. | Denied |
| `settings` | `property` | `propertyName`, `totalFlats` (26), `flatNumbers[]`, `collectionStartDay` (1), `collectionEndDay` (5), `receiptPrefix` (`CN`), `authorisedSignatory`, `address`, `updatedAt`, `updatedBy`. | Denied |
| `tenants` | auto ID | `id`, `name`, `flatNumber`, `monthlyRent`, `whatsappNumber` (E.164 `+91...`), `status` (`active`\|`inactive`), `movedOutAt`, `createdAt`, `updatedAt`. | Denied |
| `flatOccupancy` | `{flatNumber}` | Atomic uniqueness lock (`tenantId`, `flatNumber`, `updatedAt`) preventing duplicate active occupancy. | Allowed (on move-out / flat change) |
| `counters` | `{year}` | Monotonic annual receipt counter (`year`, `lastNumber`, `updatedAt`). | Denied |
| `payments` | auto ID | Immutable payment ledger with `tenantNameSnapshot`, `flatNumberSnapshot`, `whatsappNumberSnapshot`, `monthlyRentSnapshot`, `rentMonth`, `rentYear`, `amountReceived`, `paymentDate`, `paymentMode`, `transactionReference`, `receiptNumber`, `paymentType`, `idempotencyKey`, `createdAt`, `createdBy`, `status` (`valid`\|`cancelled`), and cancellation metadata. | **Never** |
| `paymentLocks` | `{tenantId}_{YYYY}_{MM}` | Duplicate-payment guard tracking `activePaymentIds`, `totalValidAmount`, `monthlyRentSnapshot`, `latestReceiptNumber`. | Denied |
| `receiptIdempotency` | `{idempotencyKey}` | Prevents duplicate receipts during network retries. | Denied |
| `auditLogs` | auto ID | Append-only audit trail for tenant, payment, settings, and restore events. | Denied |

### Composite Indexes (`firestore.indexes.json`)
- `payments`: `(rentYear DESC, rentMonth DESC, createdAt DESC)`
- `payments`: `(tenantId ASC, rentYear DESC, rentMonth DESC)`
- `payments`: `(flatNumberSnapshot ASC, rentYear DESC, rentMonth DESC)`
- `payments`: `(status ASC, rentYear DESC, rentMonth DESC)`
- `tenants`: `(status ASC, flatNumber ASC)`
- `auditLogs`: `(entityType ASC, createdAt DESC)`

---

## 4. Vercel Deployment

1. Push this repository to GitHub/GitLab/Bitbucket (ensure `.env.local` is gitignored — it already is).
2. Import the project in [Vercel](https://vercel.com/new).
3. Framework preset: **Vite** (`npm run build`, output directory `dist`).
4. Add Environment Variables under **Settings → Environment Variables**:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
5. Deploy. `vercel.json` handles SPA rewrites, security headers, and non-cached service worker / manifest headers.
6. **Add your Vercel domain to Firebase Auth Authorised Domains**: Firebase Console → Authentication → Settings → Authorised domains → Add `<your-app>.vercel.app`.
7. Open on Android Chrome → menu (⋮) → **Install app** (or tap the in-app **Install** button).

---

## 5. Backup & Data Safety Procedure

- **Monthly (after the 5th)**: Open **Settings & Backup** → download **Payments CSV**.
- **Weekly / Quarterly**: Download **Full JSON Backup** and store copies in Google Drive + local storage.
- **Restoring**: Upload a JSON backup under **Settings & Backup → Restore from JSON Backup**. The app validates every record, displays a preview, requires checking the confirmation box and typing `RESTORE`, and never silently overwrites existing valid payments.
- **Independent Firestore Backup (optional Blaze plan)**:
  ```bash
  gcloud firestore export gs://<your-backup-bucket>/receipts-backup-$(date +%Y%m%d)
  ```
- Note: Do **not** commit real JSON/CSV backups containing tenant data to public Git repositories.

---

## 6. Monthly Rent Collection Rules (`Asia/Kolkata`)

- Collection window: **1st to 5th** of every calendar month.
- Days 1–5: Dashboard displays **Collection Window Open · Day X of 5**.
- Day 6 onwards: Dashboard displays **Past Due · After 5th** and unpaid active flats display **Pending · Due**.
- Actual payment date is always preserved — late payments after the 5th are recorded with their true date and tagged as late.
- Rent is **never** automatically marked Paid; only after the owner records and verifies receipt of funds.
