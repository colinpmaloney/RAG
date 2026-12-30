"""Ask other answer models the same questions, over the same retrieval.

Run eval/answer_eval.py first: its replies are reused for the app's own model.
Writes eval/comparison/<model>.json and prints each model's cost.
Run from the project root: .venv/bin/python eval/compare_models.py
"""
import contextlib
import io
import json
import sys

sys.path.insert(0, "src")
import RagCall as app

app.playsound = lambda *args, **kwargs: None

# name -> (model id, $ per million input tokens, $ per million output tokens)
# us-east-1 list prices. A model id of None means the local model.
MODELS = {
    "nova-micro": (app.BEDROCK_MODEL, 0.035, 0.14),
    "nova-2-lite": ("us.amazon.nova-2-lite-v1:0", 0.33, 2.75),
    "haiku-4.5": ("us.anthropic.claude-haiku-4-5-20251001-v1:0", 1.10, 5.50),
    "granite-4.2-3b": (None, 0, 0),
}


def record_usage(client, usage):
    """Keep the token counts Bedrock reports at the end of each reply."""
    converse_stream = client.converse_stream

    def wrapped(**kwargs):
        response = converse_stream(**kwargs)

        def events(stream):
            for event in stream:
                if "metadata" in event:
                    usage.append(event["metadata"]["usage"])
                yield event

        return {**response, "stream": events(response["stream"])}

    client.converse_stream = wrapped


def ask(rag, question):
    rag._clear_context()
    with contextlib.redirect_stdout(io.StringIO()):
        return rag._run(question)


with open("eval/test_set.json") as f:
    cases = json.load(f)

rag = app.RagCall(use_tools=False)
usage = []
record_usage(rag.bedrock, usage)

for name, (model_id, input_price, output_price) in MODELS.items():
    usage.clear()
    if model_id is None:
        app.LLM_PROVIDER = "local"
        rag._load_llm()
    else:
        app.BEDROCK_MODEL = model_id

    if name == "nova-micro":
        with open("eval/answers.json") as f:
            replies = [r["answer"] for r in json.load(f)]
        # Ten replies are enough to measure its token use.
        for case in cases[:10]:
            ask(rag, case["question"])
    else:
        replies = [ask(rag, case["question"]) for case in cases]

    records = [
        {"id": number, "question": case["question"], "answer": reply}
        for number, (case, reply) in enumerate(zip(cases, replies), start=1)
    ]
    with open(f"eval/comparison/{name}.json", "w") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)

    if usage:
        tokens_in = sum(u["inputTokens"] for u in usage) / len(usage)
        tokens_out = sum(u["outputTokens"] for u in usage) / len(usage)
        cost = (tokens_in * input_price + tokens_out * output_price) / 1000
        print(f"{name:16} {tokens_in:.0f} in, {tokens_out:.0f} out, "
              f"${cost:.2f} per 1,000 questions", flush=True)
    else:
        print(f"{name:16} free (local)", flush=True)
