#!/bin/bash
set -e
export HOME=/tmp/forge-home
FORGE=~/workspace/tools/forge-cli/node_modules/.bin/forge
cd ~/workspace/codegeist-2026/shipcheck
$FORGE whoami
grep -q REPLACE-AFTER-FORGE-REGISTER manifest.yml && $FORGE register || true
npm test
npm run build
$FORGE deploy --environment development
$FORGE install --environment development --site wodomiasare.atlassian.net --product jira --confirm-scopes
echo DEPLOY-INSTALL-OK
