"""BM25 keyword search: scores chunks by the words they share with the query."""
import re
from collections import Counter

import numpy as np


def tokenize(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower())


class BM25:
    # K1 caps how much repeating a word helps; B penalises long chunks.
    K1 = 1.5
    B = 0.75

    def __init__(self, chunks: list[str]):
        self.counts = [Counter(tokenize(chunk)) for chunk in chunks]
        lengths = np.array([sum(c.values()) for c in self.counts])
        self.length_norm = self.K1 * (1 - self.B + self.B * lengths / lengths.mean())

        # Rare words say more about a chunk than common ones (IDF).
        found_in = Counter(word for c in self.counts for word in c)
        total = len(chunks)
        self.idf = {
            word: np.log(1 + (total - n + 0.5) / (n + 0.5))
            for word, n in found_in.items()
        }

    def scores(self, query: str) -> np.ndarray:
        scores = np.zeros(len(self.counts))
        for word in set(tokenize(query)):
            if word not in self.idf:
                continue
            frequency = np.array([c[word] for c in self.counts])
            scores += self.idf[word] * frequency * (self.K1 + 1) / (frequency + self.length_norm)
        return scores
