$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$outputDirectory = Join-Path $PSScriptRoot 'output'
New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
Set-Location (Join-Path $repoRoot 'Website_Portal')
$out = Join-Path $outputDirectory 'tests_out.txt'
"" | Out-File -Encoding utf8 $out
python manage.py test academics.tests.test_finalized_visibility academics.tests.test_current_placement students.test_step3_security attendance --verbosity=2 *>&1 | Out-File -Encoding utf8 -Append $out
$exitCode = $LASTEXITCODE
"EXITCODE=$exitCode" | Out-File -Encoding utf8 -Append $out
exit $exitCode
