# À exécuter sur le PC où WhatsApp Desktop est connecté.
# 1) lance la synchronisation des chaînes sur le serveur local,
# 2) attend la fin,
# 3) transfère le catalogue vers la VM Oracle avec push-data.ps1.
# Le mot de passe admin local est lu dans YOBU_ADMIN_PASSWORD (ou -LocalPassword).
param(
  [Parameter(Mandatory = $true)][string]$Server,
  [string]$User = 'ubuntu',
  [string]$SshKey,
  [string]$LocalApi = 'http://127.0.0.1:3001',
  [string]$LocalPassword = $env:YOBU_ADMIN_PASSWORD,
  [string]$PushScript,
  [string]$LogDir,
  [int]$TimeoutMinutes = 30,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $PushScript) { $PushScript = Join-Path $root 'deploy\oracle\push-data.ps1' }
if (-not $LogDir) { $LogDir = Join-Path $root 'deploy\oracle\logs' }
New-Item -ItemType Directory -Force $LogDir | Out-Null
$logFile = Join-Path $LogDir ('auto-sync-{0:yyyyMMdd}.log' -f (Get-Date))
$script:serverProcess = $null

function Log {
  param([string]$Message)
  $line = '[{0:yyyy-MM-dd HH:mm:ss}] {1}' -f (Get-Date), $Message
  Write-Host $line
  Add-Content -Path $logFile -Value $line -Encoding UTF8
}

function Invoke-JsonApi {
  param(
    [string]$Method,
    [string]$Url,
    [hashtable]$Headers = @{},
    [object]$Body
  )
  $params = @{ Method = $Method; Uri = $Url; Headers = $Headers; TimeoutSec = 20 }
  if ($null -ne $Body) {
    $params.Body = ($Body | ConvertTo-Json -Compress)
    $params.ContentType = 'application/json'
  }
  Invoke-RestMethod @params
}

function Ensure-LocalServer {
  if (-not $LocalPassword) { throw 'Mot de passe admin local manquant : définissez YOBU_ADMIN_PASSWORD.' }
  $listening = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
  if (-not $listening) {
    Log 'Serveur local arrêté : démarrage temporaire...'
    $node = (Get-Command node -ErrorAction Stop).Source
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $node
    $psi.Arguments = 'server/index.js'
    $psi.WorkingDirectory = $root
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.EnvironmentVariables['AUTO_SYNC'] = '0'
    $psi.EnvironmentVariables['ADMIN_PASSWORD'] = $LocalPassword
    $script:serverProcess = [System.Diagnostics.Process]::Start($psi)
  }
  for ($i = 0; $i -lt 30; $i++) {
    try {
      $health = Invoke-RestMethod "$LocalApi/api/health" -TimeoutSec 3
      if ($health.ok) { return }
    } catch { }
    Start-Sleep -Seconds 1
  }
  throw "Le serveur local ne répond pas sur $LocalApi"
}

function Ensure-WhatsApp {
  $wa = Get-Process -Name 'WhatsApp*' -ErrorAction SilentlyContinue
  if ($wa) { return $true }
  Log 'WhatsApp Desktop fermé : tentative de lancement...'
  try { Start-Process 'whatsapp:' -ErrorAction Stop } catch { Log 'Impossible de lancer WhatsApp via le protocole.' }
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    if (Get-Process -Name 'WhatsApp*' -ErrorAction SilentlyContinue) {
      Log 'WhatsApp Desktop ouvert.'
      return $true
    }
  }
  Log 'WhatsApp Desktop toujours fermé : synchronisation ignorée cette fois.'
  return $false
}

try {
  Log '=== Début de la synchronisation automatique Yobu ==='
  if ($DryRun) {
    Log "Mode test : serveur=$Server, utilisateur=$User, API locale=$LocalApi, log=$logFile"
    Log 'Mode test : aucune synchro ni transfert effectué.'
    return
  }

  Ensure-LocalServer
  if (-not (Ensure-WhatsApp)) { return }

  $login = Invoke-JsonApi -Method Post -Url "$LocalApi/api/login" -Body @{ password = $LocalPassword }
  $headers = @{ Authorization = "Bearer $($login.token)" }

  Log 'Lancement de la synchronisation des chaînes...'
  Invoke-JsonApi -Method Post -Url "$LocalApi/api/sync" -Headers $headers -Body @{ full = $false } | Out-Null

  $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
  do {
    Start-Sleep -Seconds 5
    $status = Invoke-JsonApi -Method Get -Url "$LocalApi/api/sync/status" -Headers $headers
  } while ($status.running -and (Get-Date) -lt $deadline)

  if ($status.running) { throw "Synchronisation non terminée après $TimeoutMinutes minutes." }
  if ($status.lastError) { Log "Avertissement synchro : $($status.lastError)" }
  if ($status.state -and $status.state.lastResult -and $status.state.lastResult.summary) {
    $s = $status.state.lastResult.summary
    Log "Résultat : $($s.created) ajout(s), $($s.updated) mise(s) à jour."
  } else {
    Log 'Résultat : aucun détail de summary renvoyé par le serveur local.'
  }

  Log 'Transfert du catalogue vers la VM...'
  $pushArgs = @{ Server = $Server; User = $User }
  if ($SshKey) { $pushArgs.SshKey = $SshKey }
  & $PushScript @pushArgs
  Log 'Transfert terminé.'
  Log '=== Fin de la synchronisation automatique ==='
} catch {
  Log "ERREUR : $($_.Exception.Message)"
  throw
} finally {
  if ($script:serverProcess -and -not $script:serverProcess.HasExited) {
    Stop-Process -Id $script:serverProcess.Id -Force -ErrorAction SilentlyContinue
    Log 'Serveur local temporaire arrêté.'
  }
}
