#!/usr/bin/env python3
"""Extract text from scraped Mickinet exam papers and build a coverage audit.

Reads:
    <input_dir>/manifest.json

Writes:
    <input_dir>/_extracted/<class_level>/<subject>/<file_stem>.txt
    <input_dir>/_extracted/extraction_report.json
    <input_dir>/_extracted/extraction_report.md
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import tempfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from docx import Document
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph
from pypdf import PdfReader

DEFAULT_INPUT = (
    Path(__file__).resolve().parents[2] / "downloads" / "mickinet_exam_questions"
)

CLASS_ORDER = [
    "KG",
    "KG_1",
    "KG_2",
    "Basic_1",
    "Basic_2",
    "Basic_3",
    "Basic_4",
    "Basic_5",
    "Basic_6",
    "Basic_4_to_6",
    "Basic_7",
    "Basic_8",
    "JHS_3_Mock",
]


def format_header(item: dict[str, Any], quality: str, stats: dict[str, Any]) -> str:
    flags = []
    if item.get("is_marking_scheme"):
        flags.append("marking_scheme")
    if item.get("is_all_subjects_bundle"):
        flags.append("all_subjects_bundle")
    if item.get("is_multi_grade"):
        flags.append("multi_grade")
    lines = [
        "=== METADATA ===",
        f"id: {item.get('id')}",
        f"class_level: {item.get('class_level')} (raw: {item.get('raw_class')})",
        f"band: {item.get('band')}",
        f"subject: {item.get('subject')}",
        f"term: {item.get('term')}",
        f"label: {item.get('raw_label')}",
        f"upload_year: {item.get('upload_year')}",
        f"file_type: {item.get('file_type')}",
        f"source_file: {item.get('local_path')}",
        f"flags: {', '.join(flags) if flags else 'none'}",
        f"extraction_quality: {quality}",
        f"total_chars: {stats.get('total_chars', 0)}",
    ]
    if "page_count" in stats:
        lines.append(
            f"pages: {stats['page_count']} (empty: {stats.get('empty_pages', 0)}, "
            f"chars_per_page: {stats.get('chars_per_page', 0):.1f})"
        )
    if "paragraph_count" in stats:
        lines.append(
            f"paragraphs: {stats['paragraph_count']}, tables: {stats.get('table_count', 0)}"
        )
    lines.append("================\n")
    return "\n".join(lines)


def extract_pdf(path: Path) -> tuple[str, str, dict[str, Any]]:
    reader = PdfReader(str(path))
    parts: list[str] = []
    empty_pages = 0
    total_chars = 0

    for idx, page in enumerate(reader.pages, start=1):
        try:
            text = (page.extract_text() or "").strip()
        except Exception as exc:  # pragma: no cover - defensive for malformed PDF pages
            text = f"[PAGE EXTRACTION ERROR: {type(exc).__name__}: {exc}]"
        if not text:
            empty_pages += 1
        total_chars += len(text)
        parts.append(f"--- PAGE {idx} ---\n{text}")

    page_count = len(reader.pages)
    chars_per_page = (total_chars / page_count) if page_count else 0.0
    if chars_per_page >= 150:
        quality = "clean_text"
    elif chars_per_page >= 30:
        quality = "partial_or_sparse"
    else:
        quality = "scanned_or_image_only"

    stats = {
        "page_count": page_count,
        "empty_pages": empty_pages,
        "total_chars": total_chars,
        "chars_per_page": round(chars_per_page, 1),
    }
    return "\n\n".join(parts), quality, stats


def iter_docx_blocks(doc: Document):
    """Yield Paragraph and Table objects in document order."""
    body = doc.element.body
    for child in body.iterchildren():
        if isinstance(child, CT_P):
            yield Paragraph(child, doc)
        elif isinstance(child, CT_Tbl):
            yield Table(child, doc)


def extract_docx(path: Path) -> tuple[str, str, dict[str, Any]]:
    doc = Document(str(path))
    lines: list[str] = []
    paragraph_count = 0
    table_count = 0

    for block in iter_docx_blocks(doc):
        if isinstance(block, Paragraph):
            text = block.text.strip()
            if text:
                paragraph_count += 1
                lines.append(text)
        elif isinstance(block, Table):
            table_count += 1
            table_lines: list[str] = []
            for row in block.rows:
                seen_tc = set()
                cells: list[str] = []
                for cell in row.cells:
                    tc_id = id(cell._tc)
                    if tc_id in seen_tc:
                        continue
                    seen_tc.add(tc_id)
                    cell_text = " / ".join(
                        ln.strip() for ln in cell.text.splitlines() if ln.strip()
                    )
                    if cell_text:
                        cells.append(cell_text)
                if cells:
                    table_lines.append(" | ".join(cells))
            if table_lines:
                lines.append(f"[TABLE {table_count}]")
                lines.extend(table_lines)
                lines.append(f"[/TABLE {table_count}]")

    full_text = "\n".join(lines).strip()
    total_chars = len(full_text)
    quality = "clean_text" if total_chars >= 200 else "partial_or_sparse"
    stats = {
        "paragraph_count": paragraph_count,
        "table_count": table_count,
        "total_chars": total_chars,
    }
    return full_text, quality, stats


def find_doc_converter() -> tuple[str | None, str | None]:
    for tool in ("antiword", "catdoc", "soffice", "libreoffice"):
        path = shutil.which(tool)
        if path:
            return tool, path
    return None, None


def extract_doc(path: Path, converter: tuple[str | None, str | None]) -> tuple[str, str, dict[str, Any]]:
    tool_name, tool_path = converter
    if not tool_name or not tool_path:
        return "", "legacy_doc_unsupported", {"total_chars": 0, "converter": None}

    if tool_name in {"antiword", "catdoc"}:
        proc = subprocess.run(
            [tool_path, str(path)],
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        if proc.returncode != 0:
            return (
                "",
                "extraction_error",
                {
                    "total_chars": 0,
                    "converter": tool_name,
                    "error": (proc.stderr or "").strip()[:300],
                },
            )
        text = proc.stdout.strip()
    else:
        with tempfile.TemporaryDirectory() as tmpdir:
            proc = subprocess.run(
                [tool_path, "--headless", "--convert-to", "txt:Text", "--outdir", tmpdir, str(path)],
                capture_output=True,
                text=True,
                timeout=90,
                check=False,
            )
            txt_file = Path(tmpdir) / f"{path.stem}.txt"
            if proc.returncode != 0 or not txt_file.is_file():
                return (
                    "",
                    "extraction_error",
                    {
                        "total_chars": 0,
                        "converter": tool_name,
                        "error": (proc.stderr or proc.stdout or "").strip()[:300],
                    },
                )
            text = txt_file.read_text(encoding="utf-8", errors="replace").strip()

    total_chars = len(text)
    quality = "clean_text" if total_chars >= 200 else "partial_or_sparse"
    return text, quality, {"total_chars": total_chars, "converter": tool_name}


def class_sort_key(name: str) -> tuple[int, str]:
    try:
        return (CLASS_ORDER.index(name), name)
    except ValueError:
        return (len(CLASS_ORDER), name)


def build_markdown_report(
    manifest: dict[str, Any],
    records: list[dict[str, Any]],
    converter_name: str | None,
) -> str:
    all_items = manifest.get("items", [])
    status_counts = Counter(it["status"] for it in all_items)
    quality_counts = Counter(r["extraction_quality"] for r in records)

    lines: list[str] = [
        "# Mickinet Sample Exam Questions — Extraction & Coverage Audit",
        "",
        f"- **Generated:** {datetime.now(timezone.utc).isoformat()}",
        f"- **Source:** {manifest.get('source_url')}",
        f"- **Total links discovered:** {len(all_items)}",
        f"- **Downloaded validly (`ok`):** {status_counts.get('ok', 0)}",
        f"- **Legacy `.doc` converter detected:** {converter_name or 'none'}",
        "",
        "## 1. Download Status Summary",
        "",
        "| Status | Count |",
        "| --- | ---: |",
    ]
    for st, cnt in sorted(status_counts.items()):
        lines.append(f"| `{st}` | {cnt} |")

    lines.extend(
        [
            "",
            "## 2. Text Extraction Quality Summary",
            "",
            "| Extraction Quality | Count |",
            "| --- | ---: |",
        ]
    )
    for q, cnt in sorted(quality_counts.items()):
        lines.append(f"| `{q}` | {cnt} |")

    # Class-level rollup table
    by_class: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "band": "",
            "total_ok": 0,
            "clean_text": 0,
            "partial_or_sparse": 0,
            "scanned_or_image_only": 0,
            "legacy_doc_unsupported": 0,
            "extraction_error": 0,
            "total_chars": 0,
        }
    )
    for r in records:
        row = by_class[r["class_level"]]
        row["band"] = r["band"]
        row["total_ok"] += 1
        q = r["extraction_quality"]
        if q in row:
            row[q] += 1
        row["total_chars"] += r.get("total_chars", 0)

    classes = sorted(by_class.keys(), key=class_sort_key)
    lines.extend(
        [
            "",
            "## 3. Class-Level Coverage",
            "",
            "| Class Level | Band | Total OK | Clean Text | Partial/Sparse | Scanned | Legacy DOC | Errors | Total Chars |",
            "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
    )
    for cls in classes:
        d = by_class[cls]
        lines.append(
            f"| `{cls}` | {d['band']} | {d['total_ok']} | {d['clean_text']} | "
            f"{d['partial_or_sparse']} | {d['scanned_or_image_only']} | "
            f"{d['legacy_doc_unsupported']} | {d['extraction_error']} | {d['total_chars']:,} |"
        )

    # Subject x Class matrix (clean_text counts)
    subjects = sorted({r["subject"] for r in records})
    matrix: dict[tuple[str, str], int] = Counter()
    for r in records:
        if r["extraction_quality"] == "clean_text":
            matrix[(r["subject"], r["class_level"])] += 1

    lines.extend(
        [
            "",
            "## 4. Subject × Class Matrix (`clean_text` counts)",
            "",
        ]
    )
    header = "| Subject | " + " | ".join(classes) + " | Total |"
    sep = "| --- | " + " | ".join("---:" for _ in classes) + " | ---: |"
    lines.extend([header, sep])
    for subj in subjects:
        row_vals = [matrix.get((subj, cls), 0) for cls in classes]
        total = sum(row_vals)
        cells = " | ".join(str(v) if v else "·" for v in row_vals)
        lines.append(f"| `{subj}` | {cells} | **{total}** |")

    # Upload year rollup
    by_year = Counter(str(r.get("upload_year") or "unknown") for r in records)
    lines.extend(
        [
            "",
            "## 5. Upload Year Distribution (Downloaded Files)",
            "",
            "| Upload Year | Count |",
            "| --- | ---: |",
        ]
    )
    for yr, cnt in sorted(by_year.items()):
        lines.append(f"| {yr} | {cnt} |")

    # Non-clean extraction listings
    def add_quality_list(title: str, quality: str) -> None:
        subset = [r for r in records if r["extraction_quality"] == quality]
        lines.extend(["", f"### {title} ({len(subset)})", ""])
        if not subset:
            lines.append("_None._")
            return
        for r in subset:
            extra = ""
            if "chars_per_page" in r:
                extra = f" — {r.get('page_count')}p, {r.get('chars_per_page')} chars/p"
            elif r.get("error"):
                extra = f" — {r['error']}"
            lines.append(
                f"- `[{r['class_level']}/{r['subject']}]` {r['raw_label']} (`{r['local_path']}`){extra}"
            )

    lines.extend(["", "## 6. Flagged / Non-Clean Files"])
    add_quality_list("Scanned or Image-Only PDFs", "scanned_or_image_only")
    add_quality_list("Partial or Sparse Text Files", "partial_or_sparse")
    add_quality_list("Legacy `.doc` Files (Unsupported Without Converter)", "legacy_doc_unsupported")
    add_quality_list("Extraction Errors", "extraction_error")

    # Download failures / broken links
    non_ok = [it for it in all_items if it["status"] != "ok"]
    lines.extend(["", f"## 7. Non-Downloaded Links ({len(non_ok)})", ""])
    if not non_ok:
        lines.append("_None._")
    else:
        for it in non_ok:
            lines.append(
                f"- `{it['status']}` — [{it['class_level']}/{it['subject']}] {it['raw_label']} "
                f"({it['raw_url']}){(' — ' + it['note']) if it.get('note') else ''}"
            )

    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Extract text from scraped Mickinet exam papers and audit coverage."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_INPUT,
        help="Directory containing manifest.json and downloaded files.",
    )
    args = parser.parse_args()

    manifest_path = args.input / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    extracted_root = args.input / "_extracted"
    extracted_root.mkdir(parents=True, exist_ok=True)

    converter = find_doc_converter()
    ok_items = [it for it in manifest.get("items", []) if it.get("status") == "ok"]
    print(f"Processing {len(ok_items)} downloaded files (legacy .doc converter: {converter[0] or 'none'})...")

    records: list[dict[str, Any]] = []
    for idx, item in enumerate(ok_items, start=1):
        rel_path = Path(item["local_path"])
        abs_path = args.input / rel_path
        ftype = item.get("file_type")

        try:
            if ftype == "pdf":
                text, quality, stats = extract_pdf(abs_path)
            elif ftype == "docx":
                text, quality, stats = extract_docx(abs_path)
            elif ftype == "doc":
                text, quality, stats = extract_doc(abs_path, converter)
            else:
                text, quality, stats = "", "unsupported_format", {"total_chars": 0}
        except Exception as exc:
            text = ""
            quality = "extraction_error"
            stats = {"total_chars": 0, "error": f"{type(exc).__name__}: {exc}"}

        out_path = extracted_root / rel_path.with_suffix(".txt")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_rel = None
        if quality not in {"legacy_doc_unsupported", "unsupported_format", "extraction_error"}:
            out_path.write_text(format_header(item, quality, stats) + text, encoding="utf-8")
            out_rel = str(out_path.relative_to(args.input))

        rec = {
            "id": item.get("id"),
            "class_level": item.get("class_level"),
            "band": item.get("band"),
            "subject": item.get("subject"),
            "term": item.get("term"),
            "raw_label": item.get("raw_label"),
            "upload_year": item.get("upload_year"),
            "file_type": ftype,
            "is_marking_scheme": item.get("is_marking_scheme"),
            "is_all_subjects_bundle": item.get("is_all_subjects_bundle"),
            "is_multi_grade": item.get("is_multi_grade"),
            "local_path": item.get("local_path"),
            "extracted_path": out_rel,
            "extraction_quality": quality,
            **stats,
        }
        records.append(rec)
        print(
            f"[{idx:3d}/{len(ok_items)}] {quality:23s} "
            f"{item['class_level']}/{item['subject']} | chars={stats.get('total_chars', 0)}"
        )

    # Rollups
    by_class: dict[str, dict[str, int]] = defaultdict(Counter)
    by_band: dict[str, dict[str, int]] = defaultdict(Counter)
    by_subject: dict[str, dict[str, int]] = defaultdict(Counter)
    by_year: dict[str, int] = Counter()
    by_quality: dict[str, int] = Counter()

    for r in records:
        q = r["extraction_quality"]
        by_quality[q] += 1
        by_class[r["class_level"]][q] += 1
        by_band[r["band"]][q] += 1
        by_subject[r["subject"]][q] += 1
        by_year[str(r.get("upload_year") or "unknown")] += 1

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_url": manifest.get("source_url"),
        "legacy_doc_converter": converter[0],
        "total_downloaded_ok": len(ok_items),
        "rollups": {
            "by_quality": dict(by_quality),
            "by_class": {k: dict(v) for k, v in sorted(by_class.items(), key=lambda kv: class_sort_key(kv[0]))},
            "by_band": {k: dict(v) for k, v in sorted(by_band.items())},
            "by_subject": {k: dict(v) for k, v in sorted(by_subject.items())},
            "by_upload_year": dict(sorted(by_year.items())),
        },
        "files": records,
    }

    json_report_path = extracted_root / "extraction_report.json"
    json_report_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    md_report = build_markdown_report(manifest, records, converter[0])
    md_report_path = extracted_root / "extraction_report.md"
    md_report_path.write_text(md_report, encoding="utf-8")

    print("\n=== EXTRACTION SUMMARY ===")
    for q, cnt in sorted(by_quality.items()):
        print(f"  {q}: {cnt}")
    print(f"JSON report: {json_report_path}")
    print(f"MD report:   {md_report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
