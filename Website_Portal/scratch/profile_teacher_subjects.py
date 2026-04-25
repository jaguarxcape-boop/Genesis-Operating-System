import os
import re
from collections import Counter

def profile_teacher_subjects(sql_file):
    sessions = Counter()
    if not os.path.exists(sql_file):
        return f"File {sql_file} not found"
        
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        in_table = False
        for line in f:
            if 'INSERT INTO `teacher_subject` ' in line:
                in_table = True
                continue
            if in_table:
                # Find all session codes like '20131', '20253'
                matches = re.findall(r"'\d{5}'", line)
                for session in matches:
                    sessions[session.strip("'")] += 1
                if line.endswith(';'):
                    in_table = False
                    
    return sessions

if __name__ == "__main__":
    sql_path = 'Website_Portal/schoolinfo.sql'
    if not os.path.exists(sql_path):
        sql_path = 'schoolinfo.sql'
        
    print(f"Profiling teacher_subject sessions in {sql_path}...")
    session_counts = profile_teacher_subjects(sql_path)
    print("Session counts:")
    for session, count in sorted(session_counts.items(), reverse=True):
        print(f"{session}: {count}")
