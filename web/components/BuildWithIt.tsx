const REPO = "https://github.com/colinpmaloney/RAG";
const CORPUS = "corpus/corpus_beyond_july_2024.txt";

const wikipedia = (title: string) =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;

export default function BuildWithIt({ articles }: { articles: string[] }) {
  return (
    <section className="build" id="corpus">
      <div>
        <h2>Build with the same text</h2>
        <p>
          The corpus is one plain-text file of {articles.length} English Wikipedia articles, about
          500 KB, with a line of <code>=====</code> between articles.
        </p>
        <p className="links">
          <a className="primary" href={`${REPO}/raw/main/${CORPUS}`}>Get the corpus</a>
          <a href={`${REPO}/blob/main/corpus/corpus_build.py`}>Script that builds it</a>
        </p>
      </div>
      <div>
        <h3>You may share and adapt it, even commercially, if you</h3>
        <ul>
          <li>credit Wikipedia&apos;s contributors and link to the articles</li>
          <li>
            link to the{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0 license</a> and
            say what you changed
          </li>
          <li>release any adapted version of the text under the same license</li>
        </ul>
        <p>
          Changed here: the articles were downloaded as plain text, without images, tables or
          references, and joined into one file.
        </p>
        <details>
          <summary>The {articles.length} source articles</summary>
          <ul className="sources">
            {articles.map((title) => (
              <li key={title}><a href={wikipedia(title)}>{title}</a></li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
