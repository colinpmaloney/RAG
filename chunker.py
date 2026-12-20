from pathlib import Path

class Chunker:

    def __init__(self, path: Path):
        self.content = self.read_file(path)

    @staticmethod
    def read_file(path: Path) -> str:
        with open(path, "r") as file:
            return file.read()
    
    def chunk(self, large_delim="\n== ", medium_delim=" === ", chunk_limit=2500) -> list[str]:
        # all_chunks = []
        all_chunks = [
            chunk for chunk in self.content.split(large_delim) 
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

        # for chunk in self.content.split(large_delim):
            # if len(chunk) < chunk_limit:
                # all_chunks.append(chunk)
            #     continue

            # for medium_chunk in chunk.split(medium_delim):
            #     if len(medium_chunk) < chunk_limit:
            #         all_chunks.append(medium_chunk)
            #         continue

            #     med_len = len(medium_chunk)
            #     for index in range(0, med_len, chunk_limit):
            #         if all_chunks and (index + chunk_limit) > med_len:
            #             all_chunks[-1] += medium_chunk[index:index + chunk_limit]
            #         else:
            #             all_chunks.append(medium_chunk[index:index + chunk_limit])

        return all_chunks
