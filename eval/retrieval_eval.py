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

def normalize(text):
    """Collapse every run of whitespace to one space, so layout can't cause a miss."""
    return " ".join(text.split())


corpus_chunks = [normalize(chunk) for chunk in rag.chunks]

for case in cases:
    # One group per required fact; any wording in a group satisfies that fact.
    groups = [[normalize(quote) for quote in group] for group in case["source_quotes"]]
    for group in groups:
        # A fact that no chunk contains is a broken test case, not a retrieval miss.
        assert any(q in c for q in group for c in corpus_chunks), f"No chunk contains: {group}"

    results = rag._rag_results(case["question"])
    retrieved = [normalize(chunk) for _, _, chunk in results]
    first_ranks = [
        next((r for r, chunk in enumerate(retrieved, start=1) if any(q in chunk for q in group)), None)
        for group in groups
    ]
    # The rank at which the last required fact shows up.
    rank = None if None in first_ranks else max(first_ranks)
    ranks_by_type[case["type"]].append(rank)

    found = f"{sum(r is not None for r in first_ranks)}/{len(groups)}"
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
