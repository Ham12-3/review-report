import json
import os
import re
import sys
from datetime import datetime, timezone
from html import unescape
from urllib.request import Request, urlopen

from ddgs import DDGS
from scrapegraphai.graphs import SmartScraperGraph


def read_payload():
    if len(sys.argv) > 1:
        return json.loads(sys.argv[1])
    raw = sys.stdin.read()
    if not raw:
        raise ValueError("Missing JSON payload on stdin.")
    return json.loads(raw)


def build_config():
    model = os.getenv("SCRAPEGRAPH_MODEL", "openai/gpt-5.5")
    api_key = os.getenv("OPENAI_API_KEY")
    headless = os.getenv("SCRAPEGRAPH_HEADLESS", "true").lower() != "false"

    llm = {
        "model": model,
    }
    if api_key:
        llm["api_key"] = api_key

    return {
        "llm": llm,
        "verbose": False,
        "headless": headless,
    }


def build_prompt(payload):
    business = payload.get("query", "").strip()
    location = payload.get("location", "").strip()
    review_url = (payload.get("reviewUrl") or "").strip()
    search_query = f"{business} {location} customer reviews ratings feedback".strip()
    return f"""
Read visibly available customer review information for this local business and return structured review data for reputation management.

Business: {business}
Location: {location}
Review page URL: {review_url or "not provided"}
Search query: {search_query}

Return JSON only with this exact structure:
{{
  "business": {{
    "name": "business name",
    "address": "address or null",
    "rating": 4.5,
    "userRatingCount": 123,
    "sourceUrl": "review page URL or null"
  }},
  "reviews": [
    {{
      "customerName": "reviewer name or Customer",
      "rating": 5,
      "reviewText": "full public review text",
      "source": "Google | Tripadvisor | Trustpilot | Yelp | Facebook | Website | Other",
      "reviewDate": "ISO date if visible, otherwise null"
    }}
  ]
}}

Only include customer reviews that are visibly present in the provided page content. Do not invent review text, names, dates, or ratings.
Prefer review sources such as Tripadvisor, Trustpilot, Yell, Facebook public pages, booking platforms, and the business website testimonials page when available.
""".strip()


def search_review_urls(payload):
    business = payload.get("query", "").strip()
    location = payload.get("location", "").strip()
    base_query = f"{business} {location}".strip()
    max_urls = int(os.getenv("SCRAPEGRAPH_MAX_URLS", "3"))
    discovery_pool_size = max(max_urls * 5, 8)
    review_terms = (
        "review",
        "reviews",
        "rating",
        "ratings",
        "tripadvisor",
        "trustpilot",
        "yell",
        "facebook",
        "google",
    )

    urls = []
    preferred_domains = (
        "sitejabber.com",
        "reviews.io",
        "yell.com",
        "trustpilot.com",
        "tripadvisor",
        "complaintsboard.com",
    )
    targeted_queries = [
        f"site:sitejabber.com/reviews {base_query}",
        f"site:reviews.io/company-reviews {base_query}",
        f"site:yell.com/biz {base_query} reviews",
        f"site:trustpilot.com/review {base_query}",
        f"{base_query} customer reviews ratings feedback",
    ]
    with DDGS() as ddgs:
        for query in targeted_queries:
            for result in ddgs.text(query, max_results=discovery_pool_size):
                href = result.get("href")
                haystack = f"{result.get('title', '')} {result.get('body', '')} {href or ''}".lower()
                if href and any(term in haystack for term in review_terms) and href not in urls:
                    urls.append(href)

    sorted_urls = sorted(
        urls,
        key=lambda url: next((index for index, domain in enumerate(preferred_domains) if domain in url.lower()), len(preferred_domains)),
    )
    return sorted_urls[:max_urls]


def discover_extractable_urls(payload):
    urls = search_review_urls(payload)
    raw_hits = []
    fallback_urls = []

    for url in urls:
        try:
            reviews = scrape_raw_reviews(url)
            if reviews:
                raw_hits.append({"url": url, "reviews": reviews})
            else:
                fallback_urls.append(url)
        except Exception:
            fallback_urls.append(url)

    max_urls = int(os.getenv("SCRAPEGRAPH_MAX_URLS", "3"))
    selected = [item["url"] for item in raw_hits] + fallback_urls
    return selected[:max_urls], raw_hits


def merge_results(results, payload):
    merged_business = None
    merged_reviews = []
    attempted_urls = []
    errors = []

    for result in results:
        normalised = normalise_result(result.get("result"), payload) if isinstance(result, dict) and "result" in result else normalise_result(result, payload)
        if isinstance(result, dict) and result.get("url"):
            attempted_urls.append(result["url"])
            for review in normalised.get("reviews", []):
                review["sourceUrl"] = review.get("sourceUrl") or result["url"]
        if isinstance(result, dict) and result.get("error"):
            errors.append({"url": result.get("url"), "error": result.get("error")})
        if not merged_business and normalised.get("business"):
            merged_business = normalised["business"]
        merged_reviews.extend(normalised.get("reviews", []))

    seen = set()
    deduped_reviews = []
    for review in merged_reviews:
        key = (review["customerName"], review["rating"], review["reviewText"][:160])
        if key in seen:
            continue
        seen.add(key)
        deduped_reviews.append(review)

    return {
        "business": merged_business
        or {
            "name": payload.get("query") or "Unknown business",
            "address": payload.get("location"),
            "rating": None,
            "userRatingCount": None,
            "sourceUrl": payload.get("reviewUrl"),
        },
        "reviews": deduped_reviews,
        "attemptedUrls": attempted_urls,
        "errors": errors,
    }


def fetch_html(url):
    request = Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
    )
    with urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", errors="ignore")


def collect_review_objects(value):
    reviews = []
    if isinstance(value, dict):
        if value.get("@type") == "Review" or value.get("reviewBody"):
            reviews.append(value)
        for nested in value.values():
            reviews.extend(collect_review_objects(nested))
    elif isinstance(value, list):
        for item in value:
            reviews.extend(collect_review_objects(item))
    return reviews


def parse_json_ld_reviews(html, url):
    reviews = []
    scripts = re.findall(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        html,
        flags=re.IGNORECASE | re.DOTALL,
    )

    for script in scripts:
        text = unescape(script).strip()
        if not text:
            continue
        try:
            data = json.loads(text)
        except Exception:
            continue
        for review in collect_review_objects(data):
            body = review.get("reviewBody") or review.get("description")
            if not body:
                continue
            author = review.get("author")
            rating = review.get("reviewRating", {}).get("ratingValue") or review.get("ratingValue")
            if isinstance(author, dict):
                author = author.get("name")
            try:
                rating = int(float(rating)) if rating is not None else 3
            except Exception:
                rating = 3
            reviews.append(
                {
                    "customerName": author or "Customer",
                    "rating": max(1, min(5, rating)),
                    "reviewText": str(body).strip(),
                    "source": "Structured page data",
                    "sourceUrl": review.get("url") or url,
                    "reviewDate": review.get("datePublished") or datetime.now(timezone.utc).isoformat(),
                }
            )
    return reviews


def parse_reviews_from_error_text(error_text):
    marker = "Invalid json output:"
    if marker not in error_text:
        return []
    fragment = error_text.split(marker, 1)[1]
    matches = re.findall(
        r'"customerName"\s*:\s*"(?P<name>.*?)"\s*,\s*"rating"\s*:\s*(?P<rating>"[^"]+"|\d+(?:\.\d+)?)\s*,\s*"reviewText"\s*:\s*"(?P<text>.*?)"',
        fragment,
        flags=re.DOTALL,
    )
    reviews = []
    for name, rating, text in matches:
        rating_text = rating.strip('"')
        try:
            parsed_rating = int(float(rating_text))
        except Exception:
            parsed_rating = 3
        reviews.append(
            {
                "customerName": name or "Customer",
                "rating": max(1, min(5, parsed_rating)),
                "reviewText": bytes(text, "utf-8").decode("unicode_escape").strip(),
                "source": "ScrapeGraphAI recovered output",
                "sourceUrl": None,
                "reviewDate": datetime.now(timezone.utc).isoformat(),
            }
        )
    return reviews


def scrape_raw_reviews(url):
    html = fetch_html(url)
    return parse_json_ld_reviews(html, url)


def normalise_result(result, payload):
    if isinstance(result, dict) and isinstance(result.get("content"), dict):
        result = result["content"]

    business = result.get("business") if isinstance(result, dict) else None
    reviews = result.get("reviews") if isinstance(result, dict) else None

    if not isinstance(business, dict):
        business = {
            "name": payload.get("query") or "Unknown business",
            "address": payload.get("location"),
            "rating": None,
            "userRatingCount": None,
            "sourceUrl": payload.get("reviewUrl"),
        }

    if not isinstance(reviews, list):
        reviews = []

    cleaned_reviews = []
    for item in reviews:
        if not isinstance(item, dict):
            continue
        text = item.get("reviewText") or item.get("text") or item.get("review")
        rating = item.get("rating")
        if not text or rating is None:
            continue
        try:
            rating = int(float(rating))
        except Exception:
            continue
        rating = max(1, min(5, rating))
        cleaned_reviews.append(
            {
                "customerName": item.get("customerName") or item.get("name") or "Customer",
                "rating": rating,
                "reviewText": str(text).strip(),
                "source": item.get("source") or "ScrapeGraphAI",
                "sourceUrl": item.get("sourceUrl") or item.get("url") or payload.get("reviewUrl"),
                "reviewDate": item.get("reviewDate")
                or item.get("date")
                or datetime.now(timezone.utc).isoformat(),
            }
        )

    return {
        "business": business,
        "reviews": cleaned_reviews,
    }


def main():
    payload = read_payload()
    prompt = build_prompt(payload)
    config = build_config()
    review_url = (payload.get("reviewUrl") or "").strip()

    if review_url:
        raw_reviews = []
        try:
            raw_reviews = scrape_raw_reviews(review_url)
        except Exception:
            raw_reviews = []
        if raw_reviews:
            result = {
                "business": {
                    "name": payload.get("query") or "Scraped business",
                    "address": payload.get("location"),
                    "rating": None,
                    "userRatingCount": None,
                    "sourceUrl": review_url,
                },
                "reviews": raw_reviews,
            }
        else:
            graph = SmartScraperGraph(prompt=prompt, source=review_url, config=config)
            result = graph.run()
        normalised = normalise_result(result, payload)
        normalised["attemptedUrls"] = [review_url]
        normalised["errors"] = []
        print(json.dumps(normalised))
    else:
        urls, raw_hits = discover_extractable_urls(payload)
        results = []
        raw_hit_by_url = {item["url"]: item["reviews"] for item in raw_hits}
        for url in urls:
            try:
                raw_reviews = raw_hit_by_url.get(url) or scrape_raw_reviews(url)
                if raw_reviews:
                    results.append(
                        {
                            "url": url,
                            "result": {
                                "business": {
                                    "name": payload.get("query") or "Scraped business",
                                    "address": payload.get("location"),
                                    "rating": None,
                                    "userRatingCount": None,
                                    "sourceUrl": url,
                                },
                                "reviews": raw_reviews,
                            },
                        }
                    )
                    continue
                graph = SmartScraperGraph(prompt=prompt, source=url, config=config)
                results.append({"url": url, "result": graph.run()})
            except Exception as exc:
                recovered_reviews = parse_reviews_from_error_text(str(exc))
                if recovered_reviews:
                    results.append(
                        {
                            "url": url,
                            "result": {
                                "business": {
                                    "name": payload.get("query") or "Scraped business",
                                    "address": payload.get("location"),
                                    "rating": None,
                                    "userRatingCount": None,
                                    "sourceUrl": url,
                                },
                                "reviews": recovered_reviews,
                            },
                        }
                    )
                else:
                    results.append({"url": url, "error": str(exc)})
        merged = merge_results(results, payload)
        merged["discoveredUrls"] = urls
        print(json.dumps(merged))


if __name__ == "__main__":
    main()
