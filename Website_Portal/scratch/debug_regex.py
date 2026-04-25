import re

pattern = re.compile(r"INSERT INTO `?(\w+)`?\s*\((.*?)\)\s+VALUES", re.IGNORECASE)

counts = {}
with open('schoolinfo.sql', 'r', encoding='utf-8', errors='ignore') as f:
    for i, line in enumerate(f):
        match = pattern.search(line)
        if match:
            table = match.group(1)
            counts[table] = counts.get(table, 0) + 1
        if i > 10000: break

print(counts)
