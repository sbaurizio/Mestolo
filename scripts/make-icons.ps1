# Draws the Mestolo logo (ladle on dark brown) as PNG files for the web app and the Android app.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\make-icons.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$bg = [System.Drawing.Color]::FromArgb(255, 0x3A, 0x2D, 0x29)
$handle = [System.Drawing.Color]::FromArgb(255, 0xFF, 0xDB, 0xD0)
$bowl = [System.Drawing.Color]::FromArgb(255, 0xFF, 0xB5, 0x9E)

# $rounded: rounded-square icon with transparent corners; otherwise a full square (maskable / adaptive).
# $glyph: share of the canvas used by the 100-unit logo drawing.
function Save-Icon([string]$path, [int]$size, [bool]$rounded, [double]$glyph, [bool]$withBg = $true) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  if ($withBg) {
    $brush = New-Object System.Drawing.SolidBrush $bg
    if ($rounded) {
      $r = $size * 0.3
      $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
      $gp.AddArc(0, 0, 2 * $r, 2 * $r, 180, 90)
      $gp.AddArc($size - 2 * $r, 0, 2 * $r, 2 * $r, 270, 90)
      $gp.AddArc($size - 2 * $r, $size - 2 * $r, 2 * $r, 2 * $r, 0, 90)
      $gp.AddArc(0, $size - 2 * $r, 2 * $r, 2 * $r, 90, 90)
      $gp.CloseFigure()
      $g.FillPath($brush, $gp)
    } else {
      $g.FillRectangle($brush, 0, 0, $size, $size)
    }
  }

  $u = $size * ($glyph / 100.0) / 100.0
  $o = ($size - 100 * $u) / 2.0
  $pen = New-Object System.Drawing.Pen $handle, (8 * $u)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($pen, [float]($o + 56 * $u), [float]($o + 58 * $u), [float]($o + 74 * $u), [float]($o + 18 * $u))
  $bowlBrush = New-Object System.Drawing.SolidBrush $bowl
  $g.FillPie($bowlBrush, [float]($o + 22 * $u), [float]($o + 38 * $u), [float](40 * $u), [float](40 * $u), 0, 180)

  $dir = Split-Path -Parent $path
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

$web = Join-Path $root 'public\icons'
Save-Icon (Join-Path $web 'icon-192.png') 192 $true 100
Save-Icon (Join-Path $web 'icon-512.png') 512 $true 100
Save-Icon (Join-Path $web 'maskable-512.png') 512 $false 70
Save-Icon (Join-Path $web 'apple-touch-icon.png') 180 $false 80

# Android launcher icons, written only once the Android project exists.
$res = Join-Path $root 'android\app\src\main\res'
if (Test-Path $res) {
  $sizes = @{ 'mdpi' = 48; 'hdpi' = 72; 'xhdpi' = 96; 'xxhdpi' = 144; 'xxxhdpi' = 192 }
  foreach ($k in $sizes.Keys) {
    $s = $sizes[$k]
    $d = Join-Path $res "mipmap-$k"
    Save-Icon (Join-Path $d 'ic_launcher.png') $s $true 100
    Save-Icon (Join-Path $d 'ic_launcher_round.png') $s $false 70
    # Adaptive icon foreground: 108dp canvas, logo kept inside the 66dp safe zone.
    Save-Icon (Join-Path $d 'ic_launcher_foreground.png') ([int]($s * 2.25)) $false 80 $false
  }
  # Launch screen: replace Capacitor's default splash images, keeping each file's size.
  foreach ($f in Get-ChildItem -Path $res -Recurse -Filter 'splash.png') {
    $old = [System.Drawing.Image]::FromFile($f.FullName)
    $w = $old.Width; $h = $old.Height
    $old.Dispose()
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::FromArgb(255, 0xFF, 0xF8, 0xF5))
    $g.Dispose()
    $tmp = Join-Path $env:TEMP 'mestolo-splash-logo.png'
    $side = [int]([Math]::Min($w, $h) * 0.28)
    Save-Icon $tmp $side $true 100
    $logo = [System.Drawing.Image]::FromFile($tmp)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.DrawImage($logo, [int](($w - $side) / 2), [int](($h - $side) / 2), $side, $side)
    $g.Dispose(); $logo.Dispose()
    Remove-Item $tmp
    $bmp.Save($f.FullName, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
  }
  Write-Output 'Android icons written'
}
Write-Output 'Web icons written'
