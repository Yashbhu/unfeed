import { meta } from "../../lib/indexing";
export const metadata = meta(
  "/privacy",
  "Privacy · Unfeed",
  "Learn how Unfeed handles guest sessions, saved feeds, public links and the Built with Mindcase badge.",
);

export default function Privacy() {
  return (
    <main className="privacyPage">
      <article>
        <a href="/?view=Discover" className="privacyBrand">
          unfeed.
        </a>
        <h1>Privacy</h1>
        <h2>Break the Feed</h2>
        <p>
          Unfeed loads the Built with Mindcase badge across the app, including
          this page and the feedback form. The private feedback inbox blocks it.
          Mindcase runs a quick bot check and stores a scrambled version of your
          IP address. The badge saves a browser identifier and activity state in
          local storage to recognize repeat visits.
        </p>
        <p>
          When you build or remix a feed, we signal the start to Mindcase.
          We signal completion when you see ranked posts or open the feed
          saved with your rules, even if it has no matches yet. An empty
          preview alone doesn’t qualify. These signals include guest builds.
          We send no topics, account details or post text in those signals.
        </p>
        <h2>Scrollmates</h2>
        <p>
          Matchups come from Unfeed’s verified library. Picks stay in the page
          until you reveal your card. Ranking a feed sends the selected topics and a variety setting
          to Unfeed, without your nickname. It does not request a provider
          search. Saving a feed adds the topics you confirm to your private
          library. Signed-in readers can also opt into topic search when saving.
          This can send those topics to search services as described below.
          Anyone with your link can read the included topics, scroll style answers and nickname.
          Invitations may include alternative topics so a friend can play the
          same matchups. Result links include both sets of picks. The cards live
          after the # in the link. Opening a result does not send those topics
          to the server until you open the mix. Revealing your card or building
          a feed from a shared result starts a feed build. We signal completion
          when the ranked posts appear, regardless of which source supplied
          them.
        </p>
        <h2>Traffic and speed</h2>
        <p>
          We use Vercel Web Analytics to count visits and Speed Insights to
          measure how quickly pages load and respond. We group feeds under one
          screen name and strip query strings and fragments from reported page
          URLs. We skip account, profile and saved pages. We don’t send your
          handle, topics or post text as analytics events. Unfeed also counts
          how many guest browsers reach the start page, request their first feed
          and see matching posts. For guests and signed-in readers, we count
          feed builds with and without matches separately. We group these
          events by day using a pseudonymous reader ID. Build counts include
          neither search terms nor feed IDs. We also count daily opens, finishes
          and shares of Daily Picks, copied topic links, and whether someone
          following a link builds a feed with matches.
        </p>
        <h2>Sharing Daily Picks</h2>
        <p>
          Your browser remembers the last set of post IDs and reading position
          for each source filter on this device. Unfeed checks the selected
          posts against the public library. The share link contains only
          the public post IDs you select. Anyone with the link can see those
          posts, and other apps may cache a link preview. Suggested topics
          come from the posts themselves. Your profile and personal feed
          settings are left out.
        </p>
        <h2>Your feed</h2>
        <p>
          A session cookie connects this browser to your saved feeds,
          preferences and activity. Unfeed keeps drafts, your reading position
          and the last applied color palette in browser storage. Your likes and
          bookmarks are private. Signing in lets you use your saved settings
          across devices.
        </p>
        <p>
          Guests browse the shared library. When you sign in and save your feed,
          Unfeed checks that library first. With “Find new posts for my topics”
          enabled, Unfeed can send topic words to Mindcase for selected sources
          with too few matches. This happens on a feed build, an explicit search
          or a manual refresh. Direct search services can fill remaining gaps
          and check for updates as you scroll or refresh. Hacker News
          search uses Algolia. Mastodon looks up hashtags on mastodon.social.
          PeerTube searches use Sepia Search. News searches can send those words
          to Global Voices, Mongabay and NASA. YouTube channel checks use only
          channel IDs. If direct YouTube search is connected, it can receive
          your selected topic words. The shared index also collects public RSS
          and Atom headlines on a schedule, without sending anyone’s topics.
          Typing in Discover only searches the shared index. When signed in, you
          can search connected sources once without saving an interest. With
          topic search enabled, pressing Enter also checks those sources if the
          library has no matching posts. Public results can appear in other
          feeds. For guests, the topic can carry through sign-in as a draft in
          this tab for up to ten minutes. Review and save it to update your
          feed. Collection images from Wikimedia Commons and links to works at
          the Art Institute of Chicago show when we found them. Opening previews
          can connect your browser to the image host. Turn this off before
          saving sensitive topics. Unfeed sends no account identifier, muted
          words or reactions with these searches. A separate scheduled importer
          can use Mindcase for approved public topics. Public posts may be cached for 15 minutes in Redis and
          appear in other feeds. The cache does not include your likes or
          account details.
        </p>
        <p>
          Publishing shares your feed rules and cover. Keep private details out
          of published feeds. Loading thumbnails or following original links
          connects your browser to the source platform.
        </p>
        <h2>Your profile</h2>
        <p>
          New profiles are public by default. Anyone browsing People, including
          guests, can see your handle. Your display name, picture, bio and
          shared interests appear in People and Friends if you add them. Your
          feed preferences and saved posts stay private.
        </p>
        <p>
          To unlist your profile, open <a href="/?view=Profile">Profile</a>,
          turn off Public profile and save. Your handle and published feeds
          remain public. Your handle is unique and separate from your display
          name. You can change both in Profile. Earlier handles stay reserved
          for your account. If you use a password, sign in with your current
          handle. Your browser sends only the square crop of a photo you save.
          Unfeed re-encodes it and stores the current photo.
        </p>
        <h2>Product feedback</h2>
        <p>
          <a href="/feedback">Send feedback</a> with or without a handle. We
          store your note and attachment in a private inbox. Only Unfeed’s owner
          can open it after verifying their email with Google. If you provide
          your signed-in Unfeed handle, we mark it as verified. We use your
          session to prevent spam. Your account ID is not saved with the note.
        </p>
        <p>
          Screen recording starts only after you choose a screen, window or tab.
          The recorder does not request a microphone. Uploaded clips may already
          contain sound or metadata. Review everything before sending. We
          re-encode screenshots and keep video files as uploaded. Unfeed’s owner
          can delete messages and their attachments from the inbox.
        </p>
        <h2>Friends</h2>
        <p>
          When you open Friends, Unfeed suggests people using their published
          feeds and their listed public interests. Your preferred interests and
          the public feeds you follow help rank your own suggestions. Your
          private interests, private feeds, likes and saves are never shown to
          other people.
        </p>
        <p>
          Signed-in readers can search listed profiles by display name or handle
          and send a request even without shared interests. Hide yourself from
          suggestions in Profile to opt out of new friend searches. Sharing
          follows is optional. Only people who also enable it can see public
          feeds you both follow. Turning it off cancels pending requests and
          keeps accepted friendships.
        </p>
        <p>
          Unfeed stores your visibility settings, requests and friendships. A
          request shares your handle with the recipient. Declining prevents
          another request for seven days. Blocking ends the connection and hides
          both accounts from each other in Friends.
        </p>
        <p>
          Accepted friends can chat and make a private Blend. Unfeed stores
          messages, timestamps, unread status, reply and post references and the
          topics you choose to share. Each person’s latest post pick and note
          appear above the feed. Previous notes stay in chat, even if you change
          topics. Messages are not end-to-end encrypted. Only the two friends
          can open their chat and Blend in the app. Blend topics rank posts from
          the shared library. Your personal activity stays private. Removing or
          blocking a friend deletes the chat and Blend for both people. Saved
          posts stay in your own library.
        </p>
        <a href="/?view=Discover">← Back to Unfeed</a>
      </article>
    </main>
  );
}
