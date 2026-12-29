# RAG Development Journey

This repository documents my journey learning Retrieval-Augmented Generation (RAG). I will keep updating and improving the code as I learn more about the topic.

## Current State

The app is a text-based RAG pipeline that runs entirely on a local machine.

- **Embeddings:** the `BAAI/bge-small-en-v1.5` model, loaded through `sentence-transformers`, converts text into normalized 384-dimensional vectors.
- **Retrieval:** cosine similarity selects the K=5 nearest chunks for each query.
- **Generation:** the matched chunks, along with the query, are passed to the LLM as context to produce a natural language response.
- **LLM:** the open-source `granite4.2:3b` model, run locally through MLX-LM.

## Retrieval Eval

The retriever is scored against 67 hand-checked cases in `eval/test_set.json`: 56 answerable questions covering all 25 articles, and 11 unanswerable ones kept for scoring answers later. A question counts as a hit when the top 5 chunks contain its supporting quote. Multi-chunk questions need every quote.

### Results

| Chunking | Chunks | Hit rate@5 | MRR |
|---|---|---|---|
| Top-level headings only | 159 | 51/56 (91%) | 0.71 |
| Split to fit 512 tokens | 331 | 49/56 (88%) | 0.70 |
| 512 tokens, with missing headings added | 350 | 49/56 (88%) | 0.72 |

Latest run by question type:

| Question type | Hit rate@5 | MRR |
|---|---|---|
| Single fact | 27/29 (93%) | 0.82 |
| Reworded | 19/22 (86%) | 0.69 |
| Multi-chunk | 3/5 (60%) | 0.22 |

In the first run, many chunks were longer than the embedding model's 512-token limit, so the text past that point did not affect retrieval. Fitting chunks to the limit has not produced a measurable gain: only a few questions changed between runs.

Chunks are now split at subheadings, paragraphs, lines and sentences as needed. A chunk that does not mention its article or section gets those names added at the top.

Run it from the project root:

```bash
python eval/retrieval_eval.py
```

To see which chunks a single question retrieves, open `eval/eval.ipynb`.

## Future Improvements

- Better chunking algorithm
- Updating the document corpus at run time
- Multi-threaded Wikipedia requests for multiple sources
