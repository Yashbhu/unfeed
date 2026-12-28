# Friends

Sign in and open the two-person icon or choose **Friends & chats** in Menu. **Find** accepts a display name or @handle. Search starts at two characters and returns up to twelve people, with exact handles first. Public profiles can receive requests without shared topics. Hiding from suggestions excludes a profile from new searches and requests. Existing contacts and requests can still be found by handle. When there are no ranked matches, the panel shows available public profiles separately.

Signed-in readers automatically get up to five ranked suggestions. Scrolling to the end or pressing **Show more** fetches the next five. Select a name to see the reasons and open shared feeds. Adding someone sends a request. Acceptance is always manual.

## Ranking

- **Top picks** gives four points per shared public feed ID and one per distinct shared topic, up to twelve topic points. This is a deterministic sort order, not a probability of friendship.
- **Algorithms** sorts by the number of shared public feeds. You can find the creator of a public feed you follow. Two readers who have enabled mutual follows can also match through that feed. A fork has its own ID.
- **Interests** sorts by the number of common topics. The viewer contributes preferred topics (unless paused), listed interests and topics in the public algorithms they follow or publish. Other people contribute only listed public interests and topics in their own published algorithms. Matching ignores case and repeated whitespace. Repeated topics count once.

Ties use the handle in PostgreSQL C collation. The server ranks before paging with a score and handle cursor, queries one extra row to detect more results and sends up to four linked titles and six matching topics per person. A match can appear in both filtered lists but only once per list. Current friends and requests are separate. No filler profiles or external APIs are used.

## Privacy

No change to public visibility is required to browse suggestions. To stop being suggested to others, enable **Hide me from friend suggestions** in Profile. This does not unpublish feeds. The **Friend settings** control governs optional sharing of mutual follows. Both participants must opt into that feature before follows can be compared. Disabling sharing cancels outstanding requests and retains friendships.

Requests are rechecked on the server. A request reveals the sender’s handle. Its recipient gets their own view of the overlap, so private interests and unshared follows are never exposed. Declining suppresses a pair for seven days. A block ends the connection and removes both directions from suggestions. No private feeds, saved posts, likes or browsing history participate.

## Chats and private blends

After acceptance, open **Chats** and pick a friend. Text messages have a 1,200-character limit. Chat reads the newest 40 events and loads earlier pages on demand. The visible conversation periodically checks for new events. The navbar count includes pending requests and unread messages, including shared topic edits. PostgreSQL stores the messages without end-to-end encryption. Client-generated nonces prevent duplicate sends on retry.

**Start blend** lets either friend add up to four topics and an optional 280-character note. Each person edits only their own list. The server interleaves both lists and deduplicates terms before applying the regular reader ranking. Personal filters and reactions can produce different post orders. Expand **Why?** to see whose topics matched a post. Clearing both lists removes the feed. The feed is private, uses the local corpus and cannot be published or remixed.

**Tune blend** sits next to the feed on desktop. On small screens or when Studio hides the rail, use **Tune** above the posts. Add or remove topics and adjust the five sliders. Each slider runs from 0 to 100 independently. Keep at least one above zero. **Save changes** applies the new ranking in Ranked order. Cancel discards edits. Reset restores the default weights.

Ranking belongs to each reader within each friendship. The server selects only the signed-in reader’s weights. Saving just the sliders creates no message or unread notification. A combined edit shares only the topic change and optional note. Deleting the friendship also deletes its saved weights.

**Chat** opens a side panel on desktop and a bottom sheet on phones. Use **Full screen** to expand it. **Exit full screen** or Escape restores the panel without losing your draft or attachment. **Tune** in the header switches to the same controls. Drafts in the reader survive closing chat and resizing. Leaving the feed or reloading discards unsent text. Open chat checks for new messages every seven seconds while visible.

The paper plane beside a post opens **Send pick**. Add a note and send it to put your recommendation under **Picks** above the posts. Each friend gets one space. Older picks and notes stay in chat. **Reply** quotes a message from the same room, including a pick you open from the feed. Post previews come from verified library records, with isolated samples labeled explicitly. Removed posts lose their links on the next history read. Sending a pick has no effect on personal likes or bookmarks.

Topic events store a count and any note the author chose to send. The conversation shows the current topics on each person's latest event. It never archives withdrawn terms separately. Notes are ordinary chat messages and may still mention those terms.

Removing or blocking a friend deletes that friendship’s messages and blend through a cascading foreign key. Reconnecting creates a fresh room. Each operation checks the current friendship, moderation state and blocks. An invitation alone never grants access.

## Installation

For existing databases, run [scripts/migrate-blend.sql](scripts/migrate-blend.sql) as the database owner before deploying the web build. This adds room metadata and message storage, including a unique identifier for each existing relationship. During a rolling update the reader stays available without the new tables. Restart the web process after migration so its capability check picks up chat support. Fresh installs use setup and grants as usual.

Run the migration even if basic messaging already works. The additive migration adds nullable `sender_weights` and `recipient_weights` arrays on friend_links, along with `post_id`, `reply_to`, `topic_count` and a partial index for recent picks on friend_messages. Existing blends start with the usual feed weights. No new service or provider key is required. The reader capability check gates Friends until these columns exist.

Run `tests/conversation.test.ts` alongside the existing Friends and recommendations suites. With two signed-in browser sessions, start a blend, share a post, reply from the other session and edit topics. Confirm the first session updates, both recommendations survive reload and the phone composer keeps its draft across rotation.

## Checks

New password, Google and Clerk accounts start listed in People. The account creation transaction sets the default once and preserves an explicit choice when importing a guest library. Existing accounts keep their visibility. Turn off **Public profile** in Profile and save to unlist. Only explicitly shared interests appear on a profile. The profile card lives in profile_cards. People and Friends show listed names, bios and avatars alongside stable handles. Unlisting hides these details on subsequent reads. Blocked accounts cannot retrieve the card as each other. Public listings remain accessible to guests. Existing installations must apply the additive profile migration before switching builds. Fresh installations use the regular schema setup. The server retains the cap of 100 active requests and friendships per person.

Run `npm test` offline. Use `npm run integration` with a local test database for database tests, including `tests/friends.test.ts` and `tests/recommendations.test.ts`. Test the browser flow in isolated sessions, keeping test profiles off production.

## Changing your handle

In Profile, edit **Handle**, then choose **Save profile**. Handles use 3–24 letters, numbers or underscores. Case does not distinguish accounts. Display names can repeat. Taken names show up to three available alternatives. Password sign-in uses the new handle. Google and Clerk keep their original sign-in methods. Saved posts, published feeds, follows, blocks and friendships stay with the same account.

The database reserves previous handles for the same account. The initial handle remains the key for browser drafts and reading positions. The directory and public feed credits use the current handle. To resolve a historical report about an old handle, look up the account in account_handles before moderating its current handle.

On existing databases, apply the handles sections of scripts/schema.sql and scripts/grants.sql together in one transaction before switching web versions. The first section maps existing accounts and installs the claim trigger. The second grants the web role access to read and insert claims and update the handle column. The integration test in tests/handle.test.ts covers competing saves, stale edits, old names, login and feed credit.
