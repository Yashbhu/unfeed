# From a topic to a shared feed

## Release checklist
- [x] Explain the cross-platform benefit before the first input. Keep one-tap topic previews, the topic field and guest access.
- [x] Reuse Home’s ranked window. Within the first 20, prefer standalone posts, recent publication dates, fresh selections, and a mix of creators and platforms. If the library is small, allow repeats before shortening the edition.
- [x] Restore the last opened edition per device, viewer and source filter. Avoid its posts for up to a week when alternatives exist. Never restore IDs outside the current feed. A paused reader creates no edition storage.
- [x] Let readers review up to five picks, remove posts and send a link through native sharing or copy. The recipient can open originals or make a version with editable topics. Never apply a visitor’s topics just because they open a link.
- [x] Count activity through Unfeed’s existing pseudonymous daily metrics. Keep the contest badge separate. No new paid provider calls.
- [x] Test pick order, prior-day fallback, verified public posts, takedowns, guest links, refresh, mobile width, keyboard-accessible links, and dark mode.
- [ ] Compare first-feed matches, shares, new readers arriving via picks and next-day returns after two complete days of real traffic.

## Architecture

Use ordered public IDs in /picks links. The API preview, guest page and social preview resolve the same bounded list in PostgreSQL. Each read checks source receipts and removals. No feed IDs, authoring user, private topics, invites table or image proxy. Public links are forwardable and have no owner revocation control. Removed content falls out of the page. Third-party previews may be cached. A recipient’s suggested topics are inferred from the public posts. When none are clear the recipient starts with an empty topic picker.

## Measurement

Set UNFEED_ANALYTICS=on in the server environment and run scripts/metrics.sql with a read-capable connection. Event writes have their own rate limit. Data is grouped by UTC day and browser or account, so cross-device visits, midnight and switching from guest to account can affect the figures. Share reports count a successful clipboard write or native share handoff. Neither guarantees delivery. Opens require a visible picks page. A match requires a submitted Home build with matching posts. Daily counts do not identify a sender or link individual readers. No past traffic can be recovered from a previously empty metrics table.

Use guest matches divided by guest landings for first-feed conversion. For recipients use those who got matches divided by readers who opened shared picks. Count returns only after a complete next UTC day. Keep acquisition volume, account signups and Mindcase’s verified user count separate.
