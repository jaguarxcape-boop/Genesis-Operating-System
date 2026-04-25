import os
import django
import sqlite3

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

def list_all_tables():
    db_path = 'Website_Portal/db.sqlite3'
    print(f"Checking database at: {os.path.abspath(db_path)}")
    print(f"Size: {os.path.getsize(db_path)} bytes")
    
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    tables = cursor.fetchall()
    print("\nTables in database:")
    for table in tables:
        name = table[0]
        cursor.execute(f"SELECT count(*) FROM {name}")
        count = cursor.fetchone()[0]
        if count > 0:
            print(f"  {name}: {count} records")
    conn.close()

if __name__ == "__main__":
    list_all_tables()
