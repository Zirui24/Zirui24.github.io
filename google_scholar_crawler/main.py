"""Fetch the public profile once. Reject incomplete responses before changing any files."""
from datetime import datetime, timezone
from pathlib import Path
import json
import re
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

from bs4 import BeautifulSoup

AUTHOR = "s6tTk9wAAAAJ"
PROFILE = f"https://scholar.google.com/citations?user={AUTHOR}&hl=en&pagesize=100"


def number(node):
    return int(node.get_text(strip=True).replace(",", "") or "0")


def parse_profile(html):
    page = BeautifulSoup(html.decode("utf-8", errors="replace"), "html.parser")
    if page.select_one("#gsc_prf_in").get_text(strip=True) != "Zirui Liu":
        raise ValueError("Unexpected profile")
    rows = page.select("#gsc_rsb_st tbody tr")
    if len(rows) != 3 or page.select_one("#gsc_bpf_more:not([disabled])"):
        raise ValueError("Incomplete Scholar profile or pagination required")
    data = {"scholar_id": AUTHOR, "name": "Zirui Liu"}
    for key, tr in zip(("citedby", "hindex", "i10index"), rows):
        data[key], data[key + "5y"] = map(number, tr.select(".gsc_rsb_std"))
    years = [number(y) for y in page.select(".gsc_g_t")]
    counts = [number(n) for n in page.select(".gsc_g_al")]
    if not years or len(years) != len(counts) or sum(counts) > data["citedby"]:
        raise ValueError("Incomplete citation history")
    data["cites_per_year"] = dict(zip(map(str, years), counts))
    pubs = {}
    for row in page.select(".gsc_a_tr"):
        title = row.select_one(".gsc_a_at")
        uid = parse_qs(urlsplit(title["href"]).query)["citation_for_view"][0]
        if not re.fullmatch(AUTHOR + r":[a-zA-Z0-9_-]+", uid) or uid in pubs:
            raise ValueError("Invalid or duplicate publication identifier")
        bib = {"title": title.get_text(strip=True),
               "author": row.select_one(".gs_gray").get_text(strip=True),
               "pub_year": row.select_one(".gsc_a_y").get_text(strip=True)}
        pubs[uid] = {"author_pub_id": uid, "bib": bib, "num_citations": number(row.select_one(".gsc_a_c"))}
    if len(pubs) < 26 or data["citedby"] == 0 or sum(p["num_citations"] for p in pubs.values()) == 0:
        raise ValueError("Missing publications or citations")
    data["publications"] = pubs
    data["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return data


def write_results(data, directory):
    directory.mkdir(exist_ok=True)
    shield = {"schemaVersion": 1, "label": "citations", "message": str(data["citedby"])}
    for name, payload in (("gs_data", data), ("gs_data_shieldsio", shield)):
        (directory / f"{name}.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    with urlopen(PROFILE, timeout=35) as response:
        profile = parse_profile(response.read())
    write_results(profile, Path("results"))
    print(profile["updated"], len(profile["publications"]), "publications,", profile["citedby"], "citations")
