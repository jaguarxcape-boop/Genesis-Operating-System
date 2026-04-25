import os

def find_table_lines(sql_file, table_name="`subject`"):
    if not os.path.exists(sql_file):
        return f"File {sql_file} not found"
        
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        for line_num, line in enumerate(f, 1):
            if f"CREATE TABLE IF NOT EXISTS {table_name}" in line or f"CREATE TABLE {table_name}" in line:
                print(f"Table {table_name} definition starts at line {line_num}")
                return line_num
    return None

if __name__ == "__main__":
    sql_path = 'Website_Portal/schoolinfo.sql'
    if not os.path.exists(sql_path):
        sql_path = 'schoolinfo.sql'
        
    find_table_lines(sql_path, "`subject`")
    find_table_lines(sql_path, "`teacher_subject`")
