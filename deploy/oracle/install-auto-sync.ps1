# Installe une tâche Windows qui lance auto-sync.ps1 tous les N jours.
# À exécuter en PowerShell ADMINISTRATEUR sur le PC où WhatsApp Desktop est connecté.
param(
  [Parameter(Mandatory = $true)][string]$Server,
  [string]$User = 'ubuntu',
  [string]$SshKey,
  [Parameter(Mandatory = $true)][string]$LocalPassword,
  [int]$DaysInterval = 3,
  [datetime]$At = '03:00',
  [string]$TaskName = 'Yobu Auto Sync'
)

$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principalCheck = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principalCheck.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Ouvrez PowerShell en administrateur pour installer la tâche planifiée.'
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$autoScript = Join-Path $root 'deploy\oracle\auto-sync.ps1'
if (-not (Test-Path $autoScript)) { throw "Script introuvable : $autoScript" }

# Le mot de passe local est stocké pour la session Windows de l'utilisateur.
[Environment]::SetEnvironmentVariable('YOBU_ADMIN_PASSWORD', $LocalPassword, 'User')
$env:YOBU_ADMIN_PASSWORD = $LocalPassword

$arg = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Server "{1}" -User "{2}"' -f $autoScript, $Server, $User
if ($SshKey) { $arg += ' -SshKey "{0}"' -f $SshKey }

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arg -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -DaysInterval $DaysInterval -At $At
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) `
  -MultipleInstances IgnoreNew
$taskPrincipal = New-ScheduledTaskPrincipal `
  -UserId "$env:USERDOMAIN\$env:USERNAME" `
  -LogonType Interactive `
  -RunLevel Limited

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Principal $taskPrincipal `
  -Description "Synchro WhatsApp Yobu puis transfert vers $Server" | Out-Null

Write-Host "Tâche '$TaskName' installée : tous les $DaysInterval jour(s) à $($At.ToString('HH:mm'))."
Write-Host 'Elle s’exécute dans la session Windows ouverte (WhatsApp Desktop doit être lancé).'
Write-Host 'Logs : deploy\oracle\logs\auto-sync-AAAAAMMJJ.log'
Write-Host 'Test manuel : .\deploy\oracle\auto-sync.ps1 -Server "IP_PUBLIQUE" -DryRun'
