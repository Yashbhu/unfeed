import { start } from "../handlers";
import { googleOptions } from "../../../lib/oidc";

export const POST = start(googleOptions);
