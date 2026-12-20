from pathlib import Path

class Chunker:
    @staticmethod
    def read_file(path: Path) -> str:
        with open(path, "r") as file:
            return file.read()

    @staticmethod
    def chunk(file: Path, large_delim="\n== ", medium_delim=" === ", chunk_limit=2500) -> list[str]:
        content = Chunker.read_file(file)

        all_chunks = [
            chunk for chunk in content.split(large_delim) 
            if not any([
                len(chunk.strip()) < 50,
                chunk[:8] in [
                    "Further ",
                    "Referenc",
                    "See also",
                    "Notes =="
                    ]
                ])
            ]

        return all_chunks
