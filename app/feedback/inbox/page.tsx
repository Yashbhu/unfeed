import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { sessionCookie } from "../../../lib/session-cookie";
import {
  reviewDigest,
  reviewCookie,
  reviewExpiry,
  inboxOwner,
} from "../../../lib/inbox";
import { OwnerLogin, SignOut } from "./access";
import { googleOptions, forHost } from "../../../lib/oidc";
import { reviewNotes } from "../../../lib/feedback";
import { DeleteNote } from "./remove";
import "../feedback.css";
export const metadata = {
  title: "Feedback inbox · Unfeed",
  robots: { index: false, follow: false },
};
export default async function Inbox({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; denied?: string }>;
}) {
  const jar = await cookies();
  const token = reviewDigest(
    jar.get(sessionCookie)?.value,
    jar.get(reviewCookie)?.value,
  );
  const expires = await reviewExpiry(token);
  if (!token || !expires)
    return (
      <OwnerLogin
        enabled={
          !!inboxOwner() &&
          !!forHost(googleOptions(), (await headers()).get("host"))
        }
        denied={!!(await searchParams).denied}
      />
    );
  const page = Number((await searchParams).page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 150) notFound();
  const notes = await reviewNotes(token, page - 1);
  return (
    <main className="fbPage fbInbox">
      <header className="fbTop">
        <a href="/" className="fbBrand">
          unfeed.
        </a>
        <div>
          <a href="/feedback">Feedback form</a>
          <SignOut expires={expires} />
        </div>
      </header>
      <div>
        <h1>Feedback inbox</h1>
        {!notes.length && (
          <p>{page === 1 ? "No feedback yet." : "No more messages."}</p>
        )}
        {notes.slice(0, 20).map((note) => {
          const file = "/api/feedback?id=" + note.id;
          return (
            <article className="fbPaper" key={note.id}>
              <div className="fbTop">
                <strong>
                  {note.category === "issue"
                    ? "Problem"
                    : note.category === "idea"
                      ? "Idea"
                      : "Other"}
                </strong>
                <small>
                  {note.created.toISOString().slice(0, 16).replace("T", " ")}{" "}
                  UTC
                </small>
              </div>
              <p>
                {note.contact ? "@" + note.contact : "No handle"}
                {note.contact && (
                  <small>
                    {" "}
                    ·{" "}
                    {note.verified
                      ? "Verified on Unfeed"
                      : "Provided by sender"}
                  </small>
                )}
              </p>
              {note.message && <p dir="auto">{note.message}</p>}
              {note.media_type &&
                (note.media_type.startsWith("image/") ? (
                  <a href={file} rel="noreferrer" target="_blank">
                    <img src={file} alt="Submitted screenshot" loading="lazy" />
                  </a>
                ) : (
                  <video playsInline src={file} controls preload="none" />
                ))}
              <DeleteNote id={note.id} />
            </article>
          );
        })}
        <nav>
          {page > 1 && <a href={"?page=" + (page - 1)}>Newer</a>}
          {notes.length > 20 && <a href={"?page=" + (page + 1)}>Older</a>}
        </nav>
      </div>
    </main>
  );
}
