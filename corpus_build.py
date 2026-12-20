"""Download plain-text Wikipedia articles on Star Wars into corpus.txt.

Uses only the standard library. Run: python build_corpus.py
Wikipedia text is CC BY-SA 4.0, so keep the attribution note if you share the corpus.
"""
import json
import time
import urllib.parse
import urllib.request

API = "https://en.wikipedia.org/w/api.php"
# Wikipedia asks API clients to send a descriptive User-Agent.
HEADERS = {"User-Agent": "rag-learning-project/0.1 (personal study; contact: you@example.com)"}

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

def fetch_article(title: str) -> tuple[str, str] | None:
    params = {
        "action": "query",
        "format": "json",
        "prop": "extracts",
        "explaintext": 1,
        "redirects": 1,
        "titles": title,
    }
    url = f"{API}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.load(resp)
    page = next(iter(data["query"]["pages"].values()))
    if "missing" in page or not page.get("extract"):
        return None
    return page["title"], page["extract"]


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
    print(f"Wrote corpus.txt with {len(chunks)} articles")


if __name__ == "__main__":
    main()