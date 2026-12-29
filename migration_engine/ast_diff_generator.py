#!/usr/bin/env python3
"""
AST-based Odoo source diff generator.

Compares model classes & fields across two local Odoo source directories
(e.g., odoo18/addons vs odoo19/addons) and generates upgrade-util style
migration stubs (add/remove/type-change/potential rename detection).

Usage:
    python3 ast_diff_generator.py --source /path/to/odoo19/addons --target /path/to/odoo20/addons --out diff_19_20.py
"""
import argparse
import ast
from pathlib import Path

FIELD_CALLS = {
    "Char", "Text", "Html", "Integer", "Float", "Monetary", "Boolean",
    "Date", "Datetime", "Binary", "Image", "Selection",
    "Many2one", "One2many", "Many2many", "Reference", "Json",
}


def extract_models(addons_dir: Path) -> dict[str, dict[str, str]]:
    models: dict[str, dict[str, str]] = {}
    for py_file in addons_dir.rglob("models/*.py"):
        try:
            tree = ast.parse(py_file.read_text(encoding="utf-8", errors="ignore"))
        except SyntaxError:
            continue
        for node in ast.walk(tree):
            if not isinstance(node, ast.ClassDef):
                continue
            model_name = None
            fields: dict[str, str] = {}
            for item in node.body:
                if isinstance(item, ast.Assign) and len(item.targets) == 1 and isinstance(item.targets[0], ast.Name):
                    target_name = item.targets[0].id
                    if target_name in ("_name", "_inherit") and isinstance(item.value, ast.Constant) and isinstance(item.value.value, str):
                        model_name = item.value.value
                    elif isinstance(item.value, ast.Call) and isinstance(item.value.func, ast.Attribute):
                        if item.value.func.attr in FIELD_CALLS:
                            fields[target_name] = item.value.func.attr
            if model_name and fields:
                models.setdefault(model_name, {}).update(fields)
    return models


def generate_script(source_dir: Path, target_dir: Path) -> str:
    src_models = extract_models(source_dir)
    dst_models = extract_models(target_dir)

    lines = [
        '"""Auto-generated AST diff migration script (upgrade-util style)."""',
        "from odoo.upgrade import util",
        "",
        "def migrate(cr, version):",
    ]
    changes = 0
    for model, dst_fields in sorted(dst_models.items()):
        src_fields = src_models.get(model, {})
        removed = sorted(set(src_fields) - set(dst_fields))
        added = sorted(set(dst_fields) - set(src_fields))
        changed = [f for f in sorted(set(src_fields) & set(dst_fields)) if src_fields[f] != dst_fields[f]]

        if removed or added or changed:
            lines.append(f"    # Model: {model}")
            for f in removed:
                lines.append(f"    # REMOVED field: {model}.{f} ({src_fields[f]})")
                changes += 1
            for f in added:
                lines.append(f"    # ADDED field: {model}.{f} ({dst_fields[f]})")
                changes += 1
            for f in changed:
                lines.append(
                    f"    # TYPE CHANGED: {model}.{f} ({src_fields[f]} -> {dst_fields[f]})"
                )
                changes += 1

    if changes == 0:
        lines.append("    pass  # No model/field diffs detected")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description="Generate Odoo migration stub via AST diff.")
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--target", required=True, type=Path)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    output = generate_script(args.source, args.target)
    if args.out:
        args.out.write_text(output, encoding="utf-8")
        print(f"Wrote {args.out}")
    else:
        print(output)


if __name__ == "__main__":
    main()
