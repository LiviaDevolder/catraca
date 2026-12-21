#!/usr/bin/env sh
# Sobe o produto (banco, aplicação e seed).
set -e
cd "$(dirname "$0")/.."
docker compose up -d --build --wait
echo "Catraca no ar: http://localhost:3400"
