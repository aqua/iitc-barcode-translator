#!/bin/bash
# Builds, tests and uploads the plugin to the bucket its update URLs point to.
#
# Needs an authenticated gcloud with write access to the bucket.
set -euo pipefail

usage() { echo "usage: $0 [--dry-run]" >&2; exit 2; }
die() { echo "deploy: $*" >&2; exit 1; }

dry_run=
case "${1-}" in
  '') ;;
  --dry-run) dry_run=1 ;;
  *) usage ;;
esac
[ $# -le 1 ] || usage

cd "$(dirname "$0")"

[ -z "$(git status --porcelain)" ] || die "the git tree has uncommitted changes"
npm run check

script=dist/barcode-translator.user.js
meta=dist/barcode-translator.meta.js

# The header is the only place the destination is written.
header() { node -p 'require("./build").headerValue(fs.readFileSync(0, "utf8"), process.argv[1])' "$1"; }
gs_url() {
  case "$1" in
    https://storage.googleapis.com/*/*) echo "gs://${1#https://storage.googleapis.com/}" ;;
    *) die "not a storage.googleapis.com URL: $1" ;;
  esac
}

version=$(header version < "$meta")
download_url=$(header downloadURL < "$meta")
update_url=$(header updateURL < "$meta")
script_dest=$(gs_url "$download_url")
meta_dest=$(gs_url "$update_url")

# Userscript managers only offer an update when @version goes up. The query
# string avoids a stale cached copy.
published_meta=$(curl -fsS "$update_url?nocache=$(date +%s)") || die "can't fetch $update_url"
published=$(header version <<< "$published_meta")
node -e '
  const [a, b] = process.argv.slice(1).map((v) => v.split(".").map(Number));
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) process.exit(d > 0 ? 0 : 1);
  }
  process.exit(1);
' "$version" "$published" || die "version $version is not higher than the published $published"

echo "deploying $version (published: $published)"
upload() {
  if [ -n "$dry_run" ]; then
    echo "would upload $1 to $2"
  else
    gcloud storage cp "$1" "$2"
  fi
}
# The meta file announces the update, so it goes last.
upload "$script" "$script_dest"
upload "$meta" "$meta_dest"
