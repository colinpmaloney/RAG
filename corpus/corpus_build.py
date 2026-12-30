"""Download the plain-text Wikipedia articles that make up the corpus.

Uses only the standard library. Run from corpus/: python corpus_build.py
Wikipedia text is CC BY-SA 4.0, so keep the attribution note if you share the corpus.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from wikipedia import fetch_article

TITLES = [
    "DeepSeek",
    "OpenAI o1",
    "OpenAI o3",
    "GPT-5",
    "Stargate LLC",
    "Model Context Protocol",
    "Claude (language model)",
    "Gemini (language model)",
    "Llama (language model)",
    "Grok (chatbot)",
    "Sora (text-to-video model)",
    "Anthropic",
    "OpenAI",
    "XAI (company)",
    "Mistral AI",
    "Perplexity AI",
    "Manus (AI agent)",
    "Vibe coding",
    "AI Action Summit",
    "Artificial Intelligence Act",
    "Nvidia",
    "Humanity's Last Exam",
    "Reasoning language model",
    "Agentic AI",
    "Generative artificial intelligence",
]

def main() -> None:
    seen = set()
    chunks = []
    for title in TITLES:
        try:
            result = fetch_article(title)
        except Exception as exc:  # network hiccup, bad response, etc.
            print(f"[error] {title}: {exc}")
            continue
        if result is None:
            print(f"[missing] {title}")
            continue
        real_title, text = result
        if real_title in seen:  # redirects can resolve to the same page
            continue
        seen.add(real_title)
        chunks.append(f"# {real_title}\n\n{text.strip()}")
        print(f"[ok] {real_title} ({len(text):,} chars)")
        time.sleep(0.5)  # be polite to the API

    attribution = (
        "Source: English Wikipedia, licensed CC BY-SA 4.0 "
        "(https://creativecommons.org/licenses/by-sa/4.0/). "
        "Article histories: https://en.wikipedia.org/\n\n"
    )
    with open("corpus_beyond_july_2024.txt", "w", encoding="utf-8") as f:
        f.write(attribution + "\n\n=====\n\n".join(chunks))
    print(f"Wrote corpus_beyond_july_2024.txt with {len(chunks)} articles")


if __name__ == "__main__":
    main()