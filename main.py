from chunker import Chunker
from ollama_helpers import call_model

import numpy as np
from sentence_transformers import SentenceTransformer
from playsound3 import playsound

chunker = Chunker("corpus_beyond_july_2024.txt")
chunks = chunker.chunk()

model = SentenceTransformer("BAAI/bge-small-en-v1.5")
embeddings = model.encode(
    chunks, batch_size=32, normalize_embeddings=True, show_progress_bar=True
)

context = """
You're goal is to answer a question using only the provided context.
Give concise yet personable responses that tie the answer back to the Query.
Don't explain which is the relevant RAG result.

If you can't find an answer in the given context
Return : "I couldn't find an answer in the given context"

"""

query = "Grok 3 Release"
full_ask = "Context: " + context + ". Query: " + query

query_embedding = model.encode(full_ask, normalize_embeddings=True)
scores = embeddings @ query_embedding

k = 5
results = [(scores[index], chunks[index]) for index in np.argsort(-scores)[:k]]
str_results = "\n".join([str(result) for result in results])

llm_prepared_query = full_ask + ". RAG Results: " + str_results

model_response = call_model(llm_prepared_query)

for chunk in model_response:
    print(chunk.message.content, end='', flush=True)

playsound("ding.mp3")