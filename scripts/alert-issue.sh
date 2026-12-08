#!/usr/bin/env bash
# Raise or resolve the one open alert issue, so a failed deploy or a day of
# stale prices is visible in the repository instead of only as a red run in the
# Actions tab that nobody is watching.
#
#   scripts/alert-issue.sh raise   "<title>" "<body>"
#   scripts/alert-issue.sh resolve "<title>" "<comment>"
#
# The exact title is the identity of the alert: raise updates the open issue
# carrying it, or opens one, so a repeated failure cannot open a new issue on
# every tick. Resolving is best-effort, because a healthy run must not go red
# while tidying up. Raising fails loudly, because an alert that quietly did not
# happen is the problem this script exists to prevent.
#
# Needs GH_TOKEN (any token with issues: write; the workflow's GITHUB_TOKEN is
# enough) and gh, which GitHub-hosted runners already have.
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "usage: $0 raise|resolve <title> [body]" >&2
  exit 2
fi

action=$1
title=$2
text=${3:-}

# Match the title exactly instead of searching for it, so a title quoted inside
# another issue's text can never be mistaken for the alert.
open_issue() {
  gh issue list --state open --limit 200 --json number,title \
      --jq '.[] | "\(.number)\t\(.title)"' \
    | awk -F '\t' -v title="$title" '$2 == title { print $1; exit }'
}

case "$action" in
  raise)
    if [ -z "$text" ]; then
      echo "raise needs a body" >&2
      exit 2
    fi
    if ! number=$(open_issue); then
      echo "::error::Could not list issues, so no alert was raised." >&2
      exit 1
    fi
    if [ -n "$number" ]; then
      gh issue edit "$number" --body "$text" > /dev/null
      echo "Updated issue #$number: $title"
    else
      gh issue create --title "$title" --body "$text"
    fi
    ;;
  resolve)
    if ! number=$(open_issue); then
      echo "Could not list issues; leaving any alert open." >&2
      exit 0
    fi
    if [ -z "$number" ]; then
      echo "No open issue titled \"$title\"."
      exit 0
    fi
    if ! gh issue close "$number" --comment "${text:-Recovered.}" > /dev/null; then
      echo "Could not close issue #$number; the next run will try again." >&2
      exit 0
    fi
    echo "Closed issue #$number: $title"
    ;;
  *)
    echo "unknown action: $action" >&2
    exit 2
    ;;
esac
