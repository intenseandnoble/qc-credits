#!/usr/bin/env python3
"""Checks the Taxation Act citations of this project against lean-qc-law.

lean-qc-law (https://github.com/andrewkoumoudjian/lean-qc-law) states each
article of the Québec statutes as data: its status, its subdivisions, and the
references that its words make to other provisions. This script reads that
data as text. It does not run Lean, and it does not run code of that
repository.

It checks three things:

1. each Taxation Act section that the project cites is in the index and is in
   force, and each pinpoint (paragraph) is a subdivision in force;
2. each reference in tools/expected_references.txt is in the reference lists
   of the repository (or is absent, for a line with "-/->");
3. no fault that the repository records names a cited section.

It does not check that a rule of the engine says what the cited section says.

Usage:
    python3 tools/check_citations.py --index PATH_TO_LEAN_QC_LAW
    python3 tools/check_citations.py --index PATH --report docs/CITATIONS.md
    python3 tools/check_citations.py --self-test

Citation syntax (in the Catala files and in the Markdown files):
    TA s. 1029.8.21.16.11              a section
    TA s. 1029.8.21.16.6 to 1029.8.21.16.8     a range of sections
    TA s. 1029.8.21.16.11 a)           paragraph a) of the first "alinéa"
    TA s. 1029.8.21.16.11 al. 2 a)     paragraph a) of the second "alinéa"
    TA s. 1029.8.21.16.3 c), e), j)    several paragraphs of one section
    TA .11 a), .12 a)                  ".11" is section 1029.8.21.16.11
Items are separated by "," or "and".
"""
import argparse
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHORT_PREFIX = "1029.8.21.16"                    # ".11" means 1029.8.21.16.11
CHAPTER = "I_3"                                  # Taxation Act, chapter I-3
FILES = ["catala/src/*.catala_en", "catala/tests/*.catala_en", "*.md", "docs/*.md"]
SKIP = ("docs/CITATIONS.md", "catala/tests/test_sweep_")   # our own report, and the generated cases

# ---------------------------------------------------------------- citations

NUM = r"(?:\d+(?:\.\d+)+|\.\d+)"
START_RE = re.compile(r"(?<![A-Za-z])TA\s+(?:s\.\s+)?(?=\.?\d)")
ITEM_RE = re.compile(rf"(?P<a>{NUM})(?:\s+to\s+(?P<b>{NUM}))?(?:\s+al\.\s*(?P<al>\d+))?")
PAR_RE = re.compile(r"\s+(?P<par>[a-z])\)")
MORE_PAR_RE = re.compile(r"\s*(?:,\s*and\s+|,\s*|\s+and\s+)(?P<par>[a-z])\)")
SEP_RE = re.compile(r"\s*(?:,\s*and\s+|,\s*|\s+and\s+)")


def full(num: str) -> str:
    return SHORT_PREFIX + num if num.startswith(".") else num


def parse_items(text: str, pos: int = 0):
    """Reads a list of items at text[pos:]. Returns (items, end position).
    An item is (first, last or None, path or None)."""
    items = []
    while True:
        m = ITEM_RE.match(text, pos)
        if not m:
            break
        pos = m.end()
        alinea = m.group("al")
        paths = []
        p = PAR_RE.match(text, pos)
        while p:
            paths.append(f"al{alinea or 1}/{p.group('par')}")
            pos = p.end()
            p = MORE_PAR_RE.match(text, pos)
        if not paths and alinea:
            paths.append(f"al{alinea}")
        last = full(m.group("b")) if m.group("b") else None
        for path in paths or [None]:
            items.append((full(m.group("a")), last, path))
        s = SEP_RE.match(text, pos)
        if not (s and ITEM_RE.match(text, s.end())):
            break
        pos = s.end()
    return items, pos


def find_citations(text: str):
    """Yields (line number, first, last, path) for each cited item."""
    for m in START_RE.finditer(text):
        items, _ = parse_items(text, m.end())
        line = text.count("\n", 0, m.start()) + 1
        for first, last, path in items:
            yield line, first, last, path


# ---------------------------------------------------------------- lean-qc-law

SEC_RE = re.compile(r'noncomputable def «a([^»]+)» : Sec := ⟨"[^"]+", \.(\w+), \[(.*?)\], \[')
SUB_RE = re.compile(r'\("([^"]*)", \.(\w+)\)')
REF_RE = re.compile(r'⟨⟨QcLaw\.\w+\.(\w+)\.«a([^»]+)», "([^"]*)", (?:some \d+|none)⟩, '
                    r'⟨QcLaw\.\w+\.(\w+)\.«a([^»]+)», "([^"]*)", (?:some \d+|none)⟩⟩')


def numbered(paths):
    return sorted(paths, key=lambda p: int(re.search(r"(\d+)\.lean$", p).group(1)))


def chapter_dir(repo: str, chapter: str) -> str:
    for kind in ("Lois", "Regl"):
        d = os.path.join(repo, "QcLaw", kind, chapter)
        if os.path.isdir(d):
            return d
    raise SystemExit(f"chapter {chapter} is not in {repo}")


def load_sections(repo: str, chapter: str):
    """Returns (order, sections): article numbers in the order of the Act, and
    number -> (status, {subdivision path: status})."""
    order, sections = [], {}
    for path in numbered(glob.glob(os.path.join(chapter_dir(repo, chapter), "S*.lean"))):
        with open(path, encoding="utf-8") as f:
            for line in f:
                m = SEC_RE.match(line)
                if m:
                    order.append(m.group(1))
                    sections[m.group(1)] = (m.group(2), dict(SUB_RE.findall(m.group(3))))
    return order, sections


def load_references(repo: str, chapter: str):
    """Returns a list of (source article, source path, target chapter, target article, target path)."""
    refs = []
    for path in numbered(glob.glob(os.path.join(chapter_dir(repo, chapter), "R*.lean"))):
        with open(path, encoding="utf-8") as f:
            for m in REF_RE.finditer(f.read()):
                if m.group(1) == chapter:
                    refs.append((m.group(2), m.group(3), m.group(4), m.group(5), m.group(6)))
    return refs


def load_faults(repo: str, doc: str):
    """Returns {article: [kind of fault]} for the faults that name an article of `doc`."""
    found = {}
    for name in ("faults.jsonl", "lint_faults.jsonl", "held.jsonl"):
        path = os.path.join(repo, "data", name)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8") as f:
            for line in f:
                try:
                    rec = json.loads(line)
                except ValueError:
                    continue
                kind = rec.get("kind") or name.replace(".jsonl", "")
                places = [(rec.get("doc"), rec.get("article") or rec.get("art"))]
                target = rec.get("target") or {}
                places.append((target.get("doc"), target.get("art")))
                for d, art in places:
                    if d == doc and art:
                        found.setdefault(str(art), []).append(kind)
    return found


def source_note(repo: str) -> str:
    """The date of the texts, from the README of the repository."""
    try:
        text = open(os.path.join(repo, "README.md"), encoding="utf-8").read()
    except OSError:
        return "The date of the texts is not known."
    m = re.search(r"snapshot of ([^()\n]{3,30}) \(current to ([^()\n]{3,30})\)", text)
    if not m:
        return "The date of the texts is not known."
    return f"Its texts are the consolidated texts of Données Québec, current to {m.group(2)}."


def commit_of(repo: str) -> str:
    """Reads the commit from the .git folder as text (no git command is run)."""
    git = os.path.join(repo, ".git")
    try:
        head = open(os.path.join(git, "HEAD"), encoding="utf-8").read().strip()
        if not head.startswith("ref: "):
            return head
        ref = head[5:]
        ref_file = os.path.join(git, ref)
        if os.path.isfile(ref_file):
            return open(ref_file, encoding="utf-8").read().strip()
        for line in open(os.path.join(git, "packed-refs"), encoding="utf-8"):
            if line.strip().endswith(" " + ref):
                return line.split()[0]
    except OSError:
        pass
    return "unknown"


# ---------------------------------------------------------------- the checks

def natural(article: str):
    """Sort key: 750.2 before 1029.8.21.16.11, and .9 before .10."""
    return [(0, int(x)) if x.isdigit() else (1, x) for x in re.findall(r"\d+|\D+", article)]


def expand(first, last, order, position):
    """The articles from `first` to `last`. The index keeps the order of the Act
    for the articles that have the same first number: a range must stay there."""
    if last is None:
        return [first]
    if (first not in position or last not in position or position[last] < position[first]
            or first.split(".")[0] != last.split(".")[0]):
        return [first, last]
    return order[position[first]:position[last] + 1]


def check_citations(found, order, sections):
    """found: list of (file, line, first, last, path). Returns (rows, errors).
    A row is (article, status, {path: status}, {file: [lines]})."""
    position = {a: i for i, a in enumerate(order)}
    cited, errors = {}, []
    for file, line, first, last, path in found:
        if last is not None and path is not None:
            errors.append(f"{file}:{line}: a range cannot have a pinpoint ({first} to {last})")
        if last is not None and first.split(".")[0] != last.split(".")[0]:
            errors.append(f"{file}:{line}: a range must stay in one division ({first} to {last})")
        for art in expand(first, last, order, position):
            entry = cited.setdefault(art, {"paths": {}, "where": {}})
            entry["where"].setdefault(file, [])
            if line not in entry["where"][file]:
                entry["where"][file].append(line)
            if art not in sections:
                errors.append(f"{file}:{line}: section {art} is not in the index")
                continue
            status, subs = sections[art]
            if status != "inForce":
                errors.append(f"{file}:{line}: section {art} is {status}, not in force")
            if path is not None and last is None:
                sub = subs.get(path)
                entry["paths"][path] = sub or "missing"
                if sub is None:
                    errors.append(f"{file}:{line}: section {art} has no subdivision {path}")
                elif sub != "inForce":
                    errors.append(f"{file}:{line}: subdivision {path} of section {art} is {sub}")
    rows = [(a, sections.get(a, ("missing", {}))[0], dict(sorted(cited[a]["paths"].items())), cited[a]["where"])
            for a in sorted(cited, key=natural)]
    return rows, errors


EXPECTED_RE = re.compile(r"^(?P<src>.+?)\s+(?P<op>-/->|->)\s+(?P<dst>.+?)\s*:\s*(?P<why>.+)$")


def parse_place(text: str):
    """One section, with or without a pinpoint. Returns (article, path or None)."""
    items, end = parse_items(text.strip())
    if len(items) != 1 or items[0][1] is not None or text.strip()[end:].strip():
        raise ValueError(f"not one section: {text!r}")
    return items[0][0], items[0][2]


def under(path: str, pinpoint) -> bool:
    return pinpoint is None or path == pinpoint or path.startswith(pinpoint + "/")


def check_expected(lines, refs, chapter):
    """Returns (rows, errors). A row is (source text, operator, target text, statement, result)."""
    rows, errors = [], []
    for n, raw in enumerate(lines, 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        m = EXPECTED_RE.match(line)
        if not m:
            errors.append(f"expected_references.txt:{n}: cannot read the line")
            continue
        try:
            src, src_path = parse_place(m.group("src"))
            dst, dst_path = parse_place(m.group("dst"))
        except ValueError as e:
            errors.append(f"expected_references.txt:{n}: {e}")
            continue
        present = any(s == src and under(sp, src_path) and tc == chapter and t == dst and under(tp, dst_path)
                      for s, sp, tc, t, tp in refs)
        wanted = m.group("op") == "->"
        ok = present == wanted
        rows.append((m.group("src").strip(), m.group("op"), m.group("dst").strip(), m.group("why").strip(),
                     "found" if present else "not found", ok))
        if not ok:
            errors.append(f"expected_references.txt:{n}: {m.group('src').strip()} {m.group('op')} "
                          f"{m.group('dst').strip()}: the reference is {'present' if present else 'absent'}")
    return rows, errors


def dependencies(refs, sections, repo, prefix):
    """Provisions outside the division `prefix` that its sections refer to.
    Returns a list of (chapter, article, status, [source articles])."""
    other, out = {}, {}
    for s, _, tc, t, _ in refs:
        if s.startswith(prefix) and not (tc == CHAPTER and t.startswith(prefix)):
            out.setdefault((tc, t), [])
            if s not in out[(tc, t)]:
                out[(tc, t)].append(s)
    rows = []
    for (tc, t), sources in out.items():
        if tc == CHAPTER:
            status = sections.get(t, ("missing",))[0]
        else:
            if tc not in other:
                other[tc] = load_sections(repo, tc)[1]
            status = other[tc].get(t, ("missing",))[0]
        rows.append((tc, t, status, sources))
    return rows


# ---------------------------------------------------------------- the report

STATUS_WORDS = {"inForce": "in force"}


def words(status: str) -> str:
    return STATUS_WORDS.get(status, status)


def short(article: str) -> str:
    return article[len(SHORT_PREFIX):] if article.startswith(SHORT_PREFIX + ".") else article


def write_report(path, commit, note, counts, rows, expected, deps, faults, errors):
    out = [
        "# Citation check against lean-qc-law",
        "",
        "This file is generated by `tools/check_citations.py`. Do not edit it.",
        "",
        "The check compares the Taxation Act citations of this project with the data",
        "of [lean-qc-law](https://github.com/andrewkoumoudjian/lean-qc-law). That",
        "repository states each article of the Québec statutes as data: its status,",
        "its subdivisions, and the references that its words make to other",
        "provisions.",
        "",
        f"- Commit of lean-qc-law: `{commit}`",
        f"- {note}",
        "",
        f"Result: **{'no error' if not errors else str(len(errors)) + ' error(s)'}**.",
        "",
        f"- Index of the Taxation Act: {counts['articles']} articles, {counts['in_force']} in force.",
        f"- Sections cited by this project: {counts['cited']}. In the index and in force: {counts['cited_ok']}.",
        f"- Pinpoints (paragraphs) cited: {counts['pinpoints']}. Subdivisions in force: {counts['pinpoints_ok']}.",
        f"- Expected references: {counts['expected']}. As expected: {counts['expected_ok']}.",
        f"- Faults that the repository records for a cited section: {counts['faults']}.",
        "",
        "What this check proves, and what it does not:",
        "",
        "- It proves that each cited section and each cited paragraph exists and is in",
        "  force in that data, and that the sections refer to one another as the",
        "  engine's text says.",
        "- It does not prove that a rule of the engine says what the section says. The",
        "  data has the structure of the Act, not its meaning.",
        "- It does not check the data of lean-qc-law.",
        "",
        "A pinpoint `al2/a` is paragraph a) of the second \"alinéa\" of the section.",
        "",
        "## 1. Sections cited",
        "",
        "| Section | Status | Pinpoints checked | Cited in |",
        "|---|---|---|---|",
    ]
    for art, status, paths, where in rows:
        pins = ", ".join(f"`{p}`" + ("" if s == "inForce" else f" ({words(s)})") for p, s in paths.items()) or ""
        places = "; ".join(f"`{os.path.basename(f)}` {', '.join(map(str, sorted(lines)))}"
                           for f, lines in sorted(where.items()))
        out.append(f"| {art} | {words(status)} | {pins} | {places} |")
    out += ["", "## 2. References that the text of the engine relies on", "",
            "Each line is a statement in the engine's text, and the reference between two",
            "sections that must be in the Act if the statement is correct. `-/->` means",
            "that the reference must be absent. The list is in",
            "`tools/expected_references.txt`.", "",
            "The data has the references to an article, to a paragraph and to a range of",
            "articles. A reference to a whole division (\"la présente section\") is not in",
            "the list of forms that lean-qc-law reads. An absent reference is thus weaker",
            "evidence than a reference that is found.", "",
            "| Statement | Reference | In the data | Result |", "|---|---|---|---|"]
    for src, op, dst, why, present, ok in expected:
        out.append(f"| {why} | {src} `{op}` {dst} | {present} | {'as expected' if ok else '**ERROR**'} |")
    out += ["", "## 3. Other provisions that the CRIC sections refer to", "",
            f"Sections {SHORT_PREFIX}.1 to {SHORT_PREFIX}.31 refer to these provisions",
            "outside their division. The engine does not encode their rules. They are the",
            "next texts to read. \"I-3, r. 1\" is the Regulation respecting the Taxation",
            "Act.", "",
            "| Provision | Status | Referred to by | Cited by this project |", "|---|---|---|---|"]
    cited = {art for art, _, _, _ in rows}
    for chapter, art, status, sources in deps:
        name = art if chapter == CHAPTER else f"{chapter.replace('_R_', ', r. ').replace('_', '-')}: {art}"
        out.append(f"| {name} | {words(status)} | {', '.join(short(s) for s in sorted(sources, key=natural))} "
                   f"| {'yes' if chapter == CHAPTER and art in cited else 'no'} |")
    if faults:
        out += ["", "## 4. Faults recorded for a cited section", ""]
        out += [f"- {art}: {', '.join(sorted(set(kinds)))}" for art, kinds in sorted(faults.items())]
    if errors:
        out += ["", "## Errors", ""] + [f"- {e}" for e in errors]
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


# ---------------------------------------------------------------- main

def project_files():
    seen = []
    for pattern in FILES:
        for path in sorted(glob.glob(os.path.join(ROOT, pattern))):
            rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
            if not rel.startswith(SKIP) and rel not in seen:
                seen.append(rel)
    return seen


def run(repo: str, report, files=None) -> int:
    order, sections = load_sections(repo, CHAPTER)
    if not sections:
        raise SystemExit(f"no Taxation Act index in {repo}")
    refs = load_references(repo, CHAPTER)
    found = []
    for rel in files or project_files():
        with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
            found += [(rel, line, a, b, p) for line, a, b, p in find_citations(f.read())]
    rows, errors = check_citations(found, order, sections)
    with open(os.path.join(ROOT, "tools", "expected_references.txt"), encoding="utf-8") as f:
        expected, expected_errors = check_expected(f.read().splitlines(), refs, CHAPTER)
    errors += expected_errors
    all_faults = load_faults(repo, "I-3")
    faults = {a: all_faults[a] for a, _, _, _ in rows if a in all_faults}
    errors += [f"the repository records a fault for section {a}: {', '.join(sorted(set(k)))}"
               for a, k in sorted(faults.items())]
    deps = sorted(dependencies(refs, sections, repo, SHORT_PREFIX + "."),
                  key=lambda r: (r[0] != CHAPTER, r[0], natural(r[1])))
    pin = [s for _, _, paths, _ in rows for s in paths.values()]
    counts = dict(articles=len(sections), in_force=sum(1 for s in sections.values() if s[0] == "inForce"),
                  cited=len(rows), cited_ok=sum(1 for r in rows if r[1] == "inForce"),
                  pinpoints=len(pin), pinpoints_ok=pin.count("inForce"),
                  expected=len(expected), expected_ok=sum(1 for r in expected if r[5]),
                  faults=len(faults))
    if report:
        write_report(os.path.join(ROOT, report), commit_of(repo), source_note(repo), counts, rows, expected,
                     deps, faults, errors)
    print(f"index: {counts['articles']} articles, {counts['in_force']} in force "
          f"(lean-qc-law {commit_of(repo)[:12]})")
    print(f"sections cited: {counts['cited']}, in force: {counts['cited_ok']}")
    print(f"pinpoints cited: {counts['pinpoints']}, in force: {counts['pinpoints_ok']}")
    print(f"expected references: {counts['expected']}, as expected: {counts['expected_ok']}")
    print(f"faults recorded for a cited section: {counts['faults']}")
    for e in errors:
        print("ERROR:", e)
    print("result:", "no error" if not errors else f"{len(errors)} error(s)")
    return 1 if errors else 0


def self_test() -> int:
    cases = {
        "Rule [TA s. 1029.8.21.16.11]: x": [("1029.8.21.16.11", None, None)],
        "[TA s. 1029.8.21.16.6 to 1029.8.21.16.8 and\n1029.8.21.16.9 b)]":
            [("1029.8.21.16.6", "1029.8.21.16.8", None), ("1029.8.21.16.9", None, "al1/b")],
        "| F 153; TA .11 a), .12 a) | Form |":
            [("1029.8.21.16.11", None, "al1/a"), ("1029.8.21.16.12", None, "al1/a")],
        "TA .13 al. 2 e), .13 al. 2 f); IP":
            [("1029.8.21.16.13", None, "al2/e"), ("1029.8.21.16.13", None, "al2/f")],
        "[TA s. 1029.8.21.16.3 c), e), j) and 1029.8.21.16.4 k)]":
            [("1029.8.21.16.3", None, "al1/c"), ("1029.8.21.16.3", None, "al1/e"),
             ("1029.8.21.16.3", None, "al1/j"), ("1029.8.21.16.4", None, "al1/k")],
        "TA .11 b), .11 al. 2, .12 b)":
            [("1029.8.21.16.11", None, "al1/b"), ("1029.8.21.16.11", None, "al2"),
             ("1029.8.21.16.12", None, "al1/b")],
        "(TA .1 to .5, .22 to .31).":
            [("1029.8.21.16.1", "1029.8.21.16.5", None), ("1029.8.21.16.22", "1029.8.21.16.31", None)],
        "TA s. 752.0.0.1 and 750.2]": [("752.0.0.1", None, None), ("750.2", None, None)],
        "[TA, S.Q. 2025, c. 35, s. 94, par. 2]": [],
        "- TA = Taxation Act, sections 1029.8.21.16.1 to 1029.8.21.16.31": [],
        "ITA s. 127(10.2) and ITA s. 127.1(2)": [],
        "see [TA] and RA p. A.5": [],
    }
    failed = 0
    for text, want in cases.items():
        got = [(a, b, p) for _, a, b, p in find_citations(text)]
        if got != want:
            failed += 1
            print("FAILED:", repr(text), "\n  got ", got, "\n  want", want)
    print(f"self-test: {len(cases) - failed} of {len(cases)} cases pass")
    return 1 if failed else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--index", help="path of a checkout of lean-qc-law")
    ap.add_argument("--report", help="write the report to this file (path from the project root)")
    ap.add_argument("--self-test", action="store_true", help="test the citation reader")
    args = ap.parse_args()
    if args.self_test:
        sys.exit(self_test())
    if not args.index:
        ap.error("--index is necessary")
    sys.exit(run(args.index, args.report))
