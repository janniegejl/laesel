#!/usr/bin/env bash
# Runs in Google Cloud Shell and never on a Mac. scripts/start/setup-lars.mjs fills in the four names below and copies it.
# Lets our own deploy.yml on main, and nothing else, publish to one project. docs/opsaetning.md tells why. Safe to run again.
set -euo pipefail
: "${PROJEKT:?}" "${BETINGELSE:?}" "${FELTER:?}" "${REPO_ID:?}"

NUMMER=$(gcloud projects describe "$PROJEKT" --format='value(projectNumber)')
KONTO="laesel-deploy@$PROJEKT.iam.gserviceaccount.com"
POOL=(--project="$PROJEKT" --location=global)
RETTIGHEDER=firebase.projects.get,firebasehosting.sites.get,firebasehosting.sites.list,firebasehosting.sites.update,firebaserules.releases.create,firebaserules.releases.get,firebaserules.releases.list,firebaserules.releases.update,firebaserules.rulesets.create,firebaserules.rulesets.get,firebaserules.rulesets.list,firebaserules.rulesets.test,serviceusage.services.get,serviceusage.services.use

echo "Projekt $PROJEKT, nummer $NUMMER"
echo "Betingelse: $BETINGELSE"

echo "1/4 Tjenester"
gcloud services enable iam.googleapis.com sts.googleapis.com iamcredentials.googleapis.com \
  serviceusage.googleapis.com firebase.googleapis.com firebasehosting.googleapis.com \
  firebaserules.googleapis.com firestore.googleapis.com --project="$PROJEKT" --quiet

echo "2/4 Rolle og servicekonto"
HANDLING=create
gcloud iam roles describe laeselDeploy --project="$PROJEKT" > /dev/null 2>&1 && HANDLING=update
gcloud iam roles "$HANDLING" laeselDeploy --project="$PROJEKT" --title="Laesel deploy" --stage=GA \
  --permissions="$RETTIGHEDER" --quiet > /dev/null
gcloud iam service-accounts describe "$KONTO" --project="$PROJEKT" > /dev/null 2>&1 ||
  gcloud iam service-accounts create laesel-deploy --project="$PROJEKT" --display-name="Laesel deploy"
# A new account can take a moment to be known everywhere.
for forsoeg in 1 2 3 4 5 6; do
  gcloud projects add-iam-policy-binding "$PROJEKT" --member="serviceAccount:$KONTO" \
    --role="projects/$PROJEKT/roles/laeselDeploy" --condition=None > /dev/null && break
  [ "$forsoeg" = 6 ] && exit 1
  sleep 10
done

echo "3/4 Adgang for GitHub"
gcloud iam workload-identity-pools describe github "${POOL[@]}" > /dev/null 2>&1 ||
  gcloud iam workload-identity-pools create github "${POOL[@]}" --display-name="GitHub"
UDBYDER=(laesel-deploy "${POOL[@]}" --workload-identity-pool=github)
HANDLING=create-oidc
gcloud iam workload-identity-pools providers describe "${UDBYDER[@]}" > /dev/null 2>&1 && HANDLING=update-oidc
gcloud iam workload-identity-pools providers "$HANDLING" "${UDBYDER[@]}" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="$FELTER" --attribute-condition="$BETINGELSE"
gcloud iam service-accounts add-iam-policy-binding "$KONTO" --project="$PROJEKT" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$NUMMER/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO_ID" > /dev/null

echo "4/4 Eftersyn"
SVAR=$(jq -cn \
  --argjson providers "$(gcloud iam workload-identity-pools providers list "${POOL[@]}" --workload-identity-pool=github --format=json)" \
  --argjson policy "$(gcloud iam service-accounts get-iam-policy "$KONTO" --project="$PROJEKT" --format=json)" \
  --argjson roles "$(gcloud projects get-iam-policy "$PROJEKT" --flatten='bindings[].members' --filter="bindings.members:$KONTO" --format=json)" \
  --argjson keys "$(gcloud iam service-accounts keys list --iam-account="$KONTO" --managed-by=user --project="$PROJEKT" --format=json)" \
  --arg projekt "$PROJEKT" --arg nummer "$NUMMER" \
  '{type: "access", project: $projekt, number: $nummer,
    providers: [$providers[] | {name, condition: .attributeCondition}],
    members: [$policy.bindings[]? | .role as $role | .members[] | {role: $role, member: .}],
    roles: [$roles[].bindings.role], keys: ($keys | length)}')

echo
echo "Færdig. Kopiér hele linjen nedenfor, og gå tilbage til Terminal på Mac'en:"
echo "LAESEL $SVAR SLUT"
