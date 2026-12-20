# RAG Development Journey

This repository is dedicated to my RAG development journey. I will be updating and improving the code written here as I learn more and more about the topic.

#### Current state of the app 

- Text based RAG.
    - *BAAI/bge-small-en-v1.5* Model in *sentence-transformers* creates text embeddings (normalized 384d vector)
    - Cosine Similarity to determine K=5 nearest matches.

- Matches, Context, and Query are pushed into the LLM for Natural Language responses.
- Granite4.2:8b Open Source LLM run Locally through Ollama

#### Future improvements include
- Better chunking algorithm
- REPL
- Updating the document corpus at run time
- Multi-threading the Wikipedia requests for multiple sources