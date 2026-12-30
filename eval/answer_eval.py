"""Generate the app's answer to every case in eval/test_set.json.

Writes eval/answers.json for grading and prints how often the app refused.
Run from the project root: .venv/bin/python eval/answer_eval.py
"""
import contextlib
import io
import json
import sys

sys.path.insert(0, "src")
import RagCall as app

app.playsound = lambda *args, **kwargs: None  # no ding for every question

# The reply SYSTEM_PROMPT asks for when the context has no answer.
FALLBACK = "i couldn't find an answer in the given context"


def refused(answer):
    """True if the reply opens with the fallback sentence, ignoring case,
    spacing and quotes. Models often add an explanation after it."""
    text = " ".join(answer.split()).lower()
    return text.lstrip("\"' ").startswith(FALLBACK)


# No web search, so scores stay comparable and unanswerable stays unanswerable.
rag = app.RagCall(use_tools=False)

with open("eval/test_set.json") as f:
    cases = json.load(f)

records = []
for number, case in enumerate(cases, start=1):
    question = case["question"]
    rag._clear_context()  # each question must stand on its own
    with contextlib.redirect_stdout(io.StringIO()):
        answer = rag._run(question)

    records.append({
        "id": number,
        "type": case["type"],
        "question": question,
        "reference_answer": case["reference_answer"],
        "answer": answer,
        "refused": refused(answer),
        "retrieved": [index for index, _, _ in rag._rag_results(question)],
    })
    print(f"{number}/{len(cases)} {question}", flush=True)

with open("eval/answers.json", "w") as f:
    json.dump(records, f, indent=2, ensure_ascii=False)


def report(name, group, want):
    count = sum(record["refused"] for record in group)
    print(f"{name:32} {count}/{len(group)}  (want {want})")


print()
report("Unanswerable questions refused", [r for r in records if r["type"] == "unanswerable"], "high")
report("Answerable questions refused", [r for r in records if r["type"] != "unanswerable"], "low")
