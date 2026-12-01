# Adassa Store — Firebase Backend Plan

## 1. Project constraints and decisions

- Adassa Store (AS) remains a standalone application; no JMTS integration is included in this phase.
- The existing Jekyll frontend remains hosted on GitHub Pages at `https://store.adassa.com.jm`.
- Firebase is introduced as the initial backend platform.
- JavaScript is the application integration language.
- AliExpress credentials and request signing must remain server-side.
- The existing production GitHub Pages deployment must not be changed during initial development.

## 2. Target architecture

```text
Browser
  |
  | HTTPS; Firebase client SDK / fetch
  v
Jekyll frontend (GitHub Pages)
  |
  | Authenticated HTTPS requests
  v
Firebase Cloud Functions (Node.js 22, 2nd generation)
  |                 |
  |                 +--> Secret Manager (AliExpress App Secret)
  |
  +--> AliExpress Open Platform

Future services, enabled only when required:
- Firebase Authentication: administrator sign-in and authorization.
- Cloud Firestore: normalized imported-product catalogue and provider metadata.
- Cloud Storage: AS-managed media only where licensing permits.
```

GitHub Pages remains responsible for static HTML, CSS, JavaScript and Jekyll generation. It does not execute backend code and must never contain AliExpress App Secrets.

## 3. Initial implementation stages

### Stage 0 — Repository and backend foundation
- Develop on `feature/firebase-backend-foundation`.
- Preserve the `main` branch and current Pages deployment.
- Add Firebase Functions configuration and a minimal public health endpoint.
- Confirm local Jekyll and Firebase Emulator workflows.

### Stage 1 — Firebase project setup
- Create or select a dedicated Firebase project for Adassa Store.
- Register the existing GitHub Pages domain as an authorized web origin where applicable.
- Select the backend region deliberately; the initial Functions scaffold uses `us-east1`.
- Enable billing only after reviewing the expected costs and required services.
- Configure Firebase Authentication when the administrator workflow is ready.
- Create AliExpress secrets in Secret Manager only after API credentials have been approved.

### Stage 2 — AliExpress API adapter
- Verify current API product, account eligibility, permissions, signing rules, rate limits and affiliate tracking requirements against the approved Open Platform documentation.
- Implement server-side request signing in Cloud Functions.
- Add authenticated product search, product detail and affiliate-link endpoints.
- Validate and normalize provider responses.
- Never accept arbitrary AliExpress URLs or arbitrary API method names from the browser.

### Stage 3 — Product import workflow
- Administrator searches for products.
- Administrator reviews product information, image usage rights, variants, shipping and affiliate eligibility.
- Selected products are normalized and saved to the AS catalogue.
- Imported products remain unpublished until explicitly approved.
- Add synchronization and audit history.

### Stage 4 — Storefront integration
- Add a product-search/import administration interface to the existing Jekyll site.
- Use Firebase Authentication and server-verified administrator authorization.
- Display approved catalogue products.
- Preserve the current static site and existing product content.

## 4. Security requirements

- AliExpress App Secret is stored in Google Cloud Secret Manager.
- Only functions that require a secret are bound to it.
- Firebase web configuration is public configuration, not a secret.
- Browser local storage may hold non-sensitive UI state only; never credentials or authorization claims.
- All administrative endpoints must verify Firebase ID tokens and enforce server-side administrator authorization.
- CORS is an origin policy, not authentication.
- Validate and constrain all request parameters; enforce pagination, query length, quotas and rate limits.
- Do not log secrets, access tokens, signed requests or unnecessary personal information.
- Product images and descriptions must be used in accordance with AliExpress programme terms and applicable rights.

## 5. GitHub Pages and cross-origin requests

The production origin is `https://store.adassa.com.jm`. Local Jekyll development commonly uses `http://localhost:4000`.

Cloud Functions must allow only explicitly approved origins. The current scaffold allows the production origin and those two local development origins. Add another origin only when it is actually used.

## 6. Cost and deployment controls

Cloud Functions deployment may require the Firebase/Google Cloud Blaze billing plan. Review pricing, quotas, budgets and alerts before enabling billing or deploying production resources. Keep maximum instances and API usage constrained. Do not deploy or enable billable resources as part of repository scaffolding.

## 7. Current scaffold

- `firebase.json`: Firebase Functions configuration.
- `functions/package.json`: Node.js 22 function dependencies and scripts.
- `functions/index.js`: minimal public health endpoint only.
- `.firebaserc.example`: project ID template; copy to local `.firebaserc` and set the real project ID locally. Do not commit project-specific local configuration unless deliberately approved.

## 8. Local setup (after Firebase project creation)

1. Install Node.js 22 and Firebase CLI.
2. Copy `.firebaserc.example` to `.firebaserc` and replace the placeholder with the Firebase project ID.
3. Run `npm --prefix functions install`.
4. Run `firebase emulators:start --only functions`.
5. Test the health endpoint locally.
6. Build and test the existing Jekyll site independently.
7. Deploy only after reviewing the Firebase project, billing, region and security configuration.

## 9. Acceptance criteria for the foundation

- Existing GitHub Pages production site remains unchanged.
- Firebase Functions code runs under Node.js 22.
- Health endpoint returns only a generic service status.
- Non-GET requests are rejected.
- Browser requests from the production and approved local origins pass CORS.
- Unapproved browser origins are not granted CORS access.
- No AliExpress credentials or Firebase service-account credentials are committed.
