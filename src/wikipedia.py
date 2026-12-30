"""Find and download plain-text Wikipedia articles. Standard library only.

Wikipedia text is CC BY-SA 4.0.
"""
import json
import time
import urllib.parse
import urllib.request

API = "https://en.wikipedia.org/w/api.php"
# Wikipedia asks API clients to send a descriptive User-Agent.
HEADERS = {"User-Agent": "rag-learning-project/0.1 (personal study; contact: you@example.com)"}


def _query(**params) -> dict:
    params = {"action": "query", "format": "json", **params}
    url = f"{API}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers=HEADERS)
    for wait in (1, 2, None):
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.load(resp)
        if "query" in data:
            return data["query"]
        # Errors such as "search is too busy" arrive as a normal response and
        # usually clear within seconds.
        if wait is None:
            error = data.get("error", {}).get("info", "no results in the reply")
            raise RuntimeError(f"Wikipedia: {error}")
        time.sleep(wait)


def search_title(topic: str) -> str | None:
    """The title of the best-matching article, so a topic need not be exact."""
    results = _query(list="search", srsearch=topic, srlimit=1)["search"]
    return results[0]["title"] if results else None


def fetch_article(title: str) -> tuple[str, str] | None:
    pages = _query(prop="extracts", explaintext=1, redirects=1, titles=title)["pages"]
    page = next(iter(pages.values()))
    if "missing" in page or not page.get("extract"):
        return None
    return page["title"], page["extract"]
