#!/bin/zsh
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo 'Для запуска установите Node.js 24 или новее.'
  read -k 1
  exit 1
fi
if curl -fsS 'http://127.0.0.1:4317/api/tasks' >/dev/null 2>&1; then
  open 'http://127.0.0.1:4317'
  exit 0
fi
node server.mjs &
tempo_pid=$!
trap 'kill "$tempo_pid" 2>/dev/null' EXIT INT TERM
for attempt in {1..40}; do
  if curl -fsS 'http://127.0.0.1:4317/api/tasks' >/dev/null 2>&1; then
    open 'http://127.0.0.1:4317'
    break
  fi
  if ! kill -0 "$tempo_pid" 2>/dev/null; then
    echo 'Не удалось запустить сервер.'
    read -k 1
    exit 1
  fi
  sleep 0.25
done
wait "$tempo_pid"
