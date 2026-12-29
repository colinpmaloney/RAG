# RAG Development Journey

This repository documents my journey learning Retrieval-Augmented Generation (RAG). I will keep updating and improving the code as I learn more about the topic.

## Current State

The app is a text-based RAG pipeline that runs entirely on a local machine.

- **Embeddings:** the `BAAI/bge-small-en-v1.5` model, loaded through `sentence-transformers`, converts text into normalized 384-dimensional vectors.
- **Retrieval:** cosine similarity selects the K=10 nearest chunks for each query.
- **Generation:** the matched chunks, along with the query, are passed to the LLM as context to produce a natural language response.
- **LLM:** the open-source `granite4.2:3b` model, run locally through MLX-LM.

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
| **256, with missing headings added (current)** | **650** | **10** | **51/56 (91%)** | **0.76** | **about 2,000** |

Current setup by question type:

| Question type | Hit rate@10 | MRR |
|---|---|---|
| Single fact | 28/29 (97%) | 0.85 |
| Reworded | 19/22 (86%) | 0.76 |
| Multi-chunk | 4/5 (80%) | 0.20 |

### Findings

- **Dilution:** a large chunk covers many topics in one embedding, so a single relevant sentence barely registers. One 473-token chunk ranked 11th for a question that its key sentence alone would have ranked 1st.
- **Concentrated chunks bring their own problem:** smaller chunks carry less surrounding context. At K=5, moving from 512 to 256 tokens ranked found evidence slightly higher (MRR 0.72 to 0.75) but lost a net one hit, and multi-chunk questions fell from 3/5 to 2/5. That chunk also ranked lower (14th), as more chunks competed with it.
- **Raising K gives some context back:** 256 tokens at K=10 found two more than 512 at K=5, while sending about 15% more text. The difference is too small to be conclusive.
- **A higher K is not a better retriever:** 512 tokens at K=10 scored highest, but sends about twice as much text. Whether that helps the answers still needs to be measured.

Run it from the project root:

```bash
python eval/retrieval_eval.py
```

To see which chunks a single question retrieves, open `eval/eval.ipynb`.

## Answer Eval

`eval/answer_eval.py` asks the app all 67 questions, each with a cleared context, and saves the replies to `eval/answers.json`. The grades in `eval/grades.json` were judged by an AI assistant (Claude) and have not yet been checked by hand. They need to be redone after each new run.

A reply is **correct** if it agrees with the reference answer, and **faithful** if the retrieved chunks support what it says.

| Context sent to the model | Correct | Faithful (of those answered) | Refused with the evidence retrieved | Unanswerable refused |
|---|---|---|---|---|
| Python tuples of score and chunk | 32/56 (57%) | 31/32 | 19 | 11/11 |
| **Plain text chunks (current)** | **29/56 (52%)** | **28/30** | **21** | **11/11** |

Current setup by question type:

| Question type | Correct |
|---|---|
| Single fact | 20/29 |
| Reworded | 9/22 |
| Multi-chunk | 0/5 |

### Findings

- **The model is now the weaker part:** retrieval finds the evidence for 51 of 56 questions, but the model often replies that it could not find an answer.
- **Plain text did not fix the refusals:** it is easier to read and debug, but 4 answers were gained and 7 lost.
- **A perfect refusal score can mislead:** a model that refuses often will do well on unanswerable questions.
- **Next to test:** give the model only the chunk with the evidence. If it then answers, the other chunks are likely getting in the way. If it still refuses, look at the system prompt or the model.

Run it from the project root:

```bash
python eval/answer_eval.py
```

## Future Improvements

- Better chunking algorithm
- Updating the document corpus at run time
- Multi-threaded Wikipedia requests for multiple sources
