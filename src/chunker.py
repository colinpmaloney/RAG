import re
from collections.abc import Callable
from pathlib import Path

# Where to cut a section that is too long, from the most natural break to the
# least. Each pattern matches an empty position, so no text is lost.
SPLIT_POINTS = [
    r"(?=\n=== )",       # subsection
    r"(?=\n==== )",      # sub-subsection
    r"(?<=\n)(?=\n)",    # blank line
    r"(?<=\n)",          # line
    r"(?<=\. )",         # sentence
    r"(?<= )",           # word
]


class Chunker:
    @staticmethod
    def read_file(path: Path) -> str:
        with open(path, "r") as file:
            return file.read()

    @staticmethod
    def chunk(file: Path, count_tokens: Callable[[str], int], token_limit=512,
              large_delim="\n== ") -> list[str]:
        content = Chunker.read_file(file)

        sections = [
            section for section in content.split(large_delim)
            if not any([
                len(section.strip()) < 50,
                section[:8] in [
                    "Further ",
                    "Referenc",
                    "See also",
                    "Notes =="
                    ]
                ])
            ]

        return [
            chunk
            for section in sections
            for chunk in Chunker._split(section, count_tokens, token_limit)
        ]

    @staticmethod
    def _split(text: str, count_tokens, token_limit, level=0) -> list[str]:
        """Break text into chunks of at most token_limit tokens."""
        if count_tokens(text) <= token_limit or level == len(SPLIT_POINTS):
            return [text]

        pieces = [
            small
            for piece in re.split(SPLIT_POINTS[level], text) if piece
            for small in Chunker._split(piece, count_tokens, token_limit, level + 1)
        ]

        # Join neighbouring pieces back together while they still fit.
        chunks = [pieces[0]]
        for piece in pieces[1:]:
            if count_tokens(chunks[-1] + piece) <= token_limit:
                chunks[-1] += piece
            else:
                chunks.append(piece)

        return chunks
