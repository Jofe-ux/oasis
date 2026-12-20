# Prepara y arranca Oasis en tu computadora (Windows).
# Uso:  powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$python = Join-Path $raiz 'backend\.venv\Scripts\python.exe'

if (-not (Test-Path $python)) {
    Write-Host 'Preparando Python (solo la primera vez)...'
    python -m venv (Join-Path $raiz 'backend\.venv')
    & $python -m pip install -r (Join-Path $raiz 'backend\requirements-dev.txt')
}

if (-not (Test-Path (Join-Path $raiz 'backend\publico\panel\index.html'))) {
    Write-Host 'Compilando el panel (solo la primera vez)...'
    Push-Location (Join-Path $raiz 'frontend')
    npm install
    npm run build
    Pop-Location
}

Set-Location (Join-Path $raiz 'backend')
& $python manage.py migrate --noinput
Write-Host ''
Write-Host 'Oasis listo:  web  http://127.0.0.1:8100   panel  http://127.0.0.1:8100/panel'
& $python manage.py runserver 8100
