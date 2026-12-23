#!/bin/bash
# Fetches the latest Trump calendar from Factbase and saves it locally
# Usage: ./scripts/fetch-calendar.sh
# Schedule with cron: 0 */2 * * * /path/to/istrumpgolfing.today/scripts/fetch-calendar.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
OUTPUT_FILE="$PROJECT_DIR/data/rollcall_calendar.json"
SUMMARY_FILE="$PROJECT_DIR/data/calendar-summary.json"
URL="https://media-cdn.factba.se/rss/json/trump/calendar-full.json"

echo "[$(date)] Fetching calendar from Factbase..."

# Add cache-busting timestamp and no-cache headers to avoid stale CDN data
TIMESTAMP=$(date +%s)
if curl -sf \
    -H "Cache-Control: no-cache, no-store, must-revalidate" \
    -H "Pragma: no-cache" \
    -H "Expires: 0" \
    "${URL}?_=${TIMESTAMP}" \
    -o "$OUTPUT_FILE.tmp"; then

    # Check if fetched data has a newer date than existing file
    if [ -f "$OUTPUT_FILE" ]; then
        # Extract the latest date from each file using jq for robust JSON parsing
        NEW_DATE=$(jq -r '.[0].date // empty' "$OUTPUT_FILE.tmp")
        OLD_DATE=$(jq -r '.[0].date // empty' "$OUTPUT_FILE")

        echo "[$(date)] Existing data latest date: $OLD_DATE"
        echo "[$(date)] Fetched data latest date: $NEW_DATE"

        # Compare dates (lexicographic comparison works for YYYY-MM-DD format)
        if [[ "$NEW_DATE" < "$OLD_DATE" ]]; then
            echo "[$(date)] WARNING: Fetched data ($NEW_DATE) is older than existing data ($OLD_DATE)"
            echo "[$(date)] Keeping existing file to preserve newer data"
            rm -f "$OUTPUT_FILE.tmp"
            exit 0
        fi
    elif [ -f "$SUMMARY_FILE" ]; then
        # No calendar here yet (a fresh checkout: it is not committed). Compare
        # with the newest date the last sync saw, and stop if this copy is
        # older: syncing it would drop recent golf days until the next run.
        NEW_DATE=$(jq -r '.[0].date // empty' "$OUTPUT_FILE.tmp")
        OLD_DATE=$(jq -r '.latestDate // empty' "$SUMMARY_FILE")

        echo "[$(date)] Last synced calendar's latest date: $OLD_DATE"
        echo "[$(date)] Fetched data latest date: $NEW_DATE"

        if [[ "$NEW_DATE" < "$OLD_DATE" ]]; then
            echo "[$(date)] ERROR: Fetched data ($NEW_DATE) is older than the last sync ($OLD_DATE). Try again later." >&2
            rm -f "$OUTPUT_FILE.tmp"
            exit 1
        fi
    fi

    mv "$OUTPUT_FILE.tmp" "$OUTPUT_FILE"
    echo "[$(date)] Successfully saved to $OUTPUT_FILE"
else
    echo "[$(date)] ERROR: Failed to fetch calendar" >&2
    rm -f "$OUTPUT_FILE.tmp"
    exit 1
fi
