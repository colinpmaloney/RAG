from playsound3 import playsound
from sentence_transformers import SentenceTransformer
import numpy as np
from mlx_lm import load, stream_generate
import logging

from chunker import Chunker
from constants import LLM_MODEL, MAX_TOKENS, SENTENCE_TRANSFORMER_MODEL, K
from prompt import SYSTEM_PROMPT

logging.getLogger("huggingface_hub").setLevel(
    logging.ERROR)  # hides the unauthenticated warning


class RagCall:
    def __init__(self, corpus_path: str = "corpus/corpus_beyond_july_2024.txt"):
        self.sentence_model = SentenceTransformer(SENTENCE_TRANSFORMER_MODEL)
        self.chunks = Chunker.chunk(corpus_path)
        self.embeddings = self.sentence_model.encode(
            self.chunks, batch_size=32,
            normalize_embeddings=True
        )
        self.model, self.tokenizer = load(LLM_MODEL)

    def run(self, query: str, k=K):
        rag_results = self._rag_results(query, k=k)

        llm_prepared_query = str({
            "Context": SYSTEM_PROMPT,
            "Query": query,
            "RAG Results": rag_results
        })

        print()
        for chunk in self._call_model(llm_prepared_query):
            print(chunk.text, end='', flush=True)
        print("\n")

        playsound("ding.mp3")

    def _rag_results(self, query, k=K):
        query_embedding = self.sentence_model.encode(
            query, normalize_embeddings=True
        )

        scores = self.embeddings @ query_embedding

        results = [(scores[index], self.chunks[index])
                   for index in np.argsort(-scores)[:k]]
        str_results = "\n".join([str(result) for result in results])
        return str_results

    def _call_model(self, llm_prepared_query: str):
        messages = [{'role': 'user', 'content': llm_prepared_query}]
        prompt = self.tokenizer.apply_chat_template(
            messages, add_generation_prompt=True,
            tokenize=False, enable_thinking=False
        )

        model_response = stream_generate(
            self.model,
            self.tokenizer,
            prompt,
            max_tokens=MAX_TOKENS
        )

        return model_response
