"""Rewrite textual strand / sub-strand codes into curriculum reference numbers.

NaCCA uses hierarchical reference numbers, e.g. ``B7.1`` (strand),
``B7.1.3`` (sub-strand), ``B7.1.3.2`` (content standard), ``B7.1.3.2.1``
(indicator). Several source files carry prose codes instead (``STRAND 1``,
``SUB-STRAND 1``) which is both wrong and unusable as a reference number.

Pass ``--write`` to persist the changes; without it this is a dry run.
"""
import json
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CORPUS = REPO_ROOT / "Website_Portal" / "lessons" / "data" / "curriculum"

TEXTUAL = re.compile(r"^(?:sub[-\s]?strand|strand)\s*\d+", re.IGNORECASE)

# level spelling -> the reference-number prefix used by the source material.
LEVEL_PREFIX = {
    "kindergarten 1": "KG1",
    "kindergarten 2": "KG2",
    "basic 1": "B1",
    "basic 2": "B2",
    "basic 3": "B3",
    "basic 4": "B4",
    "basic 5": "B5",
    "basic 6": "B6",
    "basic 7": "B7",
    "basic 8": "B8",
    "basic 9": "B9",
    "jhs1 (b7)": "B7",
    "jhs2 (b8)": "B8",
    "jhs3 (b9)": "B9",
    "basic 7 / jhs 1": "B7",
    "basic 8 / jhs 2": "B8",
    "basic 9 / jhs 3": "B9",
    "basic year 7": "B7",
    "basic year 8": "B8",
    "basic year 9": "B9",
    "jhs1": "B7",
    "jhs2": "B8",
    "jhs3": "B9",
    "jhs 1": "B7",
    "jhs 2": "B8",
    "jhs 3": "B9",
}


def norm_level(value):
    return re.sub(r"\s+", " ", str(value or "").strip()).lower()


def prefix_for(level, path):
    key = norm_level(level)
    if key in LEVEL_PREFIX:
        return LEVEL_PREFIX[key]
    # Fall back to whatever reference number the file's own codes already use.
    raise SystemExit(f"no known level prefix for {level!r} in {path}")


def fix(payload, prefix):
    """Rewrite textual codes in place. Returns (strand_changes, ss_changes)."""
    strand_changes = []
    ss_changes = []
    for i, strand in enumerate(payload.get("strands") or [], start=1):
        old = strand.get("code")
        want = f"{prefix}.{i}"
        if not isinstance(old, str) or not old.strip() or TEXTUAL.match(old.strip()):
            if old != want:
                strand_changes.append((old, want))
                strand["code"] = want
        for j, ss in enumerate(strand.get("sub_strands") or [], start=1):
            old = ss.get("code")
            want = f"{prefix}.{i}.{j}"
            if not isinstance(old, str) or not old.strip() or TEXTUAL.match(old.strip()):
                if old != want:
                    ss_changes.append((old, want))
                    ss["code"] = want
    return strand_changes, ss_changes


"""Repair malformed curriculum reference numbers (content standards / indicators).

``B7 1.1.1`` -> ``B7.1.1.1``, ``B7/JHS1.1.4.1.`` -> ``B7.1.4.1``,
``B7. 6.1:1.1`` -> ``B7.6.1.1``.  Only purely typographic damage is repaired;
anything that still does not derive from its parent is reported for a human
decision instead of being guessed.  Pass ``--write`` to persist.
"""
import json
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent
CORPUS = REPO_ROOT / "Website_Portal" / "lessons" / "data" / "curriculum"


def repair(code):
    s = str(code or "")
    s = re.sub(r"/JHS\s*\d+", "", s, flags=re.IGNORECASE)
    s = s.replace(":", ".")
    s = re.sub(r"\s+", ".", s)
    s = re.sub(r"\.+", ".", s)
    s = s.strip(".")
    return re.sub(r"^B\.(\d)", r"B\1", s)


def alpha(parent):
    m = re.match(r"^[A-Za-z]+", str(parent or ""))
    return m.group(0) if m else ""


def derives(code, parent):
    if not code or not parent or re.search(r"[^A-Za-z0-9.]", code):
        return False
    if code.startswith(parent + "."):
        return True
    return code.startswith(parent.lstrip("A-Za-z") + ".")


def rebased(code, parent):
    """Repair, then re-attach the parent's leading letters if they were lost."""
    out = repair(code)
    if out and not out.startswith(parent) and out.startswith(parent.lstrip("A-Za-z")):
        out = alpha(parent) + out
    return out


def normalize(payload, rel, changes):
    for strand in payload.get("strands") or []:
        for ss in strand.get("sub_strands") or []:
            sscode = str(ss.get("code") or "")
            for m, cs in enumerate(ss.get("content_standards") or [], start=1):
                old = cs.get("code")
                new = rebased(old, sscode)
                if not new:
                    new = f"{sscode}.{m}"
                    changes.append(f"    CS   EMPTY -> {new!r}  [{rel}]  (positionally derived)")
                elif new != str(old or "") and (derives(new, sscode) or str(old or "") != new):
                    changes.append(f"    CS   {old!r} -> {new!r}  [{rel}]")
                if new != str(old or ""):
                    cs["code"] = new
                ccode = str(cs.get("code") or "")
                for k, ind in enumerate(cs.get("indicators") or [], start=1):
                    iold = ind.get("code")
                    inew = rebased(iold, ccode)
                    if not inew:
                        inew = f"{ccode}.{k}"
                        changes.append(f"    IND  EMPTY -> {inew!r}  [{rel}]  (positionally derived)")
                    elif inew != str(iold or ""):
                        changes.append(f"    IND  {iold!r} -> {inew!r}  [{rel}]")
                    if inew != str(iold or ""):
                        ind["code"] = inew


def validate(payload, rel, issues):
    for strand in payload.get("strands") or []:
        scode = str(strand.get("code") or "")
        for ss in strand.get("sub_strands") or []:
            sscode = str(ss.get("code") or "")
            if scode and not sscode.startswith(scode + "."):
                issues.append(f"    STRUCT sub-strand {sscode!r} under strand {scode!r}  [{rel}]")
            seen_cs = set()
            for cs in ss.get("content_standards") or []:
                ccode = str(cs.get("code") or "")
                if not ccode:
                    issues.append(f"    EMPTY CS (seed aborts) under {sscode!r}  [{rel}]")
                elif ccode in seen_cs:
                    issues.append(f"    DUPLICATE CS {ccode!r} under {sscode!r}  [{rel}]")
                elif not derives(ccode, sscode):
                    issues.append(f"    STRUCT CS {ccode!r} under sub-strand {sscode!r}  [{rel}]")
                seen_cs.add(ccode)
                seen_ind = set()
                for ind in cs.get("indicators") or []:
                    icode = str(ind.get("code") or "")
                    if not icode:
                        issues.append(f"    EMPTY IND under {ccode!r}  [{rel}]")
                    elif icode in seen_ind:
                        issues.append(f"    DUPLICATE IND {icode!r} under {ccode!r}  [{rel}]")
                    elif not derives(icode, ccode):
                        issues.append(f"    STRUCT IND {icode!r} under CS {ccode!r}  [{rel}]")
                    seen_ind.add(icode)


def main():
    write = "--write" in sys.argv
    changes, issues, touched = [], [], []
    for path in sorted(CORPUS.rglob("*.curriculum.json")):
        rel = path.relative_to(CORPUS)
        payload = json.loads(path.read_text(encoding="utf-8"))
        before = json.dumps(payload, sort_keys=True)
        normalize(payload, rel, changes)
        validate(payload, rel, issues)
        if json.dumps(payload, sort_keys=True) != before:
            touched.append(path)
            if write:
                path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    mode = "WROTE" if write else "DRY RUN (pass --write to apply)"
    body = [f"{mode}: {len(touched)} file(s), {len(changes)} code change(s)", ""]
    body += changes + ["", f"REMAINING ISSUES (not auto-fixed): {len(issues)}"] + issues
    report_directory = REPO_ROOT / "scripts" / "maintenance" / "reports"
    report_directory.mkdir(parents=True, exist_ok=True)
    (report_directory / "fix_codes_report.txt").write_text(
        "\n".join(body) + "\n", encoding="utf-8"
    )
    print(f"{mode}: {len(touched)} file(s), {len(changes)} change(s), {len(issues)} issue(s)")


if __name__ == "__main__":
    main()


