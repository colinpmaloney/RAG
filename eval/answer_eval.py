"""Generate the app's answer to every case in eval/test_set.json.

Writes eval/answers.json for grading.
Run from the project root: .venv/bin/python eval/answer_eval.py
"""
import contextlib
import io
import json
import sys

sys.path.insert(0, "src")
import RagCall as app

app.playsound = lambda *args, **kwargs: None  # no ding for every question

rag = app.RagCall()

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
        "retrieved": [index for index, _, _ in rag._rag_results(question)],
    })
    print(f"{number}/{len(cases)} {question}", flush=True)

with open("eval/answers.json", "w") as f:
    json.dump(records, f, indent=2, ensure_ascii=False)
