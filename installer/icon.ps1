# Draws agent/deskpilot.ico from the same shapes as web/public/icon.svg. Only needed when the icon changes.
param([string]$Out = (Join-Path $PSScriptRoot '..\agent\deskpilot.ico'))
Add-Type -AssemblyName System.Drawing
$sizes = 16, 20, 24, 32, 48, 256
$images = foreach ($size in $sizes) {
  $bmp = New-Object Drawing.Bitmap $size, $size, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.ScaleTransform($size / 64, $size / 64)
  $box = New-Object Drawing.Drawing2D.GraphicsPath
  $box.AddArc(0, 0, 28, 28, 180, 90); $box.AddArc(36, 0, 28, 28, 270, 90); $box.AddArc(36, 36, 28, 28, 0, 90); $box.AddArc(0, 36, 28, 28, 90, 90); $box.CloseFigure()
  $g.FillPath((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(15, 17, 21))), $box)
  $blue = [Drawing.Color]::FromArgb(91, 140, 255)
  $pen = New-Object Drawing.Pen $blue, $(if ($size -le 24) { 7 } else { 5 })
  $pen.StartCap = $pen.EndCap = 'Round'
  $g.DrawArc($pen, 14, 24, 36, 36, 180, 180)
  $g.DrawLine($pen, 32, 42, 41, 29)
  $g.FillEllipse((New-Object Drawing.SolidBrush $blue), 28, 38, 8, 8)
  $g.Dispose()
  $ms = New-Object IO.MemoryStream
  if ($size -eq 256) { $bmp.Save($ms, [Drawing.Imaging.ImageFormat]::Png) }
  else {
    # Small ones as plain bitmaps, which every part of Windows can read.
    $w = New-Object IO.BinaryWriter $ms
    $mask = [int]([Math]::Ceiling($size / 32) * 4) * $size
    $w.Write([int]40); $w.Write([int]$size); $w.Write([int]($size * 2)); $w.Write([int16]1); $w.Write([int16]32)
    $w.Write([int]0); $w.Write([int]($size * $size * 4 + $mask)); 1..4 | ForEach-Object { $w.Write([int]0) }
    for ($y = $size - 1; $y -ge 0; $y--) { for ($x = 0; $x -lt $size; $x++) { $w.Write($bmp.GetPixel($x, $y).ToArgb()) } }
    $w.Write((New-Object byte[] $mask))
  }
  , $ms.ToArray()
}
$file = New-Object IO.MemoryStream
$w = New-Object IO.BinaryWriter $file
$w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]$sizes.Count)
$at = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $b = [byte]($sizes[$i] % 256)
  $w.Write($b); $w.Write($b); $w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]32); $w.Write([int]$images[$i].Length); $w.Write([int]$at)
  $at += $images[$i].Length
}
foreach ($i in $images) { $w.Write([byte[]]$i) }
[IO.File]::WriteAllBytes([IO.Path]::GetFullPath($Out), $file.ToArray())
