from time import perf_counter
from mlx_lm import load, generate
from mlx_lm.sample_utils import make_sampler
from ollama import chat, ChatResponse

PROMPT = "Write me a 500 character story about einstein"
MESSAGES = [{'role': 'user', 'content': PROMPT}]
MLX_MODEL = "lmstudio-community/granite-4.2-8b-MLX-4bit"
OLLAMA_MODEL = "granite4.2:8b"
CONTEXT_LIMIT = 4096
MAX_TOKENS = 256          # same generation cap for both
TEMP = 0.0                # greedy, same for both
SEED = 42
RUNS = 3

# ---------- MLX setup (timed separately) ----------
t = perf_counter()
mlx_model, tokenizer = load(MLX_MODEL)
mlx_load_time = perf_counter() - t

mlx_prompt = tokenizer.apply_chat_template(
    MESSAGES, add_generation_prompt=True, tokenize=False
)
sampler = make_sampler(temp=TEMP)

def run_mlx():
    start = perf_counter()
    out = generate(
        mlx_model, tokenizer, mlx_prompt,
        max_tokens=MAX_TOKENS, sampler=sampler, verbose=False,
    )
    elapsed = perf_counter() - start
    n_tokens = len(tokenizer.encode(out))
    return elapsed, n_tokens

# ---------- Ollama setup (warm up = load model into memory) ----------
def run_ollama():
    start = perf_counter()
    resp: ChatResponse = chat(
        model=OLLAMA_MODEL,
        messages=MESSAGES,
        options={
            'num_ctx': CONTEXT_LIMIT,
            'num_predict': MAX_TOKENS,
            'temperature': TEMP,
            'seed': SEED,
        },
        keep_alive="10m",
    )
    elapsed = perf_counter() - start
    return elapsed, resp.eval_count, resp.eval_duration / 1e9, resp.load_duration / 1e9

# ---------- Warmup (not measured) ----------
run_mlx()
run_ollama()

# ---------- Measured runs ----------
mlx_results = [run_mlx() for _ in range(RUNS)]
ollama_results = [run_ollama() for _ in range(RUNS)]

def avg(xs): return sum(xs) / len(xs)

mlx_time = avg([r[0] for r in mlx_results])
mlx_toks = avg([r[1] for r in mlx_results])
oll_time = avg([r[0] for r in ollama_results])
oll_toks = avg([r[1] for r in ollama_results])
oll_gen_time = avg([r[2] for r in ollama_results])

print(f"MLX load time (one-off): {mlx_load_time:.2f}s")
print(f"MLX    : {mlx_time:.2f}s wall, {mlx_toks:.0f} tokens, {mlx_toks/mlx_time:.1f} tok/s")
print(f"Ollama : {oll_time:.2f}s wall, {oll_toks:.0f} tokens, {oll_toks/oll_time:.1f} tok/s")
print(f"Ollama (generation only): {oll_toks/oll_gen_time:.1f} tok/s")