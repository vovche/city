"""The stages of build_data.py share one namespace, so a renamed variable fails only minutes into a
build. This check reads all stages as one program and reports names nobody defines."""
import builtins
import symtable
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import build_data  # noqa: E402


def undefined():
    top = symtable.symtable(build_data.source(), 'stages', 'exec')
    defined = {s.get_name() for s in top.get_symbols() if s.is_assigned() or s.is_imported() or s.is_namespace()}
    known = defined | set(dir(builtins)) | {'__file__'}
    missing = {}

    def walk(table):
        for symbol in table.get_symbols():
            name = symbol.get_name()
            free = symbol.is_global() if table is not top else symbol.is_referenced()
            if free and name not in known:
                missing.setdefault(name, table.get_name())
            elif symbol.is_declared_global() and symbol.is_assigned():
                known.add(name)
        for child in table.get_children():
            walk(child)

    walk(top)
    return missing


if __name__ == '__main__':
    problems = undefined()
    for name, where in sorted(problems.items()):
        print(f'undefined name {name} (used in {where})')
    sys.exit(1 if problems else 0)
