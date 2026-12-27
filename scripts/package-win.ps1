param([switch]$Automation)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content -LiteralPath (Join-Path $root 'package.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$version = $config.version
$out = Join-Path $root $config.build.directories.output
$unpacked = Join-Path $out 'win-unpacked'
$product = $config.build.productName
if (!(Test-Path -LiteralPath (Join-Path $unpacked "$product.exe"))) { throw 'Missing packaged Electron app' }

# Embed the archive as a seekable resource. The launcher decompresses directly
# to its own temporary directory without first writing a second copy of the ZIP.
$archive = Join-Path $out "payload-$PID.zip"
$metadata = Join-Path $out "version-$PID.cs"
$exe = Join-Path $out "Shanhe-Binglue-$version-Windows.exe"
$flags = @()
if ($Automation) {
  $flags = @('/define:AUTOMATION')
  $test = New-Item -ItemType Directory -Force -Path (Join-Path $root 'test-results')
  $exe = Join-Path $test.FullName "Shanhe-Binglue-$version-Automation.exe"
}
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
Add-Type -AssemblyName System.IO.Compression.FileSystem
try {
  [IO.Compression.ZipFile]::CreateFromDirectory($unpacked, $archive)
  @"
using System.Reflection;
[assembly: AssemblyTitle("$product")]
[assembly: AssemblyProduct("$product")]
[assembly: AssemblyVersion("$version.0")]
[assembly: AssemblyFileVersion("$version.0")]
"@ | Set-Content -LiteralPath $metadata -Encoding UTF8
  & $compiler @flags /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 `
    "/out:$exe" "/win32icon:$root\build\icon.ico" /reference:System.IO.Compression.dll `
    "/resource:$archive,game.zip" "/resource:$root\assets\dawn.png,dawn" `
    "/resource:$root\assets\shanhe-title.png,title" $metadata "$root\build\Portable.cs"
  if ($LASTEXITCODE -ne 0) { throw 'Windows launcher compilation failed' }
  Get-Item -LiteralPath $exe | Select-Object FullName, Length
} finally {
  Remove-Item -LiteralPath $archive, $metadata -ErrorAction SilentlyContinue
}
