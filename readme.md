# RAG Development Journey

This repository documents my journey learning Retrieval-Augmented Generation (RAG). I will keep updating and improving the code as I learn more about the topic.

## Current State

The app is a text-based RAG pipeline. Retrieval runs on the local machine, and answers are generated on Amazon Bedrock when AWS credentials are set.

- **Embeddings:** the `BAAI/bge-small-en-v1.5` model, loaded through `sentence-transformers`, converts text into normalized 384-dimensional vectors.
- **Retrieval:** cosine similarity shortlists 20 chunks, then the `cross-encoder/ms-marco-MiniLM-L-6-v2` reranker picks the best K=5.
- **Web search:** on Bedrock, the model can call a `wikipedia_search` tool when the corpus lacks an answer. The article is chunked and searched the same way as the corpus, up to 3 searches per question. `answer_eval.py` turns it off.
- **Generation:** the matched chunks, along with the query, are passed to the LLM as context to produce a natural language response.
- **LLM:** Amazon Nova Micro on Bedrock, streamed through the Converse API. The open-source `granite4.2:3b` model can be run locally through MLX-LM instead.

## Progress So Far

Retrieval and answers are scored separately, so each gain can be traced to one stage.

| Setup | Hit rate | MRR | Correct answers |
|---|---|---|---|
| Embeddings only, K=10, Granite | 51/56 (91%) | 0.76 | 29/56 (52%) |
| Added the reranker, K=5, Granite | 54/56 (96%) | 0.88 | 38/56 (68%) |
| Same retrieval, Nova Micro | 54/56 (96%) | 0.88 | 50/56 (89%) |

- **The reranker** raised hit rate and MRR, which also helped the answers.
- **Nova Micro** raised correct answers only. The answer model cannot change hit rate or MRR, because both are measured before it is called.

Correctness was judged by an AI assistant (Claude) and has not been checked by hand.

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

Variables already set in your shell override the file.

Without AWS credentials, the app runs the local Granite model instead (Apple silicon only). To force either one, set `LLM_PROVIDER` in `src/constants.py` to `"bedrock"` or `"local"`. Expired credentials still count as set, so sign in again if Bedrock reports an expired token. Both eval scripts load the app, and `answer_eval.py` uses whichever provider is set.

## Retrieval Eval

The retriever is scored against 67 hand-checked cases in `eval/test_set.json`: 56 answerable questions covering all 25 articles, and 11 unanswerable ones kept for scoring answers later. Each case lists the facts it needs in `source_quotes`, and each fact lists every wording of it found in the corpus. A question counts as a hit when the top K chunks contain at least one wording of every fact, ignoring differences in whitespace.

### Results

| Chunking | Chunks | K | Hit rate | MRR | Tokens sent per question |
|---|---|---|---|---|---|
| Top-level headings only | 159 | 5 | 51/56 (91%) | 0.71 | not measured |
| 512-token limit | 331 | 5 | 49/56 (88%) | 0.70 | not measured |
| 512, with missing headings added | 350 | 5 | 49/56 (88%) | 0.72 | about 1,700 |
| 512, with missing headings added | 350 | 10 | 53/56 (95%) | 0.73 | about 3,500 |
| 256, with missing headings added | 650 | 5 | 48/56 (86%) | 0.75 | about 1,000 |
| 256, with missing headings added | 650 | 10 | 51/56 (91%) | 0.76 | about 2,000 |
| **256, reranked from 20 candidates (current)** | **650** | **5** | **54/56 (96%)** | **0.88** | **about 1,000** |

Current setup by question type:

| Question type | Hit rate@5 | MRR |
|---|---|---|
| Single fact | 29/29 (100%) | 0.98 |
| Reworded | 20/22 (91%) | 0.86 |
| Multi-chunk | 5/5 (100%) | 0.37 |

### Findings

- **Dilution:** a large chunk covers many topics in one embedding, so a single relevant sentence barely registers. One 473-token chunk ranked 11th for a question that its key sentence alone would have ranked 1st.
- **Concentrated chunks bring their own problem:** smaller chunks carry less surrounding context. At K=5, moving from 512 to 256 tokens ranked found evidence slightly higher (MRR 0.72 to 0.75) but lost a net one hit, and multi-chunk questions fell from 3/5 to 2/5. That chunk also ranked lower (14th), as more chunks competed with it.
- **Raising K gives some context back:** 256 tokens at K=10 found two more than 512 at K=5, while sending about 15% more text. The difference is too small to be conclusive.
- **Reranking helped most:** reading the query and chunk together found three more answers than K=10 without it, while sending half as much text.
- **A higher K is not a better retriever:** 512 tokens at K=10 scored highest, but sends about twice as much text. Whether that helps the answers still needs to be measured.

Run it from the project root:

```bash
python eval/retrieval_eval.py
```

To see which chunks a single question retrieves, open `eval/eval.ipynb`.

## Answer Eval

The results in this section, and the replies and grades saved in `eval/`, are from the local Granite model. See Model Comparison for Nova Micro. With AWS credentials set, running the script replaces `eval/answers.json` with Nova Micro replies, and `eval/grades.json` no longer matches.

The script also marks each reply that is only the "couldn't find an answer" sentence, and prints how many unanswerable and answerable questions were refused.

`eval/answer_eval.py` asks the app all 67 questions, each with a cleared context, and saves the replies to `eval/answers.json`. The grades in `eval/grades.json` were judged by an AI assistant (Claude) and have not yet been checked by hand. They need to be redone after each new run.

A reply is **correct** if it agrees with the reference answer, and **faithful** if the retrieved chunks support what it says.

| Setup | Correct | Faithful (of those answered) | Refused with the evidence retrieved | Unanswerable refused |
|---|---|---|---|---|
| K=10, Python tuples of score and chunk | 32/56 (57%) | 31/32 | 19 | 11/11 |
| K=10, plain text chunks | 29/56 (52%) | 28/30 | 21 | 11/11 |
| **Reranked K=5, plain text (current)** | **38/56 (68%)** | **37/38** | **16** | **11/11** |

Current setup by question type:

| Question type | Correct |
|---|---|
| Single fact | 23/29 |
| Reworded | 14/22 |
| Multi-chunk | 1/5 |

### Findings

- **The model is the weaker part:** retrieval finds the evidence for 54 of 56 questions, but the model often replies that it could not find an answer.
- **Fewer, better chunks helped:** reranking to 5 chunks raised correct answers from 29 to 38.
- **A perfect refusal score can mislead:** a model that refuses often will do well on unanswerable questions.

## Model Comparison

The same retrieved chunks and system prompt were sent to Granite and to three models on Amazon Bedrock (temperature 0, one run each). Correctness was judged by an AI assistant (Claude) and not checked by hand; faithfulness was not graded. Costs are `us-east-1` list prices applied to the measured token counts.

| | Granite 4.2 3B (local) | Nova Micro | Nova 2 Lite | Claude Haiku 4.5 |
|---|---|---|---|---|
| Single fact | 23/29 | 28/29 | 29/29 | 29/29 |
| Reworded | 14/22 | 19/22 | 19/22 | 19/22 |
| Multi-chunk | 1/5 | 3/5 | 3/5 | 5/5 |
| **Correct** | **38/56** | **50/56** | **51/56** | **53/56** |
| Unanswerable refused | 11/11 | 11/11 | 11/11 | 11/11 |
| Cost per 1,000 questions | free | $0.04 | $0.45 | $1.65 |

Nova Micro gives nearly the accuracy of Nova 2 Lite at about a tenth of the cost. Differences of one to three answers are too small to rank models. The replies and grades are in `eval/comparison/`.

Nova Micro's wording varies between runs even at temperature 0. A second run through the app matched 46 of 67 replies word for word, and one previously correct answer became a refusal.

Run it from the project root:

```bash
python eval/answer_eval.py
```

## Future Improvements

- Check the answer grades by hand, then test an LLM judge against them
- Better chunking algorithm
- Updating the document corpus at run time
- Multi-threaded Wikipedia requests for multiple sources
