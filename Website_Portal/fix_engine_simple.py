"""Simple whitespace fixer for cashier_engine.py"""
import sys

fp = "finance/cashier_engine.py"
lines = open(fp, "r").readlines()

changed = False
for i, line in enumerate(lines):
    # Fix line 153: fix over-indented @staticmethod before close_session
    if line.strip() == "@staticmethod" and i + 1 < len(lines) and "@transaction.atomic" in lines[i + 1] and "def close_session" in lines[i + 2]:
        if line != "    @staticmethod\n":
            lines[i] = "    @staticmethod\n"
            print(f"Fixed @staticmethod at line {i+1}")
            changed = True

    # Fix FinancialAuditLog.objects.create indentation in close_session
    # It is over-indented (24 spaces instead of 8)
    if "FinancialAuditLog.objects.create(" in line and line.startswith("                        FinancialAuditLog"):
        lines[i] = "        FinancialAuditLog.objects.create(\n"
        print(f"Fixed FinancialAuditLog indent at line {i+1}")
        changed = True

if changed:
    open(fp, "w").writelines(lines)
    print("✅ File written")
    # Now verify it compiles
    try:
        content = open(fp, "r").read()
        compile(content, fp, "exec")
        print("✅ Compiles OK")
    except IndentationError as e:
        print(f"❌ Still broken: {e}")
        sys.exit(1)
else:
    print("No changes made — checking compilation...")
    try:
        content = open(fp, "r").read()
        compile(content, fp, "exec")
        print("✅ Already compiles OK")
    except IndentationError as e:
        print(f"❌ IndentationError: {e}")
        sys.exit(1)