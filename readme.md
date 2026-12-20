# RAG Development Journey

This repository documents my journey learning Retrieval-Augmented Generation (RAG). I will keep updating and improving the code as I learn more about the topic.

## Current State

The app is a text-based RAG pipeline that runs entirely on a local machine.

- **Embeddings:** the `BAAI/bge-small-en-v1.5` model, loaded through `sentence-transformers`, converts text into normalized 384-dimensional vectors.
- **Retrieval:** cosine similarity selects the K=5 nearest chunks for each query.
- **Generation:** the matched chunks, along with the query, are passed to the LLM as context to produce a natural language response.
- **LLM:** the open-source `granite4.2:3b` model, run locally through Ollama.

## Future Improvements

- Better chunking algorithm
- REPL for interactive querying
- Updating the document corpus at run time
- Multi-threaded Wikipedia requests for multiple sources
- Convert to MLX ( Comparison found ~50% increase in tok/s on identical models )
- Add History
