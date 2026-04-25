import re

def list_tables(sql_file):
    tables = []
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        for line in f:
            if line.startswith('CREATE TABLE'):
                match = re.search(r'`([^`]+)`', line)
                if match:
                    tables.append(match.group(1))
    return tables

if __name__ == "__main__":
    tables = list_tables('Website_Portal/schoolinfo.sql')
    print("Tables found in schoolinfo.sql:")
    for t in tables:
        print(f"- {t}")
