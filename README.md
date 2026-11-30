# LOVÉ PERFUMES administration

This repository contains the administration and visitor analytics frontend. It uses the store's existing shared backend and database; it does not contain a second backend or database.

## Current status

This interface is under development. The existing production storefront does not yet provide the administrative API required by this frontend. Deploying this repository alone will not enable login, product management, orders, or analytics. Card payments, media storage, notifications, and other integrations also require further implementation and testing. Do not use it for real customer operations until the shared backend and workflows have been verified end to end.

The shared application source is in [the commerce preview branch](https://github.com/odaoud99/loveperfumes/tree/codex/love-commerce-preview-20261130). Consult its documentation for current implementation status, migrations, environment variables, and deployment requirements.

## Deployment and configuration

`vercel.json` serves the frontend and forwards `/api/v1/admin/*` to `https://loveperfumes.vercel.app` through a same-origin rewrite. That destination must point to the deployment of the compatible shared API; the current production deployment does not have the required API. Configure `ADMIN_ORIGIN` on that backend to the exact HTTPS origin of the admin deployment and provision its admin account securely. Do not commit credentials. Apply the compatible database migrations before using the API.

Before enabling production access, verify the proxy forwards `Origin`, session cookies and `Set-Cookie` correctly, and test sign-in, authorization, logout, CSRF protections, and every enabled business workflow against the deployed backend. Preview deployments use different origins and need their own appropriate backend configuration; do not weaken origin validation to accommodate them. Hosting costs and commercial-use eligibility depend on the chosen provider and plan.

Static files are in `public/`. The `/admin` and `/analytics` routes are rewritten to their respective HTML files. Product information and customer records remain in the shared backend and are not stored in this repository.
