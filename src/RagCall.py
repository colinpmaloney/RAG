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
        self._load_sentence_model()
        self.chunks = Chunker.chunk(
            corpus_path,
            count_tokens=lambda text: len(
                self.sentence_model.tokenizer(text, verbose=False)["input_ids"]
            ),
            token_limit=self.sentence_model.max_seq_length,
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

    def _run(self, query: str, k=K):
        rag_results = self._rag_results(query, k=k)
        rag_results_str = self._rag_results_formatted(rag_results)

        llm_prepared_query = str({
            "Query": query,
            "RAG Results": rag_results_str
        })

        self._call_model(llm_prepared_query)

    def _rag_results(self, query, k=K):
        query_embedding = self.sentence_model.encode(
            query, normalize_embeddings=True
        )

        scores = self.embeddings @ query_embedding
        results = [
            (int(index), scores[index], self.chunks[index])
            for index in np.argsort(-scores)[:k]
        ]

        return results

    def _rag_results_formatted(self, results: list[tuple]):
        return "\n".join([str((score, chunk)) for _, score, chunk in results])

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
            'role': 'asistant',
            'content': model_response
        })

        print("\n")
        playsound("ding.mp3")
