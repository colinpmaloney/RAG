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


ARTICLE_DELIM = "\n=====\n"
# Matches "=== Name ===" and "==== Name ====" lines.
HEADING = re.compile(r"^(={3,4}) (.+?) \1[ \t]*$", re.MULTILINE)


class Chunker:
    @staticmethod
    def read_file(path: Path) -> str:
        with open(path, "r") as file:
            return file.read()

    @staticmethod
    def chunk(file: Path, count_tokens: Callable[[str], int], token_limit=512,
              large_delim="\n== ") -> list[str]:
        return Chunker.chunk_text(
            Chunker.read_file(file), count_tokens, token_limit, large_delim)

    @staticmethod
    def chunk_text(content: str, count_tokens: Callable[[str], int],
                   token_limit=512, large_delim="\n== ") -> list[str]:
        return [
            chunk
            for article in content.split(ARTICLE_DELIM)
            for chunk in Chunker._chunk_article(
                article, count_tokens, token_limit, large_delim)
        ]

    @staticmethod
    def _chunk_article(article: str, count_tokens, token_limit,
                       large_delim) -> list[str]:
        """Split one article, labelling each chunk with where it came from."""
        title = re.search(r"^# (.+)$", article, re.MULTILINE).group(1)
        # "Llama (language model)" is mentioned in text as just "Llama".
        short_title = title.split(" (")[0]
        chunks = []

        for number, section in enumerate(article.split(large_delim)):
            if any([
                len(section.strip()) < 50,
                section[:8] in [
                    "Further ",
                    "Referenc",
                    "See also",
                    "Notes =="
                    ]
                ]):
                continue

            # The first piece of an article is its intro, which has no heading.
            heading = section.split(" ==")[0] if number else None

            # Leave room for the longest label this section could need.
            names = [title, heading] if heading else [title]
            for level in (3, 4):
                found = [name for depth, name in HEADING.findall(section)
                         if len(depth) == level]
                if found:
                    names.append(max(found, key=len))
            room = token_limit - count_tokens(" > ".join(names) + "\n")

            current = {}  # heading depth -> name of the subsection we are in
            for position, piece in enumerate(
                    Chunker._split(section, count_tokens, room)):
                opening = HEADING.match(piece.lstrip())
                opening_depth = len(opening.group(1)) if opening else None

                missing = []
                if short_title not in piece:
                    missing.append(title)
                # The first piece still starts with the section heading.
                if heading and position:
                    missing.append(heading)
                missing += [name for depth, name in sorted(current.items())
                            if opening_depth is None or depth < opening_depth]

                label = " > ".join(missing) + "\n" if missing else ""
                chunks.append(label + piece)

                for depth, name in HEADING.findall(piece):
                    current = {d: n for d, n in current.items() if d < len(depth)}
                    current[len(depth)] = name

        return chunks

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
