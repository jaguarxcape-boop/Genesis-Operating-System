Add-Type -AssemblyName System.Drawing
$dir = $PSScriptRoot
Set-Location $dir

function Crop-Zoom($srcFile, $x, $y, $w, $h, $scale, $outFile) {
  $src = [System.Drawing.Image]::FromFile((Join-Path $dir $srcFile))
  $dw = [int]($w * $scale); $dh = [int]($h * $scale)
  $bmp = New-Object System.Drawing.Bitmap $dw, $dh
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $g.DrawImage($src, (New-Object System.Drawing.Rectangle 0,0,$dw,$dh), (New-Object System.Drawing.Rectangle $x,$y,$w,$h), [System.Drawing.GraphicsUnit]::Pixel)
  $bmp.Save((Join-Path $dir $outFile), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $src.Dispose()
  Write-Host "wrote $outFile"
}

# keypad rail region (right side) from the mid-page shot at 425px
Crop-Zoom 's425_mid.png' 200 0 200 260 3 'zoom_keypad.png'
# footer action buttons region at 425px
Crop-Zoom 's425_mid.png' 20 320 300 80 3 'zoom_footer.png'
# search bar region at 425px (from the top shot)
Crop-Zoom 's425_top.png' 20 870 425 60 2 'zoom_search.png'

# Build a copy of the page CSS with the <=1080px block moved to the END,
# to prove the source-order override is the root cause.
$cssPath = Join-Path $dir '..\..\PortalFrontEnd\src\pages\Staff\DailyAssessments\DailyAssessmentManager.css'
$lines = Get-Content $cssPath
$block = $lines[485..554]          # lines 486..555 (1-based) = the @media block
$before = $lines[0..484]           # lines 1..485
$after = $lines[555..($lines.Count - 1)]  # lines 556..end
$new = @()
$new += '/* AUTO-GENERATED PROBE COPY: <=1080px block moved to the end of the file */'
$new += $before
$new += $after
$new += ''
$new += $block
Set-Content -Path (Join-Path $dir 'css_fixed.css') -Value $new -Encoding UTF8
Write-Host "css_fixed.css lines: $($new.Count) (original $($lines.Count))"
Write-Host "first line of moved block: $($block[0])"
Write-Host "last line of moved block: $($block[-1])"