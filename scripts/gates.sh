#!/usr/bin/env sh
# Lint, tipos e testes em containers, com banco descartável.
cd "$(dirname "$0")/.." || exit 1
# Nome de projeto por diretório: worktrees paralelas não disputam containers nem imagens.
P="catraca-gates-$(pwd -P | cksum | cut -d" " -f1)"
docker compose -p "$P" -f compose.gates.yaml up --build --abort-on-container-exit --exit-code-from gates --attach gates
code=$?
docker compose -p "$P" -f compose.gates.yaml down -v --remove-orphans --rmi local
exit $code
