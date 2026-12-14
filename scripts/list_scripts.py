"""Generate a Markdown inventory of runnable project scripts and their docs."""

from __future__ import annotations

import argparse
import ast
import json
import os
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'docs' / 'SCRIPT_INVENTORY.md'
SCRIPT_EXTENSIONS = {'.py', '.js', '.mjs', '.cjs', '.ps1', '.sh', '.bat', '.cmd'}
EXCLUDED_DIRS = {
    '.git', '.next', '.venv', 'build', 'dist', 'node_modules', '__pycache__',
    'site-packages', 'venv',
}
SCRIPT_ROOTS = (
    'scripts',
    'management/scripts',
    'PortalFrontEnd/scripts',
    'Website_Portal/lessons/management/commands',
    'Website_Portal/scratch',
    'scratch',
)
DOC_FILENAMES = ('README.md', 'DOCUMENTATION.md', 'USAGE.md')


def relative(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def markdown_link(path: Path, from_dir: Path) -> str:
    target = os.path.relpath(path, from_dir).replace(os.sep, '/')
    return f'[{relative(path)}]({target})'


def clean_cell(value: str) -> str:
    return ' '.join(str(value).replace('|', r'\|').split())


def python_summary(path: Path, source: str) -> str:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return ''

    summary = ast.get_docstring(tree)
    if summary:
        return summary.splitlines()[0].strip()

    for node in ast.walk(tree):
        if not isinstance(node, ast.ClassDef) or node.name != 'Command':
            continue
        for statement in node.body:
            if isinstance(statement, ast.Assign):
                names = [target.id for target in statement.targets if isinstance(target, ast.Name)]
                if 'help' in names and isinstance(statement.value, ast.Constant) and isinstance(statement.value.value, str):
                    return statement.value.value.strip()
    return ''


def header_summary(path: Path) -> str:
    try:
        source = path.read_text(encoding='utf-8-sig')
    except (OSError, UnicodeError):
        return ''

    if path.suffix.lower() == '.py':
        return python_summary(path, source)

    for line in source.splitlines()[:24]:
        value = line.strip()
        if not value or value.startswith('#!'):
            continue
        if value.startswith(('#', '//', '/*', '*')):
            value = value.lstrip('#/* ').strip().rstrip('*/ ')
            if value:
                return value[:180]
            continue
        break
    return ''


def related_docs(path: Path) -> list[Path]:
    docs = []
    candidates = [path.with_suffix('.md')]
    current = path.parent
    for _ in range(4):
        candidates.extend(current / name for name in DOC_FILENAMES)
        if current == ROOT:
            break
        current = current.parent

    seen = set()
    for candidate in candidates:
        try:
            resolved = candidate.resolve()
            resolved.relative_to(ROOT)
        except (OSError, ValueError):
            continue
        if resolved.is_file() and resolved not in seen and resolved != OUTPUT.resolve():
            docs.append(resolved)
            seen.add(resolved)
    return docs


def discover_files(base: Path) -> list[Path]:
    found = []
    if not base.exists():
        return found
    for current, directories, filenames in os.walk(base):
        directories[:] = sorted(name for name in directories if name not in EXCLUDED_DIRS)
        current_path = Path(current)
        for filename in filenames:
            path = current_path / filename
            if path.suffix.lower() in SCRIPT_EXTENSIONS and path.name != '__init__.py':
                found.append(path)
    return found


def discover_management_commands(base: Path) -> list[Path]:
    found = []
    if not base.exists():
        return found
    for current, directories, filenames in os.walk(base):
        directories[:] = sorted(name for name in directories if name not in EXCLUDED_DIRS)
        current_path = Path(current)
        if current_path.name != 'commands' or current_path.parent.name != 'management':
            continue
        found.extend(
            current_path / filename
            for filename in filenames
            if (current_path / filename).suffix.lower() in SCRIPT_EXTENSIONS
            and filename != '__init__.py'
        )
    return found


def category_for(path: Path) -> str:
    parts = path.relative_to(ROOT).parts
    if len(parts) >= 3 and parts[-3:-1] == ('management', 'commands'):
        return 'Django management commands'
    if parts[:2] == ('PortalFrontEnd', 'scripts'):
        return 'Frontend build and maintenance scripts'
    if parts[:2] == ('management', 'scripts'):
        return 'Management utilities'
    if parts[0] == 'scripts':
        return 'Repository scripts'
    if parts[0] == 'Website_Portal' and len(parts) > 1 and parts[1] == 'scratch':
        return 'Website Portal scratch scripts'
    if parts[0] == 'scratch':
        return 'Root scratch scripts'
    return 'Standalone project scripts'


def script_entries() -> dict[str, list[dict[str, str]]]:
    paths = set()
    for relative_root in SCRIPT_ROOTS:
        paths.update(discover_files(ROOT / relative_root))

    paths.update(discover_management_commands(ROOT / 'Website_Portal'))
    paths.update((ROOT / 'write_css.py', ROOT / 'Website_Portal' / 'manage.py'))
    paths = {path for path in paths if path.is_file()}
    grouped: dict[str, list[dict[str, str]]] = {}

    for path in sorted(paths, key=lambda item: relative(item).casefold()):
        docs = related_docs(path)
        summary = header_summary(path)
        documentation = ', '.join(markdown_link(doc, OUTPUT.parent) for doc in docs)
        if not documentation:
            documentation = 'Inline script header' if summary else '**Needs documentation**'
        grouped.setdefault(category_for(path), []).append({
            'name': path.name,
            'path': relative(path),
            'summary': summary or 'Purpose is not stated in the script header.',
            'documentation': documentation,
        })

    for package in (ROOT / 'package.json', ROOT / 'PortalFrontEnd' / 'package.json'):
        if not package.is_file():
            continue
        try:
            scripts = json.loads(package.read_text(encoding='utf-8')).get('scripts', {})
        except (OSError, UnicodeError, json.JSONDecodeError):
            continue
        package_group = f'Package commands ({relative(package).rsplit("/", 1)[0] or "."})'
        for name, command in sorted(scripts.items()):
            grouped.setdefault(package_group, []).append({
                'name': f'npm run {name}',
                'path': relative(package),
                'summary': f'`{command}`',
                'documentation': 'Package command; add a description to the package documentation.',
            })

    return grouped


def render_inventory() -> str:
    groups = script_entries()
    total = sum(len(entries) for entries in groups.values())
    undocumented = sum(
        entry['documentation'] == '**Needs documentation**'
        for entries in groups.values()
        for entry in entries
    )
    lines = [
        '# Script and Command Inventory',
        '',
        '> Generated by `scripts/list_scripts.py`.',
        '',
        f'This inventory covers **{total}** script files and package commands in the repository script folders, Django command folders, scratch folders, and package manifests. Vendor folders and build outputs are excluded.',
        '',
        '"Needs documentation" means the script has no clear purpose in its header and no nearby usage document was found.',
        '',
        f'**Documentation gaps:** {undocumented} entries have no header purpose or nearby documentation.',
        '',
        '## Refresh this inventory',
        '',
        '```powershell',
        'python scripts/list_scripts.py',
        'python scripts/list_scripts.py --stdout',
        'python scripts/list_scripts.py --output docs/ANOTHER_INVENTORY.md',
        '```',
        '',
    ]

    for category, entries in sorted(groups.items()):
        lines.extend((f'## {category}', '', '| Script | Purpose or command | Documentation |', '|---|---|---|'))
        for entry in entries:
            script = f'[{entry["name"]}](../{entry["path"]})'
            lines.append(
                f'| {script} | {clean_cell(entry["summary"])} | {entry["documentation"]} |'
            )
        lines.append('')
    return '\n'.join(lines).rstrip() + '\n'


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stdout', action='store_true', help='Print the inventory instead of writing the Markdown file.')
    parser.add_argument('--output', type=Path, default=OUTPUT, help='Output Markdown path (default: docs/SCRIPT_INVENTORY.md).')
    options = parser.parse_args()
    content = render_inventory()

    if options.stdout:
        print(content, end='')
    else:
        output = options.output if options.output.is_absolute() else ROOT / options.output
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(content, encoding='utf-8')
        print(f'Wrote {relative(output.resolve()) if output.resolve().is_relative_to(ROOT) else output}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
