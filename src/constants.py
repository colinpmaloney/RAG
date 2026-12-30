SENTENCE_TRANSFORMER_MODEL = "BAAI/bge-small-en-v1.5"
# "auto" uses Bedrock if AWS credentials are set and the local model if not.
# "bedrock" or "local" forces one.
LLM_PROVIDER = "auto"
BEDROCK_MODEL = "us.amazon.nova-micro-v1:0"
BEDROCK_REGION = "us-east-1"
LLM_MODEL = "lmstudio-community/granite-4.2-3b-MLX-4bit"  # used when local
MAX_TOKENS= 512
MAX_TOOL_ROUNDS = 3  # searches allowed for one question
K=5  # chunks sent to the model
RERANK_CANDIDATES=20  # chunks the reranker chooses from
RRF_K=60  # evens out the gap between ranks when merging the two searches
RERANKER_MODEL = "cross-encoder/ms-marco-MiniLM-L-6-v2"
CHUNK_TOKENS=256  # the embedding model reads at most 512
