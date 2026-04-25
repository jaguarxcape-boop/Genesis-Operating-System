import os

def find_code_definition(sql_file, code="'J01'"):
    if not os.path.exists(sql_file):
        return f"File {sql_file} not found"
        
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        for line_num, line in enumerate(f, 1):
            if code in line and 'teacher_subject' not in line:
                print(f"Line {line_num}: {line[:500].strip()}")
                # Also print surrounding lines briefly
                return True
    return False

if __name__ == "__main__":
    sql_path = 'Website_Portal/schoolinfo.sql'
    if not os.path.exists(sql_path):
        sql_path = 'schoolinfo.sql'
        
    print(f"Searching for 'J01' in {sql_path}...")
    found = find_code_definition(sql_path)
    if not found:
        print("Code not found outside teacher_subject")
