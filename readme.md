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

Baseline: 159 chunks, split on top-level headings only.

| Question type | Hit rate@5 | MRR |
|---|---|---|
| Single fact | 27/29 (93%) | 0.78 |
| Reworded | 20/22 (91%) | 0.70 |
| Multi-chunk | 4/5 (80%) | 0.30 |
| **Overall** | **51/56 (91%)** | **0.71** |

Many of these chunks are longer than the embedding model's 512-token limit, so the text past that point does not affect retrieval.

Run it from the project root:

```bash
python eval/retrieval_eval.py
```

To see which chunks a single question retrieves, open `eval/eval.ipynb`.

## Future Improvements

- Better chunking algorithm
- Updating the document corpus at run time
- Multi-threaded Wikipedia requests for multiple sources
