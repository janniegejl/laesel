#!/usr/bin/env bash
# Runs in Google Cloud Shell and never on a Mac. scripts/start/setup-lars.mjs fills in PROJEKT and copies it.
# Sets up one Firebase project that a person has made. Safe to run again. It prints no keys but the public web key.
set -euo pipefail
: "${PROJEKT:?}"
# The questions are answered at the keyboard. A test answers from a file.
TASTATUR=${LAESEL_TASTATUR:-/dev/tty}

stop() { printf '\nSTOP: %s\n' "$1" >&2; exit 1; }
api() { # method, address, and perhaps a body
  curl -sS --fail-with-body -X "$1" "$2" -H "Authorization: Bearer $(gcloud auth print-access-token)" \
    -H "x-goog-user-project: $PROJEKT" -H 'Content-Type: application/json' ${3:+--data "$3"}
}
wait_for() { read -r -p "$1 Tryk Enter, når det er gjort. " _ < "$TASTATUR"; }

NUMMER=$(gcloud projects describe "$PROJEKT" --format='value(projectNumber)') || stop "Kan ikke se projektet $PROJEKT."
echo "Projekt $PROJEKT, nummer $NUMMER"

echo "1/6 Tjenester"
gcloud services enable firebase.googleapis.com firestore.googleapis.com firebasehosting.googleapis.com \
  firebaserules.googleapis.com identitytoolkit.googleapis.com --project="$PROJEKT" --quiet

echo "2/6 Database i eur3"
sted() { gcloud firestore databases describe --database='(default)' --project="$PROJEKT" --format='value(locationId)' 2>/dev/null || true; }
if [ -z "$(sted)" ]; then
  gcloud firestore databases create --database='(default)' --location=eur3 --type=firestore-native --edition=standard \
    --project="$PROJEKT" --quiet
fi
[ "$(sted)" = "eur3" ] || stop "Databasen ligger i '$(sted)' og ikke i eur3. Det kan ikke ændres. Lav et nyt projekt."

echo "3/6 Web-appen"
BASE="https://firebase.googleapis.com/v1beta1/projects/$PROJEKT"
app() { api GET "$BASE/webApps" | jq -r '[.apps[]? | select(.state != "DELETED")][0].appId // empty'; }
APP=$(app)
if [ -z "$APP" ]; then
  api POST "$BASE/webApps" '{"displayName":"Læsel"}' > /dev/null
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 3
    APP=$(app)
    [ -n "$APP" ] && break
  done
fi
[ -n "$APP" ] || stop "Web-appen kom ikke frem. Kør blokken igen."
OPSAETNING=$(api GET "$BASE/webApps/$APP/config")

echo "4/6 Hosting"
SITES="https://firebasehosting.googleapis.com/v1beta1/projects/$PROJEKT/sites"
site() { api GET "$SITES" | jq -r '[.sites[]?][0].defaultUrl // empty'; }
if [ -z "$(site)" ]; then api POST "$SITES?siteId=$PROJEKT" '{}' > /dev/null; fi
ADRESSE=$(site)
[ -n "$ADRESSE" ] || stop "Hosting kom ikke frem. Åbn Hosting i Firebase-konsollen, tryk Get started, og kør blokken igen."

echo "5/6 Login"
AUTH="https://identitytoolkit.googleapis.com/admin/v2/projects/$PROJEKT"
KONSOL="https://console.firebase.google.com/project/$PROJEKT/authentication"
klar() {
  local config google
  config=$(api GET "$AUTH/config" 2>/dev/null) || return 1
  google=$(api GET "$AUTH/defaultSupportedIdpConfigs/google.com" 2>/dev/null) || return 1
  jq -e '.signIn.email.enabled == true and .signIn.email.passwordRequired == true' <<< "$config" > /dev/null &&
    jq -e '.enabled == true' <<< "$google" > /dev/null
}
until klar; do
  echo "Åbn $KONSOL/providers"
  echo "Tryk Get started, og slå Email/Password og Google til. Lad 'Email link' og alt andet være slået fra."
  wait_for ""
done
# New users are shut out until the app opens. Deleting an account must work all the time.
api PATCH "$AUTH/config?updateMask=client.permissions" \
  '{"client":{"permissions":{"disabledUserSignup":true,"disabledUserDeletion":false}}}' > /dev/null ||
  echo "Google sagde nej til at lukke for nye brugere herfra."
until api GET "$AUTH/config" | jq -e '.client.permissions.disabledUserSignup == true and
    (.client.permissions.disabledUserDeletion // false) == false' > /dev/null; do
  echo "Åbn $KONSOL/settings og vælg User actions. Slå kun OPRETTE fra, og lad SLETTE være slået til."
  wait_for ""
done
until api GET "$AUTH/config" | jq -e '.emailPrivacyConfig.enableImprovedEmailPrivacy == true and
    (.signIn.anonymous.enabled // false) == false' > /dev/null; do
  echo "Åbn $KONSOL/settings. Slå Email enumeration protection til. Er Anonymous slået til under Sign-in method, så slå det fra."
  wait_for ""
done

echo "6/6 Jannies konto i appen"
read -r -p "Jannies mailadresse (Enter, hvis kontoen findes eller kan vente): " MAIL < "$TASTATUR"
if [ -n "$MAIL" ]; then
  # Nobody sees this password. She chooses her own with "Glemt adgangskode?" in the app.
  KROP=$(jq -n --arg mail "$MAIL" --arg kode "$(openssl rand -base64 30)" '{email: $mail, password: $kode}')
  if api POST "https://identitytoolkit.googleapis.com/v1/projects/$PROJEKT/accounts" "$KROP" > /dev/null; then
    echo "Kontoen er oprettet."
  else
    echo "Kontoen blev ikke oprettet. Findes den ikke allerede på $KONSOL/users, så opret den dér."
  fi
fi

echo
echo "Færdig. Kopiér hele linjen nedenfor, og gå tilbage til Terminal på Mac'en:"
jq -cn --argjson o "$OPSAETNING" --arg nummer "$NUMMER" --arg adresse "$ADRESSE" --arg sted "$(sted)" \
  '{type: "project", number: $nummer, address: $adresse, location: $sted,
    config: ($o | {apiKey, authDomain, projectId, appId, messagingSenderId})}' | sed 's/^/LAESEL /; s/$/ SLUT/'
