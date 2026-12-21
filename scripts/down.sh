#!/usr/bin/env sh
# Derruba tudo que o up.sh iniciou (o volume do banco é preservado).
set -e
cd "$(dirname "$0")/.."
docker compose down --remove-orphans
