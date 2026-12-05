#!/usr/bin/env bash
# Fetch official, pinned test binaries into a new temporary directory.
set -euo pipefail
directory=$(mktemp -d "${TMPDIR:-/tmp}/careeros-tools.XXXXXXXX")
cd "$directory"
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)
    auth=auth-v2.199.0-darwin-arm64.tar.gz
    auth_hash=e7badf9d61a3d666a814b3da8923cf19a6581707bdbee39f35988c05724b67b0
    rest=postgrest-v14.15-macos-aarch64.tar.xz
    rest_hash=c12902fbc61d5af244838c44288c4d47df488961e17be434c5533e9dcde663a8
    ;;
  Linux-x86_64)
    auth=auth-v2.199.0-amd64.tar.xz
    auth_hash=056ed85d91c2077746fbf639e19ffdd557460c561139dada217f9560606d6852
    rest=postgrest-v14.15-linux-static-x86-64.tar.xz
    rest_hash=4e78c7f065a6c36f350c7177f5fa9bb77ea380c67b8bf40f2fc9130d857678dc
    ;;
  *) echo "Supply CAREEROS_TEST_BIN_DIR with native Auth and PostgREST releases for this platform." >&2; exit 1 ;;
esac
curl --fail --silent --show-error --location --retry 2 -o "$auth" "https://github.com/supabase/auth/releases/download/v2.199.0/$auth"
curl --fail --silent --show-error --location --retry 2 -o "$rest" "https://github.com/PostgREST/postgrest/releases/download/v14.15/$rest"
printf '%s  %s\n' "$auth_hash" "$auth" "$rest_hash" "$rest" | shasum -a 256 -c - >&2
tar xf "$auth"
tar xf "$rest"
test -x auth
test -x postgrest
test -d migrations
printf '%s\n' "$directory"
