# Friends

Open the two-person icon in the top bar. Signed-in readers automatically get up to five real suggestions. Scrolling to the end or pressing **Show more** fetches the next five. Select a name to see the reasons and open shared feeds. Adding someone sends a request. Acceptance is always manual.

## Ranking

- **Top picks** gives four points per shared public feed ID and one per distinct shared topic, up to twelve topic points. This is a deterministic sort order, not a probability of friendship.
- **Algorithms** sorts by the number of shared public feeds. You can find the creator of a public feed you follow. Two readers who have enabled mutual follows can also match through that feed. A fork has its own ID.
- **Interests** sorts by the number of common topics. The viewer contributes preferred topics (unless paused), listed interests and topics in the public algorithms they follow or publish. Other people contribute only listed public interests and topics in their own published algorithms. Matching ignores case and repeated whitespace. Repeated topics count once.

Ties use the handle in PostgreSQL C collation. The server ranks before paging with a score and handle cursor, queries one extra row to detect more results and sends up to four linked titles and six matching topics per person. A match can appear in both filtered lists but only once per list. Current friends and requests are separate. No filler profiles or external APIs are used.

## Privacy

No change to public visibility is required to browse suggestions. To stop being suggested to others, enable **Hide me from friend suggestions** in Profile. This does not unpublish feeds. The **Friend settings** control governs optional sharing of mutual follows. Both participants must opt into that feature before follows can be compared. Disabling sharing cancels outstanding requests and retains friendships.

Requests are rechecked on the server. A request reveals the sender’s handle. Its recipient gets their own view of the overlap, so private interests and unshared follows are never exposed. Declining suppresses a pair for seven days. A block ends the connection and removes both directions from suggestions. No private feeds, saved posts, likes or browsing history participate.

## Checks

New password, Google and Clerk accounts start listed in People. The account creation transaction sets the default once and preserves an explicit choice when importing a guest library. Existing accounts keep their visibility. Turn off **Public profile** in Profile and save to unlist. Only explicitly shared interests appear on a profile. The profile card lives in profile_cards. People and Friends show listed names, bios and avatars alongside stable handles. Unlisting hides these details on subsequent reads. Blocked accounts cannot retrieve the card as each other. Public listings remain accessible to guests. Existing installations must apply the additive profile migration before switching builds. Fresh installations use the regular schema setup. The server retains the cap of 100 active requests and friendships per person.

Run `npm test` offline. Use `npm run integration` with a local test database for database tests, including `tests/friends.test.ts` and `tests/recommendations.test.ts`. Test the browser flow in isolated sessions, keeping test profiles off production.

## Changing your handle

In Profile, edit **Handle**, then choose **Save profile**. Handles use 3–24 letters, numbers or underscores. Case does not distinguish accounts. Display names can repeat. Taken names show up to three available alternatives. Password sign-in uses the new handle. Google and Clerk keep their original sign-in methods. Saved posts, published feeds, follows, blocks and friendships stay with the same account.

The database reserves previous handles for the same account. The initial handle remains the key for browser drafts and reading positions. The directory and public feed credits use the current handle. To resolve a historical report about an old handle, look up the account in account_handles before moderating its current handle.

On existing databases, apply the handles sections of scripts/schema.sql and scripts/grants.sql together in one transaction before switching web versions. The first section maps existing accounts and installs the claim trigger. The second grants the web role access to read and insert claims and update the handle column. The integration test in tests/handle.test.ts covers competing saves, stale edits, old names, login and feed credit.
