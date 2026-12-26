import { Handbook } from "./guides/shell";
export default function Missing() {
  return (
    <Handbook>
      <div className="bookLead">
        <h1>Nothing at this link.</h1>
        <p>
          This page may have moved, or the feed may be private. If it’s yours,
          sign in with the account you used to create it.
        </p>
        <a className="bookAction" href="/?view=Login">
          Sign in
        </a>
      </div>
    </Handbook>
  );
}
