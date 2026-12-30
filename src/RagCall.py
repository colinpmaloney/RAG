from pathlib import Path

from dotenv import load_dotenv
from playsound3 import playsound
from sentence_transformers import CrossEncoder, SentenceTransformer
import numpy as np
import boto3
import logging

from chunker import Chunker
from constants import (BEDROCK_MODEL, BEDROCK_REGION, CHUNK_TOKENS, LLM_MODEL,
                       LLM_PROVIDER, MAX_TOKENS, RERANK_CANDIDATES,
                       RERANKER_MODEL, RRF_K, SENTENCE_TRANSFORMER_MODEL, K)
from keyword_search import BM25
from prompt import SYSTEM_PROMPT

logging.getLogger("huggingface_hub").setLevel(
    logging.ERROR)  # hides the unauthenticated warning

# Settings such as AWS_PROFILE. Variables already set in the shell win.
load_dotenv(Path(__file__).resolve().parent.parent / ".env.local")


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
        self.keyword_index = BM25(self.chunks)
        self._load_llm()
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
        self.bedrock_tokens = 0

        if verbose:
            print("\nContext Cleared\n")

    def _load_llm(self):
        self.provider = LLM_PROVIDER
        if self.provider == "auto":
            # Finds credentials without checking them, so expired ones still
            # choose Bedrock and fail there with AWS's own error.
            has_credentials = boto3.Session().get_credentials() is not None
            self.provider = "bedrock" if has_credentials else "local"
            if not has_credentials:
                print("No AWS credentials found, using the local model.")

        if self.provider == "bedrock":
            # Credentials come from the usual AWS chain, such as AWS_PROFILE.
            self.bedrock = boto3.client(
                "bedrock-runtime", region_name=BEDROCK_REGION)
        else:
            # Imported here so that Bedrock users don't need MLX.
            from mlx_lm import load
            self.model, self.tokenizer = load(LLM_MODEL)

    def _token_count(self):
        if self.provider == "bedrock":
            return self.bedrock_tokens  # as reported by the last reply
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

        semantic_scores = self.embeddings @ query_embedding
        keyword_scores = self.keyword_index.scores(query)
        # First pass: meaning and keyword search together narrow the corpus to
        # a shortlist.
        candidates = self._merge_rankings(
            [semantic_scores, keyword_scores]
        )[:max(k, RERANK_CANDIDATES)]

        # Second pass: the reranker reads the query and each chunk together.
        rerank_scores = self.reranker.predict(
            [(query, self.chunks[index]) for index in candidates],
            show_progress_bar=False
        )

        return [
            (int(candidates[i]), float(rerank_scores[i]), self.chunks[candidates[i]])
            for i in np.argsort(-rerank_scores)[:k]
        ]

    def _merge_rankings(self, score_lists):
        """Reciprocal rank fusion. Cosine and BM25 scores are on different
        scales, so only each chunk's position in each ranking is used."""
        fused = np.zeros(len(self.chunks))
        for scores in score_lists:
            ranks = np.argsort(np.argsort(-scores))  # 0 is the best
            fused += 1 / (RRF_K + ranks + 1)
        return np.argsort(-fused)

    def _rag_results_formatted(self, results: list[tuple]):
        return "\n\n---\n\n".join(chunk.strip() for _, _, chunk in results)

    def _call_model(self, llm_prepared_query: str):
        print()
        messages = self.messages + [
            {'role': 'user', 'content': llm_prepared_query}
        ]
        stream = (self._stream_bedrock if self.provider == "bedrock"
                  else self._stream_local)

        model_response = ""
        for text in stream(messages):
            model_response += text
            print(text, end='', flush=True)

        # Saved only after a full reply, so a failed call leaves no half turn.
        self.messages = messages + [
            {'role': 'assistant', 'content': model_response}
        ]

        print("\n")
        playsound("ding.mp3")
        return model_response

    def _stream_bedrock(self, messages: list[dict]):
        system, *turns = messages
        response = self.bedrock.converse_stream(
            modelId=BEDROCK_MODEL,
            system=[{'text': system['content']}],
            messages=[
                {'role': m['role'], 'content': [{'text': m['content']}]}
                for m in turns
            ],
            inferenceConfig={'maxTokens': MAX_TOKENS, 'temperature': 0}
        )
        for event in response['stream']:
            if 'contentBlockDelta' in event:
                yield event['contentBlockDelta']['delta'].get('text', '')
            elif 'metadata' in event:
                self.bedrock_tokens = event['metadata']['usage']['totalTokens']

    def _stream_local(self, messages: list[dict]):
        from mlx_lm import stream_generate

        prompt = self.tokenizer.apply_chat_template(
            messages, add_generation_prompt=True,
            tokenize=True, enable_thinking=False
        )
        for chunk in stream_generate(self.model, self.tokenizer, prompt,
                                     max_tokens=MAX_TOKENS):
            yield chunk.text
