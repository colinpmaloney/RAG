import json
import logging
from pathlib import Path

from dotenv import load_dotenv
from playsound3 import playsound
from sentence_transformers import CrossEncoder, SentenceTransformer
import numpy as np
import boto3

from chunker import Chunker
from constants import (BEDROCK_MODEL, BEDROCK_REGION, CHUNK_TOKENS, LLM_MODEL,
                       LLM_PROVIDER, MAX_TOKENS, MAX_TOOL_ROUNDS, RERANK_CANDIDATES,
                       RERANKER_MODEL, RRF_K, SENTENCE_TRANSFORMER_MODEL, K)
from keyword_search import BM25
from prompt import FALLBACK_ANSWER, SYSTEM_PROMPT, TOOL_PROMPT
from thinking_filter import ThinkingFilter
from tools import tools
from wikipedia import fetch_article, search_title

logging.getLogger("huggingface_hub").setLevel(
    logging.ERROR)  # hides the unauthenticated warning

FALLBACK = FALLBACK_ANSWER.lower()

# Settings such as AWS_PROFILE. Variables already set in the shell win.
load_dotenv(Path(__file__).resolve().parent.parent / ".env.local")


class RagCall:
    def __init__(self, corpus_path: str = "corpus/corpus_beyond_july_2024.txt",
                 use_tools: bool = True):
        self.use_tools = use_tools  # Bedrock only
        self.articles = {}  # Wikipedia title -> its chunks and indexes
        self._load_sentence_model()
        self._load_reranker()
        self.chunks = Chunker.chunk(
            corpus_path,
            count_tokens=self._count_text_tokens,
            token_limit=CHUNK_TOKENS,
        )
        self.embeddings, self.keyword_index = self._index(self.chunks)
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

    def _count_text_tokens(self, text: str) -> int:
        return len(self.sentence_model.tokenizer(text, verbose=False)["input_ids"])

    def _index(self, chunks: list[str]):
        embeddings = self.sentence_model.encode(
            chunks, batch_size=32, normalize_embeddings=True
        )
        return embeddings, BM25(chunks)

    def _run(self, query: str, k=K):
        self.question = query  # used to pick passages from a searched article
        rag_results = self._rag_results(query, k=k)
        rag_results_str = self._rag_results_formatted(rag_results)

        llm_prepared_query = f"RAG Results:\n{rag_results_str}\n\nQuery: {query}"

        return self._call_model(llm_prepared_query)

    def _rag_results(self, query, k=K):
        return self._search(
            query, self.chunks, self.embeddings, self.keyword_index, k)

    def _search(self, query, chunks, embeddings, keyword_index, k):
        query_embedding = self.sentence_model.encode(
            query, normalize_embeddings=True
        )

        semantic_scores = embeddings @ query_embedding
        keyword_scores = keyword_index.scores(query)
        # First pass: meaning and keyword search together narrow the corpus to
        # a shortlist.
        candidates = self._merge_rankings(
            [semantic_scores, keyword_scores]
        )[:max(k, RERANK_CANDIDATES)]

        # Second pass: the reranker reads the query and each chunk together.
        rerank_scores = self.reranker.predict(
            [(query, chunks[index]) for index in candidates],
            show_progress_bar=False
        )

        return [
            (int(candidates[i]), float(rerank_scores[i]), chunks[candidates[i]])
            for i in np.argsort(-rerank_scores)[:k]
        ]

    def _merge_rankings(self, score_lists):
        """Reciprocal rank fusion. Cosine and BM25 scores are on different
        scales, so only each chunk's position in each ranking is used."""
        fused = np.zeros(len(score_lists[0]))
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
        shown = False
        for text in stream(messages):
            if text is None:  # a tool call: what came before isn't the answer
                if shown:
                    print()
                model_response, shown = "", False
                continue
            model_response += text
            if shown:
                print(text, end='', flush=True)
            # A reply that so far reads as a refusal is held back, because a
            # tool call may follow and replace it.
            elif not FALLBACK.startswith(
                    model_response.strip().lower().rstrip('.')):
                print(model_response.lstrip(), end='', flush=True)
                shown = True
        model_response = model_response.strip()
        if not shown:
            print(model_response, end='')

        # Saved only after a full reply, so a failed call leaves no half turn.
        self.messages = messages + [
            {'role': 'assistant', 'content': model_response}
        ]

        print("\n")
        playsound("ding.mp3")
        return model_response

    def _stream_bedrock(self, messages: list[dict]):
        """The agent loop: call the model, run any tool it asks for, and call
        it again with the result until it answers."""
        system, *history = messages
        prompt = system['content']
        options = {}
        if self.use_tools:
            prompt += TOOL_PROMPT
            options['toolConfig'] = {'tools': tools}
        # Tool calls and results stay in this list; only the final answer is
        # kept in self.messages.
        turns = [
            {'role': m['role'], 'content': [{'text': m['content']}]}
            for m in history
        ]

        for _ in range(MAX_TOOL_ROUNDS + 1):
            content, stop_reason = yield from self._converse(
                prompt, turns, options)
            if stop_reason != 'tool_use':
                return
            yield None
            turns.append({'role': 'assistant', 'content': content})
            turns.append({'role': 'user', 'content': [
                self._run_tool(block['toolUse'])
                for block in content if 'toolUse' in block
            ]})

        yield FALLBACK_ANSWER

    def _converse(self, prompt: str, turns: list[dict], options: dict):
        """One model call. Yields the text to show, then returns the reply's
        content blocks and why it stopped."""
        response = self.bedrock.converse_stream(
            modelId=BEDROCK_MODEL,
            system=[{'text': prompt}],
            messages=turns,
            inferenceConfig={'maxTokens': MAX_TOKENS, 'temperature': 0},
            **options
        )

        blocks = {}  # position in the reply -> text or tool call
        thinking = ThinkingFilter()
        stop_reason = None

        for event in response['stream']:
            if 'contentBlockStart' in event:
                start = event['contentBlockStart']
                tool = start['start']['toolUse']
                blocks[start['contentBlockIndex']] = {'toolUse': {
                    'toolUseId': tool['toolUseId'], 'name': tool['name'],
                    'input': ""
                }}
            elif 'contentBlockDelta' in event:
                index = event['contentBlockDelta']['contentBlockIndex']
                delta = event['contentBlockDelta']['delta']
                if 'toolUse' in delta:  # the input arrives as pieces of JSON
                    blocks[index]['toolUse']['input'] += delta['toolUse']['input']
                elif 'text' in delta:
                    blocks.setdefault(index, {'text': ""})['text'] += delta['text']
                    yield thinking.feed(delta['text'])
            elif 'messageStop' in event:
                stop_reason = event['messageStop']['stopReason']
            elif 'metadata' in event:
                self.bedrock_tokens = event['metadata']['usage']['totalTokens']
        yield thinking.flush()

        content = [blocks[index] for index in sorted(blocks)]
        for block in content:
            if 'toolUse' in block:
                block['toolUse']['input'] = json.loads(
                    block['toolUse']['input'] or "{}")
        return content, stop_reason

    def _run_tool(self, call: dict) -> dict:
        """Run one tool call. Failures go back to the model as text."""
        topic = call['input'].get('topic')
        try:
            if call['name'] != 'wikipedia_search' or not topic:
                raise ValueError("Unknown tool or missing topic.")
            print(f"[Searching Wikipedia: {topic}]", flush=True)
            result, status = self._wikipedia_search(topic), 'success'
        except Exception as exc:  # network trouble, bad input and so on
            result, status = (
                f"The search failed: {exc}. Tell the user the search failed. "
                "Do not answer from your own knowledge."), 'error'

        return {'toolResult': {
            'toolUseId': call['toolUseId'],
            'content': [{'text': result}],
            'status': status
        }}

    def _wikipedia_search(self, topic: str) -> str:
        """The passages of the best-matching article that fit the question."""
        title = search_title(topic)
        article = fetch_article(title) if title else None
        if article is None:
            return f"No Wikipedia article found for {topic}."

        title, text = article
        if title not in self.articles:
            chunks = Chunker.chunk_text(
                f"# {title}\n\n{text}",
                count_tokens=self._count_text_tokens,
                token_limit=CHUNK_TOKENS,
            )
            self.articles[title] = (chunks, *self._index(chunks))

        results = self._search(
            f"{self.question} ({topic})", *self.articles[title], K)
        return f"From the Wikipedia article '{title}':\n\n" + \
            self._rag_results_formatted(results)

    def _stream_local(self, messages: list[dict]):
        from mlx_lm import stream_generate

        prompt = self.tokenizer.apply_chat_template(
            messages, add_generation_prompt=True,
            tokenize=True, enable_thinking=False
        )
        for chunk in stream_generate(self.model, self.tokenizer, prompt,
                                     max_tokens=MAX_TOKENS):
            yield chunk.text
