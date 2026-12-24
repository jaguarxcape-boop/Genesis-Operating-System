#!/usr/bin/env python3
"""Scrape and organize sample exam questions from Mickinet Systems.

Organizes downloaded papers under:
    <output_dir>/<class_level>/<subject>/<TermSlug>_<clean_filename>

Writes manifest.json and manifest.csv with full metadata, magic-byte validation,
URL sanitization, MediaFire resolution, and explicit logs for dead/skipped links.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

import requests
from bs4 import BeautifulSoup

DEFAULT_URL = "https://mickinetsystems.com/sample-exam-questions/"
DEFAULT_OUTPUT = (
    Path(__file__).resolve().parents[2] / "downloads" / "mickinet_exam_questions"
)
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

MAGIC_SIGNATURES: list[tuple[bytes, str]] = [
    (b"%PDF", "pdf"),
    (b"PK\x03\x04", "docx"),
    (b"PK\x05\x06", "docx"),
    (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "doc"),
    (b"{\\rtf", "rtf"),
]

CLASS_MAP: dict[str, tuple[str, str, bool, str | None]] = {
    "kg": ("KG", "KG", False, None),
    "kg 1": ("KG_1", "KG", False, None),
    "kg 2": ("KG_2", "KG", False, None),
    "basic 1": ("Basic_1", "Lower_Primary", False, None),
    "basic 2": ("Basic_2", "Lower_Primary", False, None),
    "basic 3": ("Basic_3", "Lower_Primary", False, None),
    "basic 4": ("Basic_4", "Upper_Primary", False, None),
    "basic 5": ("Basic_5", "Upper_Primary", False, None),
    "basic 6": ("Basic_6", "Upper_Primary", False, None),
    "basic 4-6": ("Basic_4_to_6", "Upper_Primary", True, None),
    "basic 7": ("Basic_7", "JHS", False, None),
    "basic 8": ("Basic_8", "JHS", False, None),
    "jhs 3 mock questions": ("JHS_3_Mock", "JHS", False, "Mock"),
}

# Ordered carefully so more specific checks run before shorter substrings.
SUBJECT_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(math|maths|mathematics|numeracy)\b", re.I), "Mathematics"),
    (re.compile(r"\b(english|eng|literacy)\b", re.I), "English"),
    (re.compile(r"\b(science|sci)\b", re.I), "Science"),
    (re.compile(r"\bowop\b", re.I), "OWOP"),
    (re.compile(r"\bsocial\b", re.I), "Social_Studies"),
    (re.compile(r"\brme\b", re.I), "RME"),
    (re.compile(r"\b(computing|ict)\b", re.I), "Computing"),
    (re.compile(r"\bhistory\b", re.I), "History"),
    (re.compile(r"\b(creative[\s\-_]*arts?|c\.?\s*arts?)\b", re.I), "Creative_Arts"),
    (re.compile(r"\bfrench\b", re.I), "French"),
    (re.compile(r"\b(twi|gh[\s\-_]*language|fante|ga)\b", re.I), "Ghanaian_Language"),
    (re.compile(r"\b(career[\s\-_]*tech|pre[\s\-_]*tech)\b", re.I), "Career_Technology"),
]

MEDIAFIRE_DIRECT_RE = re.compile(
    r"https://download[0-9]+\.mediafire\.com/[^\s\"'<>]+"
)
UPLOAD_YEAR_RE = re.compile(r"/wp-content/uploads/(\d{4})/")
SECOND_HTTP_RE = re.compile(r"https?://")


def normalize_spaces(text: str) -> str:
    text = text.replace("\u2013", "-").replace("\u2014", "-").replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def sanitize_url(raw_url: str) -> tuple[str, str | None]:
    """Fix duplicated pasted URLs like 'https://a.pdfhttps://a.pdf'."""
    url = raw_url.strip()
    matches = list(SECOND_HTTP_RE.finditer(url))
    if len(matches) >= 2 and matches[0].start() == 0:
        first_url = url[: matches[1].start()].strip()
        return first_url, f"truncated_duplicate_url (from {len(url)} to {len(first_url)} chars)"
    return url, None


def map_class(raw_class: str) -> tuple[str, str, bool, str | None]:
    key = normalize_spaces(raw_class).lower()
    if key in CLASS_MAP:
        return CLASS_MAP[key]
    # Fallback regexes
    if re.search(r"basic\s*4\s*-\s*6", key):
        return ("Basic_4_to_6", "Upper_Primary", True, None)
    m = re.search(r"basic\s*(\d+)", key)
    if m:
        num = int(m.group(1))
        band = (
            "Lower_Primary"
            if num <= 3
            else ("Upper_Primary" if num <= 6 else "JHS")
        )
        return (f"Basic_{num}", band, False, None)
    safe = re.sub(r"[^A-Za-z0-9]+", "_", normalize_spaces(raw_class)).strip("_")
    return (safe or "Unknown_Class", "Unknown", False, None)


def extract_url_filename(url: str) -> str:
    parsed = urlparse(url)
    path = unquote(parsed.path).rstrip("/")
    if path.lower().endswith("/file"):
        path = path[:-5]
    name = path.rsplit("/", 1)[-1]
    return name or "download"


def map_subject(raw_label: str, filename: str) -> tuple[str, bool]:
    label_norm = normalize_spaces(raw_label).lower()
    fname_norm = normalize_spaces(filename.replace("_", " ").replace("-", " ")).lower()
    if "all subjects" in label_norm or "all subject" in label_norm:
        return "_All_Subjects", True
    if "all subjects" in fname_norm or "end of term one@" in fname_norm:
        return "_All_Subjects", True

    for pattern, subject in SUBJECT_PATTERNS:
        if pattern.search(label_norm):
            return subject, False
    for pattern, subject in SUBJECT_PATTERNS:
        if pattern.search(fname_norm):
            return subject, False
    return "General", False


def detect_file_type(data: bytes, content_type: str) -> str:
    ct_lower = (content_type or "").lower()
    for sig, ftype in MAGIC_SIGNATURES:
        if data.startswith(sig):
            return ftype
    head = data[:512].lstrip().lower()
    if "text/html" in ct_lower or head.startswith(b"<html") or head.startswith(b"<!doctype"):
        return "html"
    return "unknown"


def clean_filename(raw_name: str, file_type: str) -> str:
    name = unquote(raw_name).replace("+", "_")
    # Strip existing extension if it looks like a document extension
    stem = re.sub(r"\.(pdf|docx|doc|rtf)$", "", name, flags=re.I)
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem)
    stem = re.sub(r"_+", "_", stem).strip("._-")
    if not stem:
        stem = "document"
    if len(stem) > 120:
        stem = stem[:120].rstrip("._-")
    ext = f".{file_type}" if file_type in {"pdf", "docx", "doc", "rtf"} else ""
    return f"{stem}{ext}"


def term_slug(term: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "", normalize_spaces(term))
    return cleaned or "General"


def is_valid_existing_file(path: Path) -> str | None:
    if not path.is_file() or path.stat().st_size == 0:
        return None
    try:
        with path.open("rb") as f:
            head = f.read(16)
    except OSError:
        return None
    for sig, ftype in MAGIC_SIGNATURES:
        if head.startswith(sig):
            return ftype
    return None


def parse_page_items(html: str, source_url: str) -> list[dict[str, Any]]:
    soup = BeautifulSoup(html, "html.parser")
    container = soup.find("div", class_="elementor-10174") or soup.find(
        attrs={"data-elementor-id": "10174"}
    )
    if container is None:
        raise RuntimeError(
            "Could not locate Elementor page container (div.elementor-10174)."
        )

    items: list[dict[str, Any]] = []
    seen_anchors: set[int] = set()
    next_id = 1

    for section in container.find_all("section", recursive=False):
        heading = section.find(["h1", "h2", "h3", "h4"])
        section_term = normalize_spaces(heading.get_text(" ", strip=True)) if heading else "Unspecified"

        toggles = section.find_all(class_="elementor-toggle-item")
        for toggle in toggles:
            title_el = toggle.find(class_="elementor-toggle-title") or toggle.find(
                class_="elementor-tab-title"
            )
            raw_class = (
                normalize_spaces(title_el.get_text(" ", strip=True))
                if title_el
                else "Unknown"
            )
            content_el = toggle.find(class_="elementor-tab-content")
            if not content_el:
                continue

            class_level, band, is_multi_grade, term_override = map_class(raw_class)
            term = term_override or section_term

            for a in content_el.find_all("a"):
                href = (a.get("href") or "").strip()
                if not href or href.startswith("#") or href.lower().startswith("javascript:"):
                    continue
                seen_anchors.add(id(a))
                raw_label = normalize_spaces(a.get_text(" ", strip=True))
                sanitized, url_note = sanitize_url(href)
                url_fname = extract_url_filename(sanitized)
                subject, is_bundle = map_subject(raw_label, url_fname)
                year_match = UPLOAD_YEAR_RE.search(sanitized)
                upload_year = int(year_match.group(1)) if year_match else None
                check_text = f"{raw_label} {url_fname}".lower()
                is_marking_scheme = any(
                    tok in check_text for tok in ("marking", "scheme", "mark scheme")
                )

                items.append(
                    {
                        "id": next_id,
                        "term": term,
                        "raw_class": raw_class,
                        "class_level": class_level,
                        "band": band,
                        "raw_label": raw_label,
                        "subject": subject,
                        "raw_url": href,
                        "sanitized_url": sanitized,
                        "resolved_url": None,
                        "upload_year": upload_year,
                        "is_marking_scheme": is_marking_scheme,
                        "is_all_subjects_bundle": is_bundle,
                        "is_multi_grade": is_multi_grade,
                        "local_path": None,
                        "file_type": None,
                        "size_bytes": None,
                        "sha256": None,
                        "http_status": None,
                        "content_type": None,
                        "status": "pending",
                        "note": url_note,
                    }
                )
                next_id += 1

    # Record non-toggle links inside the page container (e.g. BECE PAST QUESTIONS) without crawling them.
    for a in container.find_all("a"):
        if id(a) in seen_anchors:
            continue
        href = (a.get("href") or "").strip()
        if not href or href.startswith("#") or href.lower().startswith("javascript:"):
            continue
        raw_label = normalize_spaces(a.get_text(" ", strip=True))
        sanitized, url_note = sanitize_url(href)
        note = "Non-toggle page link recorded without crawling"
        if url_note:
            note = f"{url_note}; {note}"
        items.append(
            {
                "id": next_id,
                "term": "External_Page",
                "raw_class": "Page_Link",
                "class_level": "_Page_Links",
                "band": "Reference",
                "raw_label": raw_label,
                "subject": "Reference",
                "raw_url": href,
                "sanitized_url": sanitized,
                "resolved_url": None,
                "upload_year": None,
                "is_marking_scheme": False,
                "is_all_subjects_bundle": False,
                "is_multi_grade": False,
                "local_path": None,
                "file_type": None,
                "size_bytes": None,
                "sha256": None,
                "http_status": None,
                "content_type": None,
                "status": "skipped_page_link",
                "note": note,
            }
        )
        next_id += 1

    return items


def append_note(item: dict[str, Any], message: str) -> None:
    if item.get("note"):
        item["note"] = f"{item['note']}; {message}"
    else:
        item["note"] = message


def resolve_mediafire(session: requests.Session, url: str) -> tuple[str | None, int | None, str]:
    resp = session.get(url, timeout=30, allow_redirects=True)
    status = resp.status_code
    if status != 200:
        return None, status, f"mediafire_landing_http_{status}"
    ct = resp.headers.get("Content-Type", "")
    # If MediaFire directly served a binary file, return the URL itself.
    if not ("text/html" in ct.lower()) and detect_file_type(resp.content[:16], ct) in {
        "pdf",
        "docx",
        "doc",
        "rtf",
    }:
        return resp.url, status, "mediafire_direct"

    html = resp.text
    soup = BeautifulSoup(html, "html.parser")
    btn = soup.find("a", id="downloadButton")
    if btn and btn.get("href"):
        candidate = btn["href"].strip()
        if candidate.startswith("http"):
            return candidate, status, "resolved_via_downloadButton"

    m = MEDIAFIRE_DIRECT_RE.search(html)
    if m:
        return m.group(0), status, "resolved_via_regex"

    # Only report a challenge when no direct download link is present and an
    # actual challenge widget/form element appears in the DOM (ignore CSS text).
    if (
        soup.find(id="form_captcha")
        or soup.find(class_=re.compile(r"\b(cf-turnstile|g-recaptcha|h-captcha|hcaptcha)\b", re.I))
        or soup.find("iframe", src=re.compile(r"(recaptcha|hcaptcha|turnstile|captcha)", re.I))
    ):
        return None, status, "mediafire_challenge_detected"

    return None, status, "mediafire_direct_link_not_found"


def find_existing_local_file(
    target_dir: Path, expected_stem: str
) -> tuple[Path, str] | None:
    if not target_dir.is_dir():
        return None
    for ext in ("pdf", "docx", "doc", "rtf"):
        candidate = target_dir / f"{expected_stem}.{ext}"
        detected = is_valid_existing_file(candidate)
        if detected:
            return candidate, detected
    return None


def assign_unique_path(
    target_dir: Path,
    stem: str,
    file_type: str,
    claimed_paths: set[str],
    lock: threading.Lock,
) -> Path:
    with lock:
        idx = 1
        while True:
            suffix = "" if idx == 1 else f"_{idx}"
            candidate = target_dir / f"{stem}{suffix}.{file_type}"
            key = str(candidate.resolve())
            if key not in claimed_paths and not candidate.exists():
                claimed_paths.add(key)
                return candidate
            idx += 1


def download_item(
    item: dict[str, Any],
    output_dir: Path,
    force: bool,
    claimed_paths: set[str],
    path_lock: threading.Lock,
) -> dict[str, Any]:
    if item["status"] == "skipped_page_link":
        return item

    url = item["sanitized_url"]
    url_fname = extract_url_filename(url)
    base_stem = clean_filename(url_fname, "none")
    if not base_stem or base_stem == "download":
        base_stem = clean_filename(item["raw_label"] or f"item_{item['id']}", "none")
    stem = f"{term_slug(item['term'])}_{base_stem}"

    target_dir = output_dir / item["class_level"] / item["subject"]

    if not force:
        existing = find_existing_local_file(target_dir, stem)
        if existing:
            path, detected = existing
            with path_lock:
                claimed_paths.add(str(path.resolve()))
            data = path.read_bytes()
            item["local_path"] = str(path.relative_to(output_dir))
            item["file_type"] = detected
            item["size_bytes"] = len(data)
            item["sha256"] = hashlib.sha256(data).hexdigest()
            item["status"] = "ok"
            append_note(item, "reused_existing_valid_file")
            return item

    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT})

    is_mediafire = "mediafire.com" in urlparse(url).netloc.lower()
    max_attempts = 3
    last_error = ""

    for attempt in range(1, max_attempts + 1):
        try:
            target_url = url
            if is_mediafire:
                resolved, mf_status, mf_note = resolve_mediafire(session, url)
                item["http_status"] = mf_status
                if not resolved:
                    item["status"] = "mediafire_unresolved"
                    append_note(item, mf_note)
                    return item
                target_url = resolved
                item["resolved_url"] = resolved
                append_note(item, mf_note)

            resp = session.get(target_url, timeout=45, allow_redirects=True)
            item["http_status"] = resp.status_code
            item["content_type"] = resp.headers.get("Content-Type", "")
            item["resolved_url"] = resp.url

            if resp.status_code in {429, 500, 502, 503, 504} and attempt < max_attempts:
                time.sleep(1.5 * attempt)
                continue

            if resp.status_code != 200:
                item["status"] = f"http_{resp.status_code}"
                append_note(item, f"HTTP {resp.status_code} for {resp.url}")
                return item

            data = resp.content
            detected = detect_file_type(data, item["content_type"])
            if detected == "html":
                item["file_type"] = "html"
                item["size_bytes"] = len(data)
                item["status"] = "broken_html"
                append_note(
                    item,
                    f"Server returned HTML instead of document (Content-Type: {item['content_type']})",
                )
                return item

            if detected == "unknown":
                item["file_type"] = "unknown"
                item["size_bytes"] = len(data)
                item["status"] = "invalid_file_type"
                append_note(
                    item,
                    f"Unrecognized magic bytes {data[:8]!r} (Content-Type: {item['content_type']})",
                )
                return item

            target_dir.mkdir(parents=True, exist_ok=True)
            if force:
                out_path = target_dir / f"{stem}.{detected}"
                with path_lock:
                    key = str(out_path.resolve())
                    if key in claimed_paths:
                        idx = 2
                        while str((target_dir / f"{stem}_{idx}.{detected}").resolve()) in claimed_paths:
                            idx += 1
                        out_path = target_dir / f"{stem}_{idx}.{detected}"
                        key = str(out_path.resolve())
                    claimed_paths.add(key)
            else:
                out_path = assign_unique_path(
                    target_dir, stem, detected, claimed_paths, path_lock
                )

            out_path.write_bytes(data)
            item["local_path"] = str(out_path.relative_to(output_dir))
            item["file_type"] = detected
            item["size_bytes"] = len(data)
            item["sha256"] = hashlib.sha256(data).hexdigest()
            item["status"] = "ok"
            return item

        except requests.RequestException as exc:
            last_error = f"{type(exc).__name__}: {exc}"
            if attempt < max_attempts:
                time.sleep(1.5 * attempt)
                continue

    item["status"] = "failed"
    append_note(item, last_error or "unknown_download_error")
    return item


def write_manifests(
    output_dir: Path, source_url: str, items: list[dict[str, Any]]
) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    status_counts = dict(Counter(it["status"] for it in items))
    class_counts = dict(Counter(it["class_level"] for it in items if it["status"] == "ok"))
    type_counts = dict(Counter(it["file_type"] for it in items if it["status"] == "ok"))

    manifest = {
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "source_url": source_url,
        "total_items": len(items),
        "summary_counts": {
            "by_status": status_counts,
            "ok_by_class": class_counts,
            "ok_by_file_type": type_counts,
        },
        "items": items,
    }
    json_path = output_dir / "manifest.json"
    json_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    csv_fields = [
        "id",
        "term",
        "raw_class",
        "class_level",
        "band",
        "raw_label",
        "subject",
        "upload_year",
        "is_marking_scheme",
        "is_all_subjects_bundle",
        "is_multi_grade",
        "file_type",
        "size_bytes",
        "http_status",
        "status",
        "local_path",
        "raw_url",
        "sanitized_url",
        "resolved_url",
        "sha256",
        "content_type",
        "note",
    ]
    csv_path = output_dir / "manifest.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=csv_fields)
        writer.writeheader()
        for it in items:
            writer.writerow({k: it.get(k) for k in csv_fields})


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Scrape and organize Mickinet sample exam questions."
    )
    parser.add_argument("--url", default=DEFAULT_URL, help="Source page URL.")
    parser.add_argument(
        "--html",
        type=Path,
        default=None,
        help="Optional local HTML file instead of fetching --url.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help="Output directory for downloaded papers and manifest.",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=4,
        help="Number of concurrent download workers (default: 4).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download files even if valid local copies already exist.",
    )
    args = parser.parse_args()

    if args.html:
        html = args.html.read_text(encoding="utf-8", errors="replace")
    else:
        resp = requests.get(args.url, headers={"User-Agent": USER_AGENT}, timeout=30)
        resp.raise_for_status()
        html = resp.text

    items = parse_page_items(html, args.url)
    print(f"Discovered {len(items)} links in page container.")

    args.output.mkdir(parents=True, exist_ok=True)
    claimed_paths: set[str] = set()
    path_lock = threading.Lock()

    download_targets = [it for it in items if it["status"] != "skipped_page_link"]
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {
            pool.submit(
                download_item, it, args.output, args.force, claimed_paths, path_lock
            ): it["id"]
            for it in download_targets
        }
        done = 0
        for fut in as_completed(futures):
            done += 1
            res = fut.result()
            status = res["status"]
            tag = "OK" if status == "ok" else status.upper()
            print(
                f"[{done:3d}/{len(download_targets)}] {tag:20s} "
                f"{res['class_level']}/{res['subject']} | {res['raw_label']}"
            )

    items.sort(key=lambda x: x["id"])
    write_manifests(args.output, args.url, items)

    counts = Counter(it["status"] for it in items)
    print("\n=== SUMMARY ===")
    for k, v in sorted(counts.items()):
        print(f"  {k}: {v}")
    print(f"Manifest written to: {args.output / 'manifest.json'}")
    print(f"CSV written to:      {args.output / 'manifest.csv'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
