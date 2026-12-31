import Link from "next/link";
import BuildWithIt from "@/components/BuildWithIt";
import Explorer from "@/components/Explorer";
import History from "@/components/History";
import { corpus, models, questions } from "@/lib/data";
import { readTrace } from "@/lib/readTrace";

// Where Sora's name comes from. Keyword search ranks the evidence 177th and
// fusion 18th, then the reranker lifts it to 1st, so every stage matters.
const FIRST_QUESTION = 38;

export default function Page() {
  const first = readTrace(FIRST_QUESTION);
  const answerable = questions.filter((q) => q.hit !== null);
  const hits = answerable.filter((q) => q.hit).length;
  const correct = answerable.filter((q) => q.correct["nova-micro"]).length;

  const unanswerable = questions.filter((q) => q.hit === null);
  const refused = unanswerable.filter((q) => q.correct["nova-micro"]).length;

  return (
    <>
      <header className="masthead">
        <div>
          <Link className="back" href="/">← Simple version</Link>
          <h1>RAG from Scratch, Measured</h1>
        </div>
        <p>
          I built a question-answering app over {corpus.articles.length} Wikipedia articles
          without a RAG framework, then tested every stage. Follow a question from search to
          answer.
        </p>
        <dl>
          <div><dd>{hits} of {answerable.length}</dd><dt>times the evidence was found</dt></div>
          <div><dd>{correct} of {answerable.length}</dd><dt>questions answered correctly</dt></div>
          <div><dd>{refused} of {unanswerable.length}</dd><dt>unanswerable questions refused</dt></div>
          <div><dd>$0.04</dd><dt>model cost per 1,000 questions</dt></div>
        </dl>
      </header>
      <main>
        <Explorer questions={questions} models={models} corpus={corpus} first={first} />
        <History />
        <BuildWithIt articles={corpus.articles} />
      </main>
      <footer>
        <p>
          The scores and replies are recorded from real runs. Replies were graded by an AI
          assistant (Claude) and have not been checked by hand.
        </p>
        <p>
          Built by <a href="https://resume-site-peach-eight.vercel.app">Colin Maloney</a>.{" "}
          <a href="https://github.com/colinpmaloney/RAG">Source code and full write-up</a>.
          Passages are from English Wikipedia, licensed{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
        </p>
      </footer>
    </>
  );
}
