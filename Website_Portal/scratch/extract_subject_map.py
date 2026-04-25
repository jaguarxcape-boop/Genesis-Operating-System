import re
import os

def get_subject_map(sql_file):
    subject_map = {}
    if not os.path.exists(sql_file):
        return {"error": f"File {sql_file} not found"}
        
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        in_subject_insert = False
        for line in f:
            if 'INSERT INTO `subject`' in line:
                in_subject_insert = True
                # Extract values from this line if it contains them
                values_part = line.split('VALUES')[-1]
                rows = re.findall(r"\('([^']+)',\s*'([^']+)'", values_part)
                for code, name in rows:
                    subject_map[code] = name
            elif in_subject_insert:
                if line.startswith('INSERT INTO') or line.startswith('--') or line.strip() == '':
                    in_subject_insert = False
                    if 'INSERT INTO `subject`' in line:
                        in_subject_insert = True
                
                rows = re.findall(r"\('([^']+)',\s*'([^']+)'", line)
                for code, name in rows:
                    subject_map[code] = name
                    
    return subject_map

if __name__ == "__main__":
    sql_path = 'Website_Portal/schoolinfo.sql'
    if not os.path.exists(sql_path):
        # try parent
        sql_path = 'schoolinfo.sql'
        
    s_map = get_subject_map(sql_path)
    print("Subject Code Map Result Type:", type(s_map))
    if "error" in s_map:
        print(s_map["error"])
    else:
        print("Subject Code Map:")
        for code, name in sorted(s_map.items()):
            print(f"{code}: {name}")
