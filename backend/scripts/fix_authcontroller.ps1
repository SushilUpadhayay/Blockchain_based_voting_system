$f = 'backend\src\controllers\authController.js'
$lines = Get-Content $f
$keep = @($lines[0..35]) + @($lines[419..($lines.Length-1)])
$keep | Set-Content $f -Encoding UTF8
Write-Host "Done. Lines now: $($keep.Count)"
