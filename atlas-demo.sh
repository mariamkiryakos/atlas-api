#!/usr/bin/env bash

set -e

TOKEN_ENDPOINT='https://openam-uki-wf.forgeblocks.com/am/oauth2/alpha/access_token'
CLIENT_ID='AtlasAPI'
CLIENT_SECRET='SuperSecret123!'
SCOPE='timesheet.write atlas.read'
API_BASE='https://atlas-api-gdeh.onrender.com'

echo "Requesting client_credentials token from AIC..."
ACCESS_TOKEN=$(
  curl -s -X POST "$TOKEN_ENDPOINT" \
    -H 'Content-Type: application/x-www-form-urlencoded' \
    -d "grant_type=client_credentials" \
    -d "client_id=$CLIENT_ID" \
    -d "client_secret=$CLIENT_SECRET" \
    -d "scope=$SCOPE" \
  | python3 -c 'import sys, json; print(json.load(sys.stdin)["access_token"])'
)

echo
echo "ACCESS_TOKEN:"
echo "$ACCESS_TOKEN"
echo

echo "=== GET /atlas/me ==="
curl -s "$API_BASE/atlas/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq
echo

echo "=== GET /timesheets ==="
curl -s "$API_BASE/timesheets" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq
echo
