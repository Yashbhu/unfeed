import { issueReview, inboxState, inboxOwner } from "./inbox";
import * as oidc from "openid-client";
import { db } from "./db";
import { personId } from "./person";
import { providerSession, identity, throttle } from "./account";

export function clientOptions(
  provider: "clerk" | "google",
  issuerUrl?: string,
  client?: string,
  secret?: string,
) {
  const { APP_ORIGIN } = process.env;
  if (!issuerUrl || !client?.trim() || !secret?.trim() || !APP_ORIGIN) return;
  try {
    const issuer = new URL(issuerUrl),
      app = new URL(APP_ORIGIN);
    if (
      issuer.protocol !== "https:" ||
      issuer.href !== issuer.origin + "/" ||
      app.href !== app.origin + "/" ||
      !(
        app.protocol === "https:" ||
        (app.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(app.hostname))
      )
    )
      return;
    return {
      issuer,
      provider,
      client: client.trim(),
      secret: secret.trim(),
      origin: app.origin,
      redirect: app.origin + "/auth/" + provider + "/callback",
    };
  } catch {
    return;
  }
}
export function googleOptions() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  if (!GOOGLE_CLIENT_ID?.trim().endsWith(".apps.googleusercontent.com")) return;
  return clientOptions(
    "google",
    "https://accounts.google.com",
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
  );
}
export type Setup = NonNullable<ReturnType<typeof clientOptions>>;
export function forHost(c: Setup | undefined, host: string | null) {
  return c && host === new URL(c.origin).host ? c : undefined;
}
// Keep the existing identity and flow tables. Bind each state to its exact
// provider, OAuth client and callback, even when a second tab starts a login.
function flowKey(c: Setup, state: string) {
  return personId(
    JSON.stringify([c.issuer.origin, c.client, c.redirect, state]),
  );
}

async function discover(c: Setup) {
  return oidc.discovery(
    c.issuer,
    c.client,
    {},
    c.provider === "google"
      ? oidc.ClientSecretPost(c.secret)
      : oidc.ClientSecretBasic(c.secret),
    {
      algorithm: c.provider === "google" ? "oidc" : "oauth2",
      timeout: 6,
      execute: [oidc.enableNonRepudiationChecks],
    },
  );
}
export async function begin(
  c: Setup,
  token: string,
  adopt: boolean,
  inbox = false,
) {
  const browser = personId(token);
  if (inbox && (c.provider !== "google" || !inboxOwner()))
    throw Error("Inbox unavailable");
  if (!inbox && (await identity(token)) !== browser)
    throw Error("Already signed in");
  await throttle(c.provider + ":" + browser, 8);
  await throttle(c.provider + ":all", 150);
  const config = await discover(c);
  const verifier = oidc.randomPKCECodeVerifier(),
    state = (inbox ? "inbox." : "") + oidc.randomState(),
    nonce = oidc.randomNonce();
  const url = oidc.buildAuthorizationUrl(config, {
    response_type: "code",
    ...(inbox ? { prompt: "select_account" } : {}),
    scope: inbox
      ? "openid email"
      : c.provider === "google"
        ? "openid profile"
        : "openid",
    redirect_uri: c.redirect,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  await db.query("delete from clerk_flows where expires<=now()");
  await db.query(
    "insert into clerk_flows values($1,$2,$3,$4,$5,now()+interval '10 minutes')",
    [flowKey(c, state), browser, verifier, nonce, adopt],
  );
  return url;
}
export async function complete(
  c: Setup,
  token: string,
  params: URLSearchParams,
) {
  const state = params.get("state");
  if (!state || state.length > 256 || params.getAll("state").length !== 1)
    throw Error("Invalid state");
  const {
    rows: [flow],
  } = await db.query(
    "delete from clerk_flows where state_hash=$1 and browser_hash=$2 and expires>now() returning verifier,nonce,adopt",
    [flowKey(c, state), personId(token)],
  );
  if (
    !flow ||
    params.has("error") ||
    params.getAll("code").length !== 1 ||
    !params.get("code") ||
    params.get("code")!.length > 4096
  )
    throw Error("Invalid flow");
  const config = await discover(c);
  const url = new URL(c.redirect);
  url.search = params.toString();
  const tokens = await oidc.authorizationCodeGrant(config, url, {
    expectedState: state,
    expectedNonce: flow.nonce,
    pkceCodeVerifier: flow.verifier,
  });
  const claims = tokens.claims();
  if (
    typeof claims?.sub !== "string" ||
    !claims.sub ||
    claims.sub.length > 256 ||
    (claims.azp !== undefined && claims.azp !== c.client)
  )
    throw Error("Missing subject");
  if (inboxState(state)) {
    if (c.provider !== "google") throw Error("Inbox unavailable");
    return {
      next: token,
      created: false,
      inbox: await issueReview(token, claims),
    };
  }
  return providerSession(token, claims.iss, claims.sub, flow.adopt);
}
