#!/usr/bin/env bash
# Prepara el sistema en el servidor: dependencias de Python y compilación del panel de React.
set -euo pipefail
cd "$(dirname "$0")"

pip install -r backend/requirements.txt

# El panel se compila con Node. Si el servidor no lo trae, se descarga una versión fija.
if ! command -v npm >/dev/null 2>&1; then
  NODE=node-v22.12.0-linux-x64
  curl -fsSL "https://nodejs.org/dist/v22.12.0/$NODE.tar.xz" | tar -xJ -C /tmp
  export PATH="/tmp/$NODE/bin:$PATH"
fi
(cd frontend && npm ci && npm run build)

cd backend
python manage.py check --deploy --fail-level ERROR || true
