Set-Location "$PSScriptRoot\Website_Portal"
python manage.py check *>&1 | Out-File -Encoding utf8 "$PSScriptRoot\check_out.txt"
"EXITCODE=$LASTEXITCODE" | Out-File -Encoding utf8 -Append "$PSScriptRoot\check_out.txt"
