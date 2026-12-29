"""Score the retriever against eval/test_set.json.

Run from the project root: .venv/bin/python eval/retrieval_eval.py
"""
import json
import sys
from collections import defaultdict

sys.path.insert(0, "src")
from RagCall import RagCall
from constants import K

rag = RagCall()

with open("eval/test_set.json") as f:
    cases = [c for c in json.load(f) if c["type"] != "unanswerable"]

ranks_by_type = defaultdict(list)

for case in cases:
    # Multi-chunk cases list several quotes, and all of them must be retrieved.
    quotes = case.get("source_quotes") or [case["source_quote"]]
    for quote in quotes:
        # A quote that no chunk contains is a broken test case, not a retrieval miss.
        assert any(quote in c for c in rag.chunks), f"Quote not in any chunk: {quote}"

    results = rag._rag_results(case["question"])
    first_ranks = [
        next((r for r, (_, _, chunk) in enumerate(results, start=1) if quote in chunk), None)
        for quote in quotes
    ]
    # The rank at which the last required quote shows up.
    rank = None if None in first_ranks else max(first_ranks)
    ranks_by_type[case["type"]].append(rank)

    found = f"{sum(r is not None for r in first_ranks)}/{len(quotes)}"
    ids = [index for index, _, _ in results]
    print(f"{'HIT ' if rank else 'MISS'} rank={rank} found={found} got={ids} {case['question']}")


def report(name, ranks):
    hits = sum(1 for r in ranks if r)
    mrr = sum(1 / r for r in ranks if r) / len(ranks)
    print(f"{name:12} hit rate@{K}: {hits}/{len(ranks)} = {hits / len(ranks):.0%}   MRR: {mrr:.2f}")


print()
for name, ranks in ranks_by_type.items():
    report(name, ranks)
report("overall", [r for ranks in ranks_by_type.values() for r in ranks])
