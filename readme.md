# RAG from Scratch, Measured

A question-answering app over 25 Wikipedia articles about AI, built without a RAG framework to learn how each stage works. Every change to it is measured with an evaluation set.

Built by [Colin Maloney](https://resume-site-peach-eight.vercel.app).

**Current results** on 56 answerable and 11 unanswerable questions:

| Measure | Result |
|---|---|
| Retrieval hit rate@5 | 55/56 (98%) |
| Retrieval MRR | 0.87 |
| Correct answers (Amazon Nova Micro) | 51/56 (91%) |
| Faithful answers | 51/54 (94%) |
| Unanswerable questions refused | 11/11 |
| Model cost per 1,000 questions | about $0.04 |

Answers were graded by an AI assistant (Claude) and have not been checked by hand.

[`web/`](web/) has a Next.js site that replays every test question through the pipeline, stage by stage.

## How It Works

```mermaid
flowchart LR
    Q[Question] --> S[Embedding search]
    Q --> K[BM25 keyword search]
    S --> F[Reciprocal rank fusion<br/>top 20]
    K --> F
    F --> R[Cross-encoder reranker<br/>top 5]
    R --> L[LLM on Bedrock]
    L -->|not in the corpus| W[wikipedia_search tool]
    W --> L
    L --> A[Answer]
```

- **Chunking:** the corpus is split into 650 chunks of at most 256 tokens. A chunk without its topic heading has one added.
- **Hybrid search:** `BAAI/bge-small-en-v1.5` embeddings and a BM25 index each rank every chunk. Reciprocal rank fusion merges the rankings by position, because their scores are on different scales.
- **Reranking:** `cross-encoder/ms-marco-MiniLM-L-6-v2` reads the question and each of the 20 shortlisted chunks together and keeps the best 5.
- **Generation:** Amazon Nova Micro, streamed through the Bedrock Converse API. IBM's `granite4.2:3b` can be run locally through MLX-LM instead.
- **Agent loop:** when the chunks lack an answer, the model can search Wikipedia. The article is chunked and ranked the same way as the corpus, with up to 3 rounds of tool calls per question.

Retrieval, reranking and keyword search run on the local machine.

## Setup

```bash
pip install -r requirements.txt
```

Nova Micro needs AWS credentials with access to Bedrock in `us-east-1`. The app uses the standard AWS credential chain. To choose a profile, put it in a `.env.local` file in the project root, which git ignores:

```
AWS_PROFILE=your-profile
```

Then run the app from the project root:

```bash
python src/main.py
```

Type a question, or `/tokens` to see the context size, `/clear` to start over, and `x` to quit.

Without AWS credentials, the app runs the local Granite model (Apple silicon only) with no web search. To force either one, set `LLM_PROVIDER` in `src/constants.py` to `"bedrock"` or `"local"`. Variables already set in your shell override `.env.local`.

## Evaluation

Retrieval and answers are scored separately, so a wrong answer can be traced to the stage that caused it.

### Test set

`eval/test_set.json` has 67 cases: 29 single-fact, 22 reworded (the question avoids the article's wording), 5 multi-chunk and 11 unanswerable. Each answerable case has a reference answer and, in `source_quotes`, the facts it needs with every wording of them found in the corpus.

Quotes are used instead of chunk IDs, so the test set stays valid when the chunking changes.

### Metrics

| Metric | A question counts when |
|---|---|
| Hit rate@5 | the top 5 chunks contain every required fact |
| MRR | scored as 1 / rank of the chunk that completes the facts |
| Correct | the reply agrees with the reference answer, or refuses an unanswerable question |
| Faithful | the retrieved chunks support everything the reply says |

### Progress

| Setup | Hit rate | MRR | Correct, Granite | Correct, Nova Micro |
|---|---|---|---|---|
| Embeddings only, K=10 | 51/56 | 0.76 | 29/56 | not run |
| Added the reranker, K=5 | 54/56 | 0.88 | 38/56 | 50/56 |
| Added keyword search | 55/56 | 0.87 | 37/56 | 51/56 |
| Fixed a typo in the system prompt | 55/56 | 0.87 | 38/56 | 51/56 |

### What I learned

- **Dilution:** a large chunk covers many topics in one embedding, so one relevant sentence barely registers. A 473-token chunk ranked 11th for a question that its key sentence alone would have ranked 1st.
- **Smaller chunks have their own cost:** they carry less context. At K=5, going from 512 to 256 tokens raised MRR from 0.72 to 0.75 but lost a net one hit, and multi-chunk questions fell from 3/5 to 2/5.
- **Reranking helped most:** it found three more answers than K=10 without it, while sending half as much text.
- **A better score can hide losses:** keyword search added one retrieval hit. With Granite, correct answers then went from 38 to 37: one question was fixed and two broke. Comparing question by question shows what a total hides. Nova Micro stayed at 51 when the prompt typo was fixed, but one question was gained and another lost.
- **The model matters as much as retrieval:** with the same chunks, Granite answered 38 and Nova Micro 51. Hit rate and MRR cannot move, because both are measured before the model is called.
- **A refusal check needs care:** models often say they cannot find an answer and then explain why. An exact match on the sentence counted only 7 of Nova Micro's 11 refusals, so the script now checks how the reply opens.

### Retrieval by chunking and K

| Chunking | Chunks | K | Hit rate | MRR | Tokens sent per question |
|---|---|---|---|---|---|
| Top-level headings only | 159 | 5 | 51/56 | 0.71 | not measured |
| 512-token limit | 331 | 5 | 49/56 | 0.70 | not measured |
| 512, with missing headings added | 350 | 5 | 49/56 | 0.72 | about 1,700 |
| 512, with missing headings added | 350 | 10 | 53/56 | 0.73 | about 3,500 |
| 256, with missing headings added | 650 | 5 | 48/56 | 0.75 | about 1,000 |
| 256, with missing headings added | 650 | 10 | 51/56 | 0.76 | about 2,000 |
| 256, reranked from 20 | 650 | 5 | 54/56 | 0.88 | about 1,000 |
| **256, hybrid search, reranked (current)** | **650** | **5** | **55/56** | **0.87** | **about 1,000** |

Current setup by question type:

| Question type | Hit rate@5 | MRR | Correct, Nova Micro |
|---|---|---|---|
| Single fact | 29/29 | 0.98 | 28/29 |
| Reworded | 21/22 | 0.84 | 20/22 |
| Multi-chunk | 5/5 | 0.37 | 3/5 |

### Where it still fails

| Question | What goes wrong | Stage |
|---|---|---|
| Whose legal fine print shaped Claude 2's principles? | The article says "terms of service", and that chunk is not retrieved | Retrieval |
| When was o3 to be retired from ChatGPT? | Refuses with the evidence in hand | Generation |
| At what rate does Gemini sample sound? | Refuses with the evidence in hand | Generation |
| Which came first, the EU AI Act or Llama 3? | Picks the wrong one, against its own dates | Generation |
| Which was bigger, Cursor's price or the Chrome bid? | Picks the wrong one, against its own figures | Generation |

### Model comparison

The same retrieved chunks and system prompt, temperature 0, one run each. Costs are `us-east-1` list prices applied to measured token counts. Faithfulness was graded for Nova Micro only.

| | Granite 4.2 3B (local) | Nova Micro | Nova 2 Lite | Claude Haiku 4.5 |
|---|---|---|---|---|
| Single fact | 22/29 | 28/29 | 29/29 | 29/29 |
| Reworded | 15/22 | 20/22 | 20/22 | 20/22 |
| Multi-chunk | 1/5 | 3/5 | 2/5 | 5/5 |
| **Correct** | **38/56** | **51/56** | **51/56** | **54/56** |
| Unanswerable refused | 11/11 | 11/11 | 11/11 | 11/11 |
| Cost per 1,000 questions | free | $0.04 | $0.46 | $1.65 |

Nova Micro is the default: it matches Nova 2 Lite at about a tenth of the cost, and is within three answers of Haiku 4.5 at about a fortieth. Differences of one to three answers are too small to rank the three Bedrock models.

### Run the evals

```bash
python eval/retrieval_eval.py
```

```bash
python eval/answer_eval.py
```

```bash
python eval/compare_models.py
```

The first runs locally. The second saves replies to `eval/answers.json`, and the third saves each model's replies to `eval/comparison/`. Both call Bedrock. Grades are made separately and saved in `eval/grades.json` and `eval/comparison/grades.json`, so they need redoing after a new run. To see which chunks one question retrieves, open `eval/eval.ipynb`.

## Limitations

- The grades have not been checked by a person.
- The retriever hits 55 of 56 questions, so the test set can no longer show much improvement.
- Five multi-chunk questions are too few to compare setups on that type.
- Replies vary between runs, even at temperature 0.
- Nova Micro sometimes adds facts from its own training, despite being told to use only the context. A test question about the Eiffel Tower got an outdated height this way.
- Follow-up questions are searched as typed, so "Who created it?" loses what "it" refers to.
- The evals turn web search off, so the agent loop has only been tried by hand.

## Next Steps

- Check the grades by hand, then test an LLM judge against them
- Add harder questions, especially multi-chunk ones
- Rewrite follow-up questions before retrieval
- Evaluate the web search tool
