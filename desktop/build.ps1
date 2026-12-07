$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $workspace 'household-finance/dist'
$output = Join-Path $workspace 'Household Finance Calculator.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$resources = foreach ($name in 'index.html','instructions.html','history.html','appearance.js','app.js','backup.js','savings.js','calculate.js','style.css') {
    '/resource:{0},{1}' -f (Join-Path $assets $name), $name
}
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /reference:System.Windows.Forms.dll "/out:$output" @resources (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Windows executable build failed.' }
