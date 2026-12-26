import { ArrowUpRight, ArrowRight } from "lucide-react";
import { Inbox, Sorter, Printout } from "../illustrations";
import { guides, type Guide } from "../../lib/guides";
export function Sketch({ guide }: { guide: Guide }) {
  const Art = { build: Inbox, rank: Sorter, remix: Printout }[guide.art];
  return (
    <svg className="bookArt" viewBox="0 0 320 210" aria-hidden="true">
      <Art />
    </svg>
  );
}
export function Handbook({
  children,
  article = false,
}: {
  children: React.ReactNode;
  article?: boolean;
}) {
  return (
    <main className="guideBook">
      <nav className="bookTop" aria-label="Main">
        <a href="/?view=Discover" className="bookMark">
          unfeed.<span>✳</span>
        </a>
        {article && <a href="/guides">All guides</a>}
        <a href="/?view=Explore">
          Browse feeds <ArrowUpRight aria-hidden />
        </a>
      </nav>
      {children}
      <footer>
        <a href="/?view=Discover#start">
          Build a feed <ArrowRight aria-hidden />
        </a>
        <a href="/?view=Discover#questions">FAQs</a>
        <a href="/privacy">Privacy</a>
      </footer>
    </main>
  );
}
export function Contents({ except }: { except?: Guide }) {
  return (
    <div className="guideList">
      {guides
        .filter((g) => g !== except)
        .map((g) => (
          <a href={"/guides/" + g.slug} key={g.slug}>
            <Sketch guide={g} />
            <div>
              <h2>{g.label}</h2>
              <p>{g.intro}</p>
            </div>
            <ArrowUpRight aria-hidden />
          </a>
        ))}
    </div>
  );
}
