Set-Location "$PSScriptRoot\Website_Portal"
$out = "$PSScriptRoot\tests_out.txt"
"" | Out-File -Encoding utf8 $out
python manage.py test academics.tests.test_finalized_visibility academics.tests.test_current_placement students.test_step3_security attendance --verbosity=2 *>&1 | Out-File -Encoding utf8 -Append $out
"EXITCODE=$LASTEXITCODE" | Out-File -Encoding utf8 -Append $out
