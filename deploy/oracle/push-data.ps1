# Transfère le catalogue et les images depuis ce PC vers la VM Oracle.
# Les demandes de commande (orders.json) restent sur la VM et ne sont pas écrasées.
# Usage : .\deploy\oracle\push-data.ps1 -Server "203.0.113.10" [-SshKey "C:\cles\yobu_key"]
param(
  [Parameter(Mandatory = $true)][string]$Server,
  [string]$User = 'ubuntu',
  [string]$SshKey
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$target = "$User@$Server"
$sshOpts = @('-o', 'StrictHostKeyChecking=accept-new')
if ($SshKey) { $sshOpts += @('-i', $SshKey) }

function Copy-ToVM {
  param([string]$Source, [string]$Destination)
  Write-Host "Envoi : $Source"
  & scp @sshOpts -r $Source "${target}:${Destination}"
  if ($LASTEXITCODE -ne 0) { throw " Échec du transfert vers $Destination" }
}

Write-Host "==> Catalogue"
Copy-ToVM (Join-Path $root 'server\data\products.json') '/var/lib/yobu/data/products.json'
if (Test-Path (Join-Path $root 'server\data\seed-products.json')) {
  Copy-ToVM (Join-Path $root 'server\data\seed-products.json') '/var/lib/yobu/data/seed-products.json'
}

Write-Host "==> Visuels produits"
$images = Join-Path $root 'public\images\products'
if (Test-Path $images) {
  Copy-ToVM $images '/var/lib/yobu/images/'
}

Write-Host "==> Photos importées dans l'admin"
$uploads = Join-Path $root 'server\uploads'
if (Test-Path $uploads) {
  Get-ChildItem -Path $uploads -File | Where-Object { $_.Name -ne '.gitkeep' } | ForEach-Object {
    Copy-ToVM $_.FullName '/var/lib/yobu/uploads/'
  }
}

Write-Host "==> Redémarrage du service"
& ssh @sshOpts $target 'sudo systemctl restart yobu && curl -fsS http://127.0.0.1:3001/api/health'
if ($LASTEXITCODE -ne 0) { throw ' Échec du redémarrage distant' }

Write-Host "Terminé : https://$Server/admin"
