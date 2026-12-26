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
          Unfeed loads the Built with Mindcase badge on every page, including
          this one. Mindcase runs a quick bot check and stores a scrambled
          version of your IP address. The badge saves a browser identifier and
          activity state in local storage to recognize repeat visits.
        </p>
        <p>
          When you build or remix a feed, we signal the start to Mindcase. We
          signal completion when your ranked posts appear. These signals help
          Mindcase count people and runs, including guests. We send no topics,
          account details or post text in those signals.
        </p>
        <h2>Traffic and speed</h2>
        <p>
          We use Vercel Web Analytics to count visits and Speed Insights to
          measure how quickly pages load and respond. We group feeds under one
          screen name and strip query strings and fragments from reported page
          URLs. We skip account, profile and saved pages. We don’t send your
          handle, topics or post text as analytics events.
        </p>
        <h2>Your feed</h2>
        <p>
          A session cookie connects this browser to your saved feeds,
          preferences and activity. Unfeed also keeps drafts and reading
          position in browser storage. Signing in lets you use your saved
          settings across devices.
        </p>
        <p>
          Publishing shares your feed rules and cover. Keep private details out
          of published feeds. Loading thumbnails or following original links
          connects your browser to the source platform.
        </p>
        <h2>Your profile</h2>
        <p>
          Your sign-in handle stays the same when you change your display name.
          Your browser sends only the square crop of a picture you save. Unfeed
          re-encodes it and stores the current photo. Listing your profile makes
          your picture, display name, bio and shared interests visible in People
          and Friends, including to guests in People. Turn listing off to hide
          these details. Your handle and published feeds remain public.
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
          Use Profile to hide yourself from suggestions. Sharing follows is
          optional. Only people who also enable it can see public feeds you both
          follow. Turning it off cancels pending requests and keeps accepted
          friendships.
        </p>
        <p>
          Unfeed stores your visibility settings, requests and friendships. A
          request shares your handle with the recipient. Declining prevents
          another request for seven days. Blocking ends the connection and hides
          both accounts from each other in Friends.
        </p>
        <a href="/?view=Discover">← Back to Unfeed</a>
      </article>
    </main>
  );
}
