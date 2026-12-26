import { clientOptions } from "./oidc";

export function options() {
  const { CLERK_ISSUER, CLERK_CLIENT_ID, CLERK_CLIENT_SECRET } = process.env;
  return clientOptions(
    "clerk",
    CLERK_ISSUER,
    CLERK_CLIENT_ID,
    CLERK_CLIENT_SECRET,
  );
}
