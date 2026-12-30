import { readFileSync } from "node:fs";
import { join } from "node:path";
import Explorer from "@/components/Explorer";
import History from "@/components/History";
import { corpus, models, questions } from "@/lib/data";
import type { Trace } from "@/lib/types";

// "Whose legal fine print shaped Claude 2's principles?": the one question
// where retrieval misses, so every stage has something to show.
const FIRST_QUESTION = 16;

export default function Page() {
  const first = JSON.parse(
    readFileSync(join(process.cwd(), `public/traces/${FIRST_QUESTION}.json`), "utf8"),
  ) as Trace;
  const answerable = questions.filter((q) => q.hit !== null);
  const hits = answerable.filter((q) => q.hit).length;
  const correct = answerable.filter((q) => q.correct["nova-micro"]).length;

  return (
    <>
      <header className="masthead">
        <h1>RAG from Scratch, Measured</h1>
        <p>
          A question-answering app over {corpus.articles.length} Wikipedia articles about AI,
          built without a RAG framework. It retrieves the evidence for {hits} of{" "}
          {answerable.length} answerable test questions and gets {correct} right. Pick any
          question to see how.
        </p>
      </header>
      <main>
        <Explorer questions={questions} models={models} corpus={corpus} first={first} />
        <History />
      </main>
      <footer>
        <p>
          The scores and replies are recorded from real runs. Replies were graded by an AI
          assistant (Claude) and have not been checked by hand.
        </p>
        <p>
          <a href="https://github.com/colinpmaloney/RAG">Source code and full write-up</a>.
          Passages are from English Wikipedia, licensed{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
        </p>
      </footer>
    </>
  );
}
