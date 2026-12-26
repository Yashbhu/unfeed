// Ports share a cookie jar. Isolate local test instances from the main reader.
export const sessionCookie = process.env.UNFEED_SESSION_COOKIE || "unfeed";
