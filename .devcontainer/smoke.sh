#!/usr/bin/env bash
# Starts the demo as the codespace does and waits for the recipe page, so CI
# proves the devcontainer serves the site. Usage: smoke.sh [timeout_seconds]
# SMOKE_PORT moves the site off port 3000, for testing this script.
set -euo pipefail

timeout="${1:-600}"
port="${SMOKE_PORT:-3000}"
url="http://localhost:${port}/recipes/borscht-with-pork-ribs"
log="${TMPDIR:-/tmp}/demo-dev.log"

# Something already on the port would answer for the demo and pass the check,
# however slowly it answers, so any listener counts.
if timeout 2 bash -c ": < /dev/tcp/localhost/${port}" 2> /dev/null; then
  echo "Port ${port} is already in use: stop what is running there first." >&2
  exit 1
fi

setsid npm run dev -- dev --port "$port" > "$log" 2>&1 &
pid=$!
trap 'kill -- "-$pid" 2> /dev/null || true' EXIT

# The site redirects a path to its language's prefix, as a browser follows.
deadline=$((SECONDS + timeout))
while ((SECONDS < deadline)); do
  # A transfer that breaks off fails, even after the title has arrived.
  if body="$(curl -sL --max-time 10 -w '\n%{http_code}' "$url")" \
    && [[ "${body##*$'\n'}" == 200 && "$body" == *Borscht* ]]; then
    echo "The recipe page served after ${SECONDS}s."
    exit 0
  fi
  sleep 5
done

echo "The recipe page did not serve within ${timeout}s. The last of the dev server's output:" >&2
tail -n 50 "$log" >&2
exit 1
