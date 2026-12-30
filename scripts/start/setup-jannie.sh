#!/bin/bash
# The first part of the setup on Jannie's Mac. It uses only what macOS has: bash 3.2, curl, shasum and installer.
# It gets Git, Node and gh if they are missing, fetches the newest scripts, and hands over to setup-jannie.mjs.
# With --key it only changes Claude's key, which runs out every 90 days.
set -euo pipefail

NODE_VERSION=24.24.0
NODE_SHA=da6b2823d4f2684b95e1073151cb21f7efa3ecacf03f0f0a7b179fc7f69cc0de
GH_VERSION=2.108.0
GH_SHA=920cd3e771c54a1feebf0e86efd6ed2cec32de72fe6a71d9fcf8a4a5ae2a3ada

stop() { printf '\n%s\n' "$1" >&2; exit 1; }
if [ -n "${CLAUDECODE:-}" ] || ! [ -t 0 ]; then
  stop "Dette script skal et menneske selv køre i programmet Terminal. Claude må ikke starte det."
fi
[ "$(uname -s)" = Darwin ] || stop "Scriptet er lavet til en Mac."

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
# Where the two packages put their programs. A test has a folder of its own.
PROGRAMS=${LAESEL_PROGRAMS:-/usr/local/bin}
PATH="$PROGRAMS:$PATH"

has_node() { command -v node > /dev/null && node -e 'const [a, b] = process.versions.node.split("."); process.exit(a > 24 || (a == 24 && b >= 18) ? 0 : 1)'; }
has_gh() { command -v gh > /dev/null; }

# name, address, checksum
fetch_package() {
  echo "Henter $1 ..."
  curl -fL --proto '=https' --progress-bar "$2" -o "$WORK/$1.pkg" || stop "Kunne ikke hente $1. Tjek internettet, og prøv igen."
  echo "$3  $WORK/$1.pkg" | shasum -a 256 -c - > /dev/null || stop "$1 er ikke den ventede fil, så den er ikke installeret. Spørg Lars."
}

if ! xcode-select -p > /dev/null 2>&1; then
  echo "Apples værktøjer med Git mangler. Tryk Installer i vinduet, der kommer frem. Det tager 5-15 minutter."
  xcode-select --install > /dev/null 2>&1 || true
  until xcode-select -p > /dev/null 2>&1; do sleep 5; done
fi

MISSING=()
has_node || MISSING+=(node)
has_gh || MISSING+=(gh)
if [ ${#MISSING[@]} -gt 0 ]; then
  echo
  echo "Disse programmer mangler og skal hentes:"
  has_node || echo "- Node $NODE_VERSION, 94 MB, fra nodejs.org"
  has_gh || echo "- GitHubs program gh $GH_VERSION, 29 MB, fra github.com/cli/cli"
  read -r -p "Må de hentes og installeres? (ja/nej) " ANSWER
  case "$ANSWER" in ja | Ja | JA | j | J) ;; *) stop "Intet er hentet." ;; esac
  has_node || fetch_package node "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION.pkg" "$NODE_SHA"
  has_gh || fetch_package gh "https://github.com/cli/cli/releases/download/v$GH_VERSION/gh_${GH_VERSION}_macOS_universal.pkg" "$GH_SHA"
  echo "Mac'en spørger nu om din Mac-kode. Den vises ikke, mens du skriver."
  for NAME in "${MISSING[@]}"; do sudo installer -pkg "$WORK/$NAME.pkg" -target / > /dev/null; done
  hash -r
  if ! has_node || ! has_gh; then
    stop "Programmerne kom ikke på plads. Luk Terminal, åbn den igen, og kør linjen en gang til."
  fi
fi

# The newest scripts, and not those in her own folder, which may be in the middle of something.
OWNER=${LAESEL_OWNER:-}
if [ -z "$OWNER" ]; then read -r -p "Dit brugernavn på GitHub: " OWNER; fi
case "$OWNER" in '' | *[!A-Za-z0-9-]*) stop "Sådan ser et brugernavn ikke ud." ;; esac
git clone --quiet --depth 1 --branch main "https://github.com/$OWNER/laesel.git" "$WORK/laesel" ||
  stop "Kunne ikke hente Læsel fra $OWNER. Har du sagt ja til flytningen i mailen fra GitHub?"

LAESEL_REPOSITORY="$OWNER/laesel" node "$WORK/laesel/scripts/start/setup-jannie.mjs" "$@"
