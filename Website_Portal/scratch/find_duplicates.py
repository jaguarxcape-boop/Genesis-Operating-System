import os
import ast
from collections import defaultdict

def analyze_directory(directory):
    function_bodies = defaultdict(list)
    function_names = defaultdict(list)
    
    for root, _, files in os.walk(directory):
        for file in files:
            if file.endswith('.py') and not file.startswith('test') and not file.startswith('migrations'):
                path = os.path.join(root, file)
                try:
                    with open(path, 'r', encoding='utf-8') as f:
                        content = f.read()
                        
                    tree = ast.parse(content)
                    for node in ast.walk(tree):
                        if isinstance(node, ast.FunctionDef):
                            # Get the function body code
                            body_code = ast.get_source_segment(content, node)
                            
                            # Simplify the body for comparison (remove docstrings, comments, whitespace)
                            # Actually, just comparing the exact AST dump or string without docstrings might be easier
                            # For simplicity, let's just group by function name first to see if there are identically named functions
                            function_names[node.name].append((path, node.lineno))
                            
                            # Also group by exact body (ignoring the function name/def line)
                            if len(node.body) > 1 or (len(node.body) == 1 and not isinstance(node.body[0], ast.Expr) or not isinstance(getattr(node.body[0], 'value', None), ast.Str)):
                                # Strip the first line (def ...) and docstring
                                body_lines = [ast.get_source_segment(content, b) for b in node.body if not (isinstance(b, ast.Expr) and isinstance(getattr(b, 'value', None), ast.Constant) and isinstance(b.value.value, str))]
                                body_str = '\n'.join(str(b) for b in body_lines if b).strip()
                                if len(body_str) > 100: # Only look at non-trivial functions
                                    function_bodies[body_str].append((node.name, path, node.lineno))
                except Exception as e:
                    pass

    print("=== Duplicated Function Names (Potential Redundancy) ===")
    for name, locations in function_names.items():
        if len(locations) > 1:
            print(f"Function: {name}")
            for loc in locations:
                print(f"  - {loc[0]}:{loc[1]}")
                
    print("\n=== Duplicated Function Bodies ===")
    for body, locations in function_bodies.items():
        if len(locations) > 1:
            print(f"Identical logic found in {len(locations)} places:")
            for loc in locations:
                print(f"  - {loc[0]} at {loc[1]}:{loc[2]}")
            print("Snippet:")
            print(body[:200] + "...\n")

if __name__ == "__main__":
    analyze_directory(r"c:\Users\user\Documents\GitHub\Genesis-Operating-System-master\Website_Portal\finance")
