
import os

def extract_schemas_efficiently(sql_file, output_file):
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f, \
         open(output_file, 'w', encoding='utf-8') as f_out:
        
        in_create_table = False
        table_name = ""
        schema_lines = []
        
        # To store first insert values
        first_inserts = {}
        
        for line in f:
            # Check for CREATE TABLE
            if 'CREATE TABLE IF NOT EXISTS' in line:
                in_create_table = True
                # Extract table name
                parts = line.split('`')
                if len(parts) >= 2:
                    table_name = parts[1]
                schema_lines = [line.strip()]
                continue
            
            if in_create_table:
                schema_lines.append(line.strip())
                if ');' in line:
                    in_create_table = False
                    f_out.write(f"--- Table: {table_name} ---\n")
                    f_out.write("\n".join(schema_lines) + "\n\n")
                    table_name = ""
                    schema_lines = []
                continue
            
            # Check for INSERT INTO (only first line for each table)
            if 'INSERT INTO' in line:
                parts = line.split('`')
                if len(parts) >= 2:
                    t_name = parts[1]
                    if t_name not in first_inserts:
                        f_out.write(f"SAMPLE DATA FOR {t_name}:\n")
                        # Get the values part
                        values_start = line.find('VALUES')
                        if values_start != -1:
                            # Just write the line (it might contain many rows, but we just want a sample)
                            # We limit the length to avoid massive output
                            f_out.write(line[:1000] + "...\n")
                        f_out.write("-" * 40 + "\n\n")
                        first_inserts[t_name] = True

if __name__ == "__main__":
    print("Processing schoolinfo.sql...")
    extract_schemas_efficiently('Website_Portal/schoolinfo.sql', 'Website_Portal/scratch/schoolinfo_schemas.txt')
    print("Processing schoolass.sql...")
    extract_schemas_efficiently('Website_Portal/schoolass.sql', 'Website_Portal/scratch/schoolass_schemas.txt')
    print("Done.")
