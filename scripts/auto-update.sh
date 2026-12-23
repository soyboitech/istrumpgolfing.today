#!/bin/bash
# Auto-update script: fetch calendar, sync dates, generate stats, push to GitHub
# Usage: ./scripts/auto-update.sh
# Cron: 0 */1 * * * /path/to/istrumpgolfing.today/scripts/auto-update.sh >> /tmp/golf-update.log 2>&1

set -e

# Ensure PATH includes node
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"

# Disable interactive credential prompts — under cron there's no TTY, so a
# prompt would hang or fail with "No such device or address". Fail fast so the
# error in the log clearly points at missing/expired credentials.
export GIT_TERMINAL_PROMPT=0
umask 002

# Get project directory (parent of scripts/)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"
echo "[$(date)] Working directory: $(pwd)"

# Verify we're in a git repo
if [ ! -d ".git" ]; then
    echo "[$(date)] ERROR: Not a git repository at $PROJECT_DIR"
    exit 1
fi

# Ensure a git identity is set even if the global config was wiped (e.g. by a
# server reboot that resets the home directory).
# Sets it repo-locally so it survives any future global config loss.
git config user.email "mail@istrumpgolfing.today"
git config user.name "auto-update"

# Ensure a git identity is set even if the global config was wiped (e.g. by a
# server reboot that resets the home directory).
# Sets it repo-locally so it survives any future global config loss.
git config user.email "mail@istrumpgolfing.today"
git config user.name "auto-update"

echo "========================================"
echo "[$(date)] Starting auto-update..."
echo "========================================"

# 0. Pull latest changes from remote to avoid diverging branches
# Stash any local changes first (e.g. from a previous interrupted run)
STASHED=false
if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "[$(date)] Stashing local changes before pull..."
    git stash
    STASHED=true
fi

echo "[$(date)] Pulling latest changes from remote..."
if ! git pull --rebase origin main; then
    echo "[$(date)] ERROR: Failed to pull from remote. Aborting to avoid conflicts."
    echo "[$(date)] If the error above mentions 'could not read Username', the"
    echo "[$(date)] stored GitHub token is missing or expired. Re-auth with:"
    echo "[$(date)]   git credential approve  # or rotate the PAT in the remote URL"
    echo "[$(date)] Or switch the remote to SSH: git remote set-url origin git@github.com:OWNER/REPO.git"
    if [ "$STASHED" = true ]; then git stash pop; fi
    exit 1
fi

if [ "$STASHED" = true ]; then
    echo "[$(date)] Restoring stashed changes..."
    git stash pop
fi

# 1. Fetch latest calendar from Factbase
echo "[$(date)] Fetching calendar..."
if ! bash scripts/fetch-calendar.sh; then
    echo "[$(date)] ERROR: Failed to fetch calendar"
    exit 1
fi

# One timestamp for the whole run, so the sync, the stats and the social post
# agree on "today" (Eastern Time) even if the run crosses midnight.
export RUN_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
RUN_DATE_ET="$(TZ=America/New_York date +%Y-%m-%d)"

# 2. Run sync to update golf-events.json, trips.json and corrections.json
echo "[$(date)] Syncing golf dates..."
SYNC_LOG="$(mktemp)"
npx tsx scripts/sync-golf-dates.ts | tee "$SYNC_LOG"
# set -e does not see a failure on the left of a pipe; stop as before if the
# sync failed (unknown golf venue, or an implausible number of removals).
[ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
SYNC_SUMMARY="$(grep '^SYNC_SUMMARY' "$SYNC_LOG" | sed 's/^SYNC_SUMMARY //')"

# 3. Generate stats.json
echo "[$(date)] Generating stats..."
npx tsx scripts/generate-stats.ts

# 3b. Check the data before committing or posting, as the scheduled workflow
# does, and stop if a check fails. vitest is a dev dependency: an install
# without dev dependencies skips the check, with a warning.
if [ -x node_modules/.bin/vitest ]; then
    echo "[$(date)] Checking the data..."
    if ! node_modules/.bin/vitest run tests/dataIntegrity.test.ts; then
        echo "[$(date)] ERROR: The data check failed. Nothing was committed or posted."
        exit 1
    fi
else
    echo "[$(date)] WARNING: vitest is not installed, so the data check was skipped."
fi

# 4. Check if golf-events.json has new data
if git diff --quiet data/golf-events.json data/trips.json data/corrections.json; then
    echo "[$(date)] No new golf data. Skipping commit to conserve build minutes."
    # Reset any stats.json/calendar-summary.json changes since we're not committing
    git checkout -- public/stats.json data/calendar-summary.json data/trips.json 2>/dev/null || true
else
    # 5. Commit and push changes (only when golf-events.json has new data)
    echo "[$(date)] Changes detected, committing..."
    git add data/calendar-summary.json data/golf-events.json data/trips.json data/corrections.json public/stats.json

    git commit -m "Auto-update golf data ($RUN_DATE_ET)

- Synced from Factbase calendar
- Golf days: ${SYNC_SUMMARY:-no changes}"

    echo "[$(date)] Pushing to GitHub..."
    git push
fi

# 6. Post to social media if today is a golf day (always check, has its own dedup logic)
echo "[$(date)] Checking social media posting..."
npx tsx scripts/post-social.ts || echo "[$(date)] Social posting skipped or failed"

echo "[$(date)] Done!"
