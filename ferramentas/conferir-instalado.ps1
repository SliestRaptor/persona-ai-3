# Confere a copia instalada do P.AI 3: o atalho aponta para ela e ela abre (com dados temporarios,
# fecha sozinha em poucos segundos). Nao toca nos dados de verdade do app.
#   powershell -NoProfile -ExecutionPolicy Bypass -File ferramentas\conferir-instalado.ps1
# Texto so em ASCII: o Windows PowerShell 5.1 le .ps1 sem BOM como ANSI.
$ErrorActionPreference = 'Stop'
$pasta = Join-Path $env:LOCALAPPDATA 'P.AI 3'
$atalho = Join-Path ([Environment]::GetFolderPath('Programs')) 'P.AI 3.lnk'
$l = (New-Object -ComObject WScript.Shell).CreateShortcut($atalho)
Write-Host "Atalho: $($l.TargetPath) $($l.Arguments)"
Write-Host "Alvo existe: $(Test-Path -LiteralPath $l.TargetPath)"
Write-Host "Versao instalada: $((Get-Content (Join-Path $pasta 'app\package.json') -Raw | ConvertFrom-Json).version)"

$tmp = Join-Path $env:TEMP ('pai3-conferir-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null
$marca = Join-Path $tmp 'marca.json'
$env:PAI3_DADOS = Join-Path $tmp 'dados'
$env:PAI3_PORTA = '47890'
$env:PAI3_TESTE = $marca
$env:PAI3_FECHAR = '1'
$p = Start-Process -FilePath $l.TargetPath -ArgumentList $l.Arguments -PassThru
$fim = (Get-Date).AddSeconds(40)
while (-not (Test-Path -LiteralPath $marca) -and (Get-Date) -lt $fim) { Start-Sleep -Milliseconds 300 }
if (Test-Path -LiteralPath $marca) { Write-Host "Abriu: $(Get-Content -LiteralPath $marca -Raw)" } else { Write-Host 'NAO abriu em 40 s' }
Start-Sleep -Seconds 2
if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
