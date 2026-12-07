param([switch]$Demo)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
    $composeArgs = @('compose')
    $localConfig = Join-Path $projectRoot 'apps/client-web/.env.local'
    if (!(Test-Path -LiteralPath $localConfig)) {
        $localConfig = Join-Path $projectRoot 'apps/admin-web/.env.local'
    }
    if (!$Demo -and (Test-Path -LiteralPath $localConfig)) {
        $composeArgs += @('--env-file', $localConfig)
    }
    if ($Demo) {
        # An explicit empty file prevents Compose from loading a root .env.
        $composeArgs += @('--env-file', (Join-Path $PSScriptRoot 'demo.env'))
    }
    & docker @composeArgs up -d --build
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo construir o iniciar TextilFlow en Docker.' }
    Write-Host 'Panel administrativo: http://localhost:8080'
    Write-Host 'Portal de clientes: http://localhost:8081'
} finally {
    Pop-Location
}
