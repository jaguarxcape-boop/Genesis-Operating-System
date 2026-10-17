$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$outputDirectory = Join-Path $PSScriptRoot 'output'
New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
Set-Location (Join-Path $repoRoot 'Website_Portal')
$outputFile = Join-Path $outputDirectory 'check_out.txt'
python manage.py check *>&1 | Out-File -Encoding utf8 $outputFile
$exitCode = $LASTEXITCODE
"EXITCODE=$exitCode" | Out-File -Encoding utf8 -Append $outputFile
exit $exitCode
