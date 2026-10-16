$dir = $PSScriptRoot
Set-Location $dir

# ---- css_fixed2.css = re-ordered CSS + min-width:0 allowance on the rail chain
$fixed = Get-Content (Join-Path $dir 'css_fixed.css')
$extra = @(
  '',
  '/* PROBE ONLY: allow the rail / keypad scrollers to shrink below content size */',
  '@media (max-width: 1080px) {',
  '  .daily-workspace-grid,',
  '  .daily-table-card,',
  '  .daily-table-card-workspace,',
  '  .daily-quicktap-rail,',
  '  .quick-keypad-panel,',
  '  .quick-keypad-strip,',
  '  .keypad-buttons-scroll,',
  '  .marking-flow-header,',
  '  .search-filter-bar,',
  '  .toolbar-quick-buttons,',
  '  .table-footer-actions { min-width: 0; }',
  '  .toolbar-quick-buttons { flex-wrap: wrap; }',
  '  .table-footer-actions { flex-wrap: wrap; gap: 8px; }',
  '  .marking-flow-header { flex-direction: column; align-items: stretch; }',
  '  .daily-table-card, .analytics-card { padding: 16px; }',
  '  .daily-header-card { padding: 16px; }',
  '  .search-filter-bar input { padding-right: 88px; }',
  '  .btn-daily, .btn-mini-quick { min-height: 44px; }',
  '}'
)
Set-Content (Join-Path $dir 'css_fixed2.css') -Value ($fixed + $extra) -Encoding UTF8
Write-Host 'css_fixed2.css written'

# ---- page + harness copies
$idx = Get-Content (Join-Path $dir 'index_fixed.html') -Raw
Set-Content (Join-Path $dir 'index_fixed2.html') -Value ($idx -replace 'href="css_fixed\.css"', 'href="css_fixed2.css"') -Encoding UTF8

$rep = Get-Content (Join-Path $dir 'report.html') -Raw
Set-Content (Join-Path $dir 'report_fixed2.html') -Value ($rep -replace 'src="index\.html"', 'src="index_fixed2.html"') -Encoding UTF8

$shot = Get-Content (Join-Path $dir 'shot.html') -Raw
Set-Content (Join-Path $dir 'shot_fixed2.html') -Value ($shot -replace 'index\.html\?noprobe', 'index_fixed2.html?noprobe') -Encoding UTF8

Write-Host ('fixed2 page links: ' + ((Select-String -Path (Join-Path $dir 'index_fixed2.html') -Pattern 'css_fixed2' | ForEach-Object { $_.Line.Trim() }) -join ' | '))