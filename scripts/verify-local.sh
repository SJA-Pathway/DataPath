#!/bin/sh
set -eu

# Run from the repository root even if invoked from another directory.
cd "$(dirname "$0")/.."

python3 -B -m unittest discover -s tests
node scripts/check-tasks.mjs

tmp=$(mktemp -d "${TMPDIR:-/tmp}/datapath-verify.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP INT TERM

python3 -B -m datapath.generate --output "$tmp/postings.json"
if ! cmp -s data/postings.json "$tmp/postings.json"; then
    echo 'data/postings.json differs from the generator. Run python3 -m datapath.generate and review the diff.' >&2
    exit 1
fi
echo 'data/postings.json matches the generator byte for byte.'

npm --prefix site run build
