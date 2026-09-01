"""Fix CloseSession.jsx variable name references."""
filepath = r"C:\Users\user\Documents\GitHub\Genesis-Operating-System-master\PortalFrontEnd\src\pages\Finance\Cashier\CloseSession.jsx"
content = open(filepath, "r").read()

# Rename variables to match the new component logic
content = content.replace("isBalanced", "isOverallBalanced")
content = content.replace("isShort", "cashIsShort")
content = content.replace("isOver", "cashIsOver")

# Rename generic 'variance' to 'cashVariance'
content = content.replace("${variance > 0", "${cashVariance > 0")
content = content.replace("Math.abs(variance).toFixed", "Math.abs(cashVariance).toFixed")

# Fix the panel title
content = content.replace(
    '<h3 className="cashier-panel-title">Variance</h3>',
    '<h3 className="cashier-panel-title">Cash Variance</h3>',
)

open(filepath, "w").write(content)
print("CloseSession.jsx updated")

# Verify no remaining old references
for old_var in ["isBalanced", "isShort", "isOver"]:
    if old_var in content:
        print(f"WARNING: '{old_var}' still found in file!")
    else:
        print(f"No more references to '{old_var}'")

# Check for unresolved 'variance' (not cashVariance)
import re
remaining = re.findall(r'(?<!cash)Variance', content)
if remaining:
    print(f"WARNING: Found 'Variance' without 'cash' prefix: {remaining[:5]}")
else:
    print("All 'Variance' references are prefixed with 'cash'")


