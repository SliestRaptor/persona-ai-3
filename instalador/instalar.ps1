# Instala (ou reinstala) o P.AI 3 como aplicativo de janela, com atalho no menu Iniciar e botao de atualizar.
#
#   Da pasta do projeto:  instalar.bat   (monta o pacote com o codigo da pasta e instala)
#   Remover:              powershell -File instalador\instalar.ps1 -Remover   (os dados do app ficam)
#
# O que faz:
#   1. Monta o pacote do app com o codigo da pasta do projeto (npm run pacote, que
#      roda o build antes). O repositorio e privado, entao nao ha instalador de uma
#      linha: quem instala parte da pasta do projeto. As atualizacoes seguintes vem
#      pelo botao dentro do app, que usa um token de leitura do GitHub.
#   2. Baixa o Electron oficial da versao que o pacote pede e confere pelo
#      SHASUMS256 da propria release do Electron (o download fica guardado e serve
#      ao P.AI 1 tambem). Nao ha .exe proprio: o electron.exe oficial e o que roda.
#   3. Poe o app em <Pasta>\app, o inicializador em <Pasta>\inicio e cria o atalho
#      "P.AI 3" no menu Iniciar (e na area de trabalho, com -AreaDeTrabalho).
#
# Os dados do app (conversas, personagens, IAs baixadas) ficam em %APPDATA%\P.AI 3 e nunca sao tocados.
# Texto so em ASCII de proposito: o Windows PowerShell 5.1 le .ps1 sem BOM como ANSI.
param(
  [string]$Pasta = (Join-Path $env:LOCALAPPDATA 'P.AI 3'),
  [string]$Pacote = '',
  [string]$CacheElectron = (Join-Path $env:TEMP 'persona-ai-electron'),
  [switch]$Remover,
  [switch]$SemAtalho,
  [switch]$AreaDeTrabalho
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.IO.Compression.FileSystem

$atalhoMesa = Join-Path ([Environment]::GetFolderPath('Desktop')) 'P.AI 3.lnk'
$atalhoMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'P.AI 3.lnk'

function Titulo([string]$t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Sha256([string]$arq) { (Get-FileHash -Algorithm SHA256 -LiteralPath $arq).Hash.ToLower() }
function Baixar([string]$url, [string]$destino) {
  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $destino -Headers @{ 'User-Agent' = 'P.AI-3-instalador' }
}

# ------------------------------------------------------------------ remover
if ($Remover) {
  Titulo 'Removendo o P.AI 3'
  foreach ($a in @($atalhoMesa, $atalhoMenu)) { if (Test-Path -LiteralPath $a) { Remove-Item -LiteralPath $a -Force } }
  if (Test-Path -LiteralPath $Pasta) { Remove-Item -LiteralPath $Pasta -Recurse -Force }
  Write-Host 'Removido. Os dados do app continuam em %APPDATA%\P.AI 3.'
  return
}

# ------------------------------------------------------------------ 1. pacote
Titulo '1/4 Pacote do app'
$temp = Join-Path $env:TEMP ('persona-ai-3-instalar-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $temp | Out-Null
$projeto = if ($PSScriptRoot) { Split-Path -Parent $PSScriptRoot } else { '' }
if (-not $Pacote) {
  if (-not ($projeto -and (Test-Path (Join-Path $projeto 'package.json')))) {
    throw 'Rode o instalar.bat da pasta do projeto persona-ai-3 (o repositorio e privado: nao ha instalador de uma linha).'
  }
  Write-Host "Montando o pacote com o codigo da pasta $projeto"
  Push-Location $projeto
  try {
    & npm.cmd run pacote | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'npm run pacote falhou.' }
    $versaoPasta = (Get-Content (Join-Path $projeto 'package.json') -Raw | ConvertFrom-Json).version
    $Pacote = Join-Path $projeto "release\persona-ai-3-$versaoPasta.zip"
  } finally { Pop-Location }
}
if (-not (Test-Path -LiteralPath $Pacote)) { throw "Pacote nao encontrado: $Pacote" }

$zip = [IO.Compression.ZipFile]::OpenRead($Pacote)
try {
  $entrada = $zip.GetEntry('package.json')
  if (-not $entrada) { throw 'O pacote nao tem package.json: nao e o P.AI 3.' }
  $leitor = New-Object IO.StreamReader($entrada.Open())
  $pkg = $leitor.ReadToEnd() | ConvertFrom-Json
  $leitor.Close()
} finally { $zip.Dispose() }
if ($pkg.name -ne 'persona-ai-3') { throw 'O pacote nao e do P.AI 3.' }
$versaoApp = $pkg.version
$versaoElectron = $pkg.versaoElectron
if (-not $versaoElectron) { throw 'O pacote nao diz que Electron usa (versaoElectron).' }
Write-Host "P.AI 3 $versaoApp, Electron $versaoElectron"

# ------------------------------------------------------------------ 2. Electron
Titulo '2/4 Electron oficial'
New-Item -ItemType Directory -Force $Pasta | Out-Null
$dirElectron = Join-Path $Pasta 'electron'
$arqVersao = Join-Path $dirElectron 'version'
$temCerto = (Test-Path -LiteralPath $arqVersao) -and ((Get-Content -LiteralPath $arqVersao -Raw).Trim() -eq $versaoElectron)
if ($temCerto) {
  Write-Host "Electron $versaoElectron ja instalado."
} else {
  New-Item -ItemType Directory -Force $CacheElectron | Out-Null
  $nomeZip = "electron-v$versaoElectron-win32-x64.zip"
  $base = "https://github.com/electron/electron/releases/download/v$versaoElectron"
  $somas = Join-Path $CacheElectron "SHASUMS256-$versaoElectron.txt"
  if (-not (Test-Path -LiteralPath $somas)) { Baixar "$base/SHASUMS256.txt" $somas }
  $linha = Get-Content -LiteralPath $somas | Where-Object { $_ -match "\*?$([regex]::Escape($nomeZip))$" } | Select-Object -First 1
  if (-not $linha) { throw "O SHASUMS256.txt do Electron nao tem $nomeZip." }
  $esperado = ($linha -split '\s+')[0].ToLower()
  $zipElectron = Join-Path $CacheElectron $nomeZip
  # O npm install do Electron guarda o mesmo zip oficial no cache dele: se estiver la e conferir, nao baixa de novo.
  if (-not ((Test-Path -LiteralPath $zipElectron) -and ((Sha256 $zipElectron) -eq $esperado))) {
    $doNpm = Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'electron\Cache') -Recurse -Filter $nomeZip -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($doNpm -and ((Sha256 $doNpm.FullName) -eq $esperado)) { Copy-Item -LiteralPath $doNpm.FullName -Destination $zipElectron -Force }
  }
  if (-not ((Test-Path -LiteralPath $zipElectron) -and ((Sha256 $zipElectron) -eq $esperado))) {
    Write-Host "Baixando $nomeZip (uns 110 MB)..."
    Baixar "$base/$nomeZip" $zipElectron
  }
  if ((Sha256 $zipElectron) -ne $esperado) {
    Remove-Item -LiteralPath $zipElectron -Force
    throw 'O Electron baixado nao confere com o SHASUMS256 oficial. Nada foi instalado.'
  }
  $tmpElectron = Join-Path $temp 'electron'
  [IO.Compression.ZipFile]::ExtractToDirectory($zipElectron, $tmpElectron)
  if (Test-Path -LiteralPath $dirElectron) { Remove-Item -LiteralPath $dirElectron -Recurse -Force }
  Move-Item -LiteralPath $tmpElectron -Destination $dirElectron
  Write-Host "Electron $versaoElectron conferido e instalado."
}

# ------------------------------------------------------------------ 3. app e inicializador
Titulo '3/4 App'
$tmpApp = Join-Path $temp 'app'
[IO.Compression.ZipFile]::ExtractToDirectory($Pacote, $tmpApp)
foreach ($obrigatorio in @('electron\main.mjs', 'dist\index.html', 'instalador\inicio\inicio.js')) {
  if (-not (Test-Path -LiteralPath (Join-Path $tmpApp $obrigatorio))) { throw "O pacote esta incompleto (falta $obrigatorio)." }
}
$dirApp = Join-Path $Pasta 'app'
$dirAnterior = Join-Path $Pasta 'anterior'
foreach ($d in @('nova', 'nova-baixando', 'recusada')) {
  $p = Join-Path $Pasta $d
  if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force }
}
if (Test-Path -LiteralPath $dirApp) {
  if (Test-Path -LiteralPath $dirAnterior) { Remove-Item -LiteralPath $dirAnterior -Recurse -Force }
  Move-Item -LiteralPath $dirApp -Destination $dirAnterior
}
Move-Item -LiteralPath $tmpApp -Destination $dirApp
$dirInicio = Join-Path $Pasta 'inicio'
if (Test-Path -LiteralPath $dirInicio) { Remove-Item -LiteralPath $dirInicio -Recurse -Force }
Copy-Item -LiteralPath (Join-Path $dirApp 'instalador\inicio') -Destination $dirInicio -Recurse
$estado = @{ versao = $versaoApp; emTeste = $false } | ConvertTo-Json
[IO.File]::WriteAllText((Join-Path $Pasta 'estado.json'), $estado, (New-Object Text.UTF8Encoding($false)))

# O icone fica numa pasta que a troca de versao nao mexe (o atalho aponta para ele).
$icoPacote = Join-Path $dirApp 'icone\icone.ico'
$icoFixo = Join-Path $Pasta 'icone.ico'
if (Test-Path -LiteralPath $icoPacote) { Copy-Item -LiteralPath $icoPacote -Destination $icoFixo -Force }
Write-Host "App $versaoApp em $dirApp"

# ------------------------------------------------------------------ 4. atalhos
Titulo '4/4 Atalho'
$exe = Join-Path $dirElectron 'electron.exe'
if ($SemAtalho) {
  Write-Host 'Sem atalho (pedido). Para abrir:'
  Write-Host "  `"$exe`" `"$dirInicio`""
} else {
  $shell = New-Object -ComObject WScript.Shell
  $destinos = @($atalhoMenu)
  if ($AreaDeTrabalho) { $destinos += $atalhoMesa }
  foreach ($a in $destinos) {
    $l = $shell.CreateShortcut($a)
    $l.TargetPath = $exe
    $l.Arguments = "`"$dirInicio`""
    $l.WorkingDirectory = $Pasta
    $l.IconLocation = if (Test-Path -LiteralPath $icoFixo) { "$icoFixo,0" } else { "$exe,0" }
    $l.Description = 'P.AI 3'
    $l.Save()
  }
  Write-Host 'Atalho "P.AI 3" criado no menu Iniciar.'
}
Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ''
Write-Host "Pronto. P.AI 3 $versaoApp instalado em $Pasta" -ForegroundColor Green
