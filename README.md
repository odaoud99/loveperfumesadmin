# LOVÉ PERFUMES administration

This repository contains the deployed administration and visitor analytics frontend at [loveperfumesadmin.vercel.app](https://loveperfumesadmin.vercel.app/). It uses the shared API and database in the [store repository](https://github.com/odaoud99/loveperfumes); it does not run a separate backend or database. `vercel.json` serves the static files and rewrites admin and product API requests to the store deployment.

## Current workflow

The Add Item form asks for one photo, item name, brand, description, and price in JOD. It suggests existing brands and can create a new brand from the same field. The backend generates no customer-facing size for this simple item; the browser generates an internal SKU. The entered name and description initially appear in both languages and can be edited separately in the catalog later.

For a Super Admin, publication is deferred until the photo has been securely uploaded and attached. The item then publishes automatically. If photo storage or processing fails, it stays a draft for review. Other product managers create drafts. The full catalog still provides editing, translations, inventory, and product lifecycle controls. A newly created item starts with zero recorded stock; the customer request flow allows staff to confirm physical availability by phone.

The Customer requests section shows callback requests from the website and, when installed, the native app. Staff call the customer, agree on the delivery fee, physically verify stock, and then approve or reject the request. Approval records the contact and stock checks, and the backend calculates the final total in integer fils. Customers do not choose an online payment method or pay when submitting a callback request.

Staff email notifications have a separate status list. Authorized staff can retry a failed or previously unconfigured email. The interface checks the latest status first and warns when delivery may already have succeeded or the safe retry window has expired. The request remains visible in the admin queue even when email is unavailable.

## Production status and limits

- The admin frontend and compatible shared API are deployed. The current live product is still a **draft**, so it does not appear in the customer catalog until its photo is attached and it is published.
- The staff email provider is **not configured** in production. No email delivery is claimed until provider credentials are configured and a real delivery is verified. Staff must review the request queue directly.
- This release uses callback requests. Online card payments and automated shipping are not enabled or claimed as ready.
- The code has automated tests, but production product upload, callback handling, staff email delivery, and native device behavior still require end-to-end checks with the actual services and devices.

## Deployment and configuration

Static assets are in `public/`. The `/` and `/admin` routes serve `admin.html`; `/analytics` serves `analytics.html`. `/api/v1/admin/*` and product API requests are forwarded by `vercel.json` to [loveperfumes.vercel.app](https://loveperfumes.vercel.app/). Product data, customer details, and media metadata remain in the shared backend and database.

Set `ADMIN_ORIGIN` on the shared backend to the exact HTTPS admin origin. Configure its database, order-request, and private media storage environment variables using the store repository's documentation. Apply the shared migrations, including the order-request and deferred-photo migrations, before using the latest frontend. Configure a real staff email provider and recipient before expecting email notifications. Keep credentials out of this repository.

Preview deployments have different origins and require matching backend origin configuration. Verify sign-in, authorization, cookies, product creation and photo attachment, callback approval, and email status against each deployed environment. Do not weaken origin validation to make a preview work.
