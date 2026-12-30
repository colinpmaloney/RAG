from playsound3 import playsound
from sentence_transformers import CrossEncoder, SentenceTransformer
import numpy as np
from mlx_lm import load, stream_generate
import logging

from chunker import Chunker
from constants import (CHUNK_TOKENS, LLM_MODEL, MAX_TOKENS, RERANK_CANDIDATES,
                       RERANKER_MODEL, SENTENCE_TRANSFORMER_MODEL, K)
from prompt import SYSTEM_PROMPT

logging.getLogger("huggingface_hub").setLevel(
    logging.ERROR)  # hides the unauthenticated warning


class RagCall:
    def __init__(self, corpus_path: str = "corpus/corpus_beyond_july_2024.txt"):
        self._load_sentence_model()
        self._load_reranker()
        self.chunks = Chunker.chunk(
            corpus_path,
            count_tokens=lambda text: len(
                self.sentence_model.tokenizer(text, verbose=False)["input_ids"]
            ),
            token_limit=CHUNK_TOKENS,
        )
        self.embeddings = self.sentence_model.encode(
            self.chunks, batch_size=32,
            normalize_embeddings=True
        )
        self.model, self.tokenizer = load(LLM_MODEL)
        self._clear_context()

    def loop(self):
        while True:
            query = input("\nWhat would you like to know? X to Quit\n")
            match query.lower().strip():
                case "x":
                    break
                case "/tokens":
                    print("Context:", self._token_count())
                case "/clear":
                    self._clear_context(verbose=True)
                case "":
                    continue
                case _:
                    self._run(query)

    def _clear_context(self, verbose=False):
        self.messages = [
            {'role': 'system', 'content': SYSTEM_PROMPT}
        ]

        if verbose:
            print("\nContext Cleared\n")

    def _token_count(self):
        tokens = self.tokenizer.apply_chat_template(
            self.messages, tokenize=True, add_generation_prompt=True
        )
        return len(tokens)

    def _load_sentence_model(self):
        try:
            self.sentence_model = SentenceTransformer(
                "models/sentence_transformer")
        except Exception:
            SentenceTransformer(SENTENCE_TRANSFORMER_MODEL).save(
                "models/sentence_transformer")
            self.sentence_model = SentenceTransformer(
                "models/sentence_transformer")

    def _load_reranker(self):
        try:
            self.reranker = CrossEncoder("models/reranker")
        except Exception:
            CrossEncoder(RERANKER_MODEL).save_pretrained("models/reranker")
            self.reranker = CrossEncoder("models/reranker")

    def _run(self, query: str, k=K):
        rag_results = self._rag_results(query, k=k)
        rag_results_str = self._rag_results_formatted(rag_results)

        llm_prepared_query = f"RAG Results:\n{rag_results_str}\n\nQuery: {query}"

        return self._call_model(llm_prepared_query)

    def _rag_results(self, query, k=K):
        query_embedding = self.sentence_model.encode(
            query, normalize_embeddings=True
        )

        scores = self.embeddings @ query_embedding
        # First pass: the embeddings cheaply narrow the corpus to a shortlist.
        candidates = np.argsort(-scores)[:max(k, RERANK_CANDIDATES)]

        # Second pass: the reranker reads the query and each chunk together.
        rerank_scores = self.reranker.predict(
            [(query, self.chunks[index]) for index in candidates],
            show_progress_bar=False
        )

        return [
            (int(candidates[i]), float(rerank_scores[i]), self.chunks[candidates[i]])
            for i in np.argsort(-rerank_scores)[:k]
        ]

    def _rag_results_formatted(self, results: list[tuple]):
        return "\n\n---\n\n".join(chunk.strip() for _, _, chunk in results)

    def _call_model(self, llm_prepared_query: str):
        print()
        self.messages.append(
            {'role': 'user', 'content': llm_prepared_query}
        )

        prompt = self.tokenizer.apply_chat_template(
            self.messages, add_generation_prompt=True,
            tokenize=True, enable_thinking=False
        )

        stream = stream_generate(
            self.model,
            self.tokenizer,
            prompt,
            max_tokens=MAX_TOKENS
        )

        model_response = ""
        for chunk in stream:
            model_response += chunk.text
            print(chunk.text, end='', flush=True)

        self.messages.append({
            'role': 'assistant',
            'content': model_response
        })

        print("\n")
        playsound("ding.mp3")
        return model_response
