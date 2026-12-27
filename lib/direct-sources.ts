import { federation } from "./platforms";

// Shared by the SQL admission policy and the network dispatcher. Entries are
// trusted build-time constants. Credential checks happen only on the server.
export const publicLookups = [
  ...federation,
  "Medium",
  "Wikimedia Commons",
  "News",
  "Hacker News",
  "Art Institute of Chicago",
  "GitHub",
] as const;
export const topicProviders = [
  "Instagram",
  "Pinterest",
  "YouTube",
  "Threads",
  ...publicLookups,
] as const;
export type TopicProvider = (typeof topicProviders)[number];
