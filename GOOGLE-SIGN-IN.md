# Sign in with Google

Unfeed can use Google directly. Password accounts and guest reading work independently. Each method opens its own library. Keep using the method you originally chose to return to your saved posts.

## Current deployment

The web client and server configuration are installed at https://unfeed.yaxh.tech. The official button, authorization redirect and canceled return were verified on the production domain. The successful token exchange and library restoration were tested with signed local provider responses. No person was signed in during deployment.

Google lists the external audience as Testing. Its [basic sign-in exception](https://support.google.com/cloud/answer/15549945?hl=en) applies to this client's openid and profile request. Google still requests completed branding before switching the audience to Production. The homepage and domain are registered. The privacy policy and terms fields are blank. Review those with the operator before publishing or adding any API scopes. Billing was not enabled.

## Setup for another deployment

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Select an Unfeed project or create a dedicated one. If prompted, set the app name to Unfeed, choose your support email, select External for a public audience and supply a contact address. Review Google's terms. Use a test account while setting up.
2. Under [Clients](https://console.cloud.google.com/auth/clients), create a **Web application** named **Unfeed Web**. Add this exact **Authorized redirect URI** and save.

       https://unfeed.yaxh.tech/auth/google/callback

   This is a server redirect. No JavaScript origin, API key, Gmail access, Google Drive access or billing setup is needed for this code.
3. Save the client ID and client secret directly in the Unfeed project's **Vercel → Settings → Environment Variables**. Use Production scope. Set the secret as sensitive. Keep the secret out of chat, logs, screenshots, the repository and public browser variables.

   | Server variable | Value |
   | --- | --- |
   | APP_ORIGIN | https://unfeed.yaxh.tech |
   | GOOGLE_CLIENT_ID | Web client ID ending in .apps.googleusercontent.com |
   | GOOGLE_CLIENT_SECRET | Private secret from that same client |

4. Redeploy Production. Visit **Sign in** on the exact domain. The button appears when both variables and the app origin are configured. A new account opens setup. Sign out, then sign in again and check that the same library opens. Before public launch, review the app audience and any branding or verification steps in [Google's console](https://console.cloud.google.com/auth/audience).

For a separate local client use APP_ORIGIN=http://127.0.0.1:3140 and register http://127.0.0.1:3140/auth/google/callback on that client. Restart the local server after configuring its private environment.

## Account behavior

- The app requests openid and profile for identity. It saves the issuer and subject and generates a public alias. It does not store the Google profile, authorization code or Google access token.
- Password, Google and Clerk identities stay separate. The transfer checkbox moves guest data into a newly created account only. Signing into an existing library leaves guest data separate.
- Unfeed checks the configured host and origin at login. Each request uses a browser-bound, provider-specific, single-use state with a ten-minute lifetime. The server validates PKCE, nonce, token signature, issuer, audience and lifetime through openid-client. The session rotates after success.
- The legacy PostgreSQL tables clerk_flows and clerk_accounts store OIDC records for both providers. No new database or migration is required for existing installs.
- Run npm run integration against an isolated database for offline signed exchanges. These tests use local signing keys and stub provider endpoints. Real consent and callback testing requires a configured Google client.

See [Google's server flow](https://developers.google.com/identity/openid-connect/openid-connect) and [official sign-in assets](https://developers.google.com/identity/branding-guidelines). The light web button is shipped unchanged.

## Private feedback

Visit `/feedback/inbox` and choose the owner’s Google account. This uses the same callback as reader login with an independent state, nonce, PKCE challenge and `openid email` scope. Google must verify the exact address in `UNFEED_FEEDBACK_OWNER`. Leave this server-only setting blank to disable access. Never put the address in public client settings. A normal reader login, handle or submission cannot open the inbox. Lock inbox revokes the two-hour review grant without ending a reader session.

Run `scripts/product-feedback.sql` once as the database owner before deployment. It is also included in setup. Guests can submit at `/feedback` from the menu or landing page. The optional handle is verified against the sending session. The form accepts text and one optional screenshot or video, or an attachment alone. Recordings stop after 20 seconds or earlier near the 4 MB upload limit. Unsupported browsers offer file upload. Delete reviewed messages to release capacity. The inbox holds up to 3,000 notes and 64 MB of attachments. No notifications are sent.
