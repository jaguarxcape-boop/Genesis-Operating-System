$dir = $PSScriptRoot
Set-Location $dir

# 1. page copy that links the re-ordered CSS
$idx = Get-Content (Join-Path $dir 'index.html') -Raw
$fixed = $idx -replace 'pages/Staff/DailyAssessments/DailyAssessmentManager\.css', 'scratch/responsive-check/css_fixed.css'
Set-Content (Join-Path $dir 'index_fixed.html') -Value $fixed -Encoding UTF8
Write-Host 'index_fixed.html written'

# 2. report harness pointing at the fixed page
$rep = Get-Content (Join-Path $dir 'report.html') -Raw
$repFixed = $rep -replace 'src="index\.html"', 'src="index_fixed.html"'
Set-Content (Join-Path $dir 'report_fixed.html') -Value $repFixed -Encoding UTF8
Write-Host 'report_fixed.html written'

# 3. screenshot harness pointing at the fixed page
$shot = Get-Content (Join-Path $dir 'shot.html') -Raw
$shotFixed = $shot -replace 'index\.html\?noprobe', 'index_fixed.html?noprobe'
Set-Content (Join-Path $dir 'shot_fixed.html') -Value $shotFixed -Encoding UTF8
Write-Host 'shot_fixed.html written'

# sanity: confirm the href rewrite took effect
Write-Host ('fixed page links: ' + ((Select-String -Path (Join-Path $dir 'index_fixed.html') -Pattern 'stylesheet' | ForEach-Object { $_.Line.Trim() }) -join ' | '))