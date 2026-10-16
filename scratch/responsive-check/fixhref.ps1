$dir = $PSScriptRoot
$p = Join-Path $dir 'index_fixed.html'
$t = Get-Content $p -Raw
$t = $t -replace '../../PortalFrontEnd/src/scratch/responsive-check/css_fixed.css', 'css_fixed.css'
Set-Content $p -Value $t -Encoding UTF8
Write-Host ('href now: ' + ((Select-String -Path $p -Pattern 'css_fixed' | ForEach-Object { $_.Line.Trim() }) -join ' | '))
Write-Host ('probe script present: ' + ($t -match 'postMessage'))
Write-Host ('report points to fixed: ' + ((Get-Content (Join-Path $dir 'report_fixed.html') -Raw) -match 'index_fixed\.html'))
Write-Host ('shot points to fixed: ' + ((Get-Content (Join-Path $dir 'shot_fixed.html') -Raw) -match 'index_fixed\.html'))