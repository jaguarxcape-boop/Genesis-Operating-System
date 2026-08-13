import sys

path = 'c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/api_urls.py'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace('"teacher/', '"staff/')

with open(path, 'w', encoding='utf-8') as f:
    f.write(content)

print("Replaced 'teacher/' with 'staff/' successfully.")
