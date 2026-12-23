#!/usr/bin/env npx tsx
/**
 * Post to BlueSky when Trump is golfing today.
 *
 * Twitter/X posting is commented out below — the free API tier was
 * removed, so writes fail. Code is preserved in case a free tier comes
 * back; if so, uncomment the TWITTER/X section and the Twitter branch in
 * main() to re-enable.
 *
 * Usage: npx tsx scripts/post-social.ts [--force]
 *
 * --force: Post even if already posted today (for testing)
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { runInstant } from '../utils/runClock';
import { buildMessage, type PostStats } from '../utils/socialPost';

// Load environment variables from .env file
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8');
    envContent.split('\n').forEach(line => {
        const match = line.match(/^([^#=]+)=(.*)$/);
        if (match) {
            process.env[match[1].trim()] = match[2].trim();
        }
    });
}

const PROJECT_DIR = path.join(__dirname, '..');
const STATS_PATH = path.join(PROJECT_DIR, 'public', 'stats.json');
const LAST_POST_BLUESKY = path.join(PROJECT_DIR, '.last-social-post-bluesky');
// const LAST_POST_TWITTER = path.join(PROJECT_DIR, '.last-social-post-twitter');

interface Stats extends PostStats {
    currentDate: string;
    isGolfingToday: boolean;
}

// ============== BLUESKY ==============

async function postToBluesky(text: string): Promise<boolean> {
    const handle = process.env.BLUESKY_HANDLE;
    const password = process.env.BLUESKY_PASSWORD;

    if (!handle || !password) {
        console.log('[BlueSky] Missing credentials, skipping');
        return false;
    }

    try {
        // 1. Create session (login)
        const sessionRes = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: handle, password }),
        });

        if (!sessionRes.ok) {
            const err = await sessionRes.text();
            console.error('[BlueSky] Login failed:', err);
            return false;
        }

        const session = await sessionRes.json() as { did: string; accessJwt: string };

        // 2. Create post
        // Calculate byte offsets for the URL facet (Bluesky requires byte positions)
        const siteUrl = 'https://istrumpgolfing.today';
        const urlCharStart = text.indexOf(siteUrl);
        const encoder = new TextEncoder();
        const byteStart = urlCharStart >= 0 ? encoder.encode(text.slice(0, urlCharStart)).length : -1;
        const byteEnd = byteStart >= 0 ? byteStart + encoder.encode(siteUrl).length : -1;

        const record: Record<string, unknown> = {
            text,
            createdAt: new Date().toISOString(),
        };

        if (byteStart >= 0) {
            record.facets = [{
                index: { byteStart, byteEnd },
                features: [{
                    $type: 'app.bsky.richtext.facet#link',
                    uri: siteUrl,
                }],
            }];
        }

        const postRes = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.accessJwt}`,
            },
            body: JSON.stringify({
                repo: session.did,
                collection: 'app.bsky.feed.post',
                record,
            }),
        });

        if (!postRes.ok) {
            const err = await postRes.text();
            console.error('[BlueSky] Post failed:', err);
            return false;
        }

        console.log('[BlueSky] Posted successfully!');
        return true;
    } catch (error) {
        console.error('[BlueSky] Error:', error);
        return false;
    }
}

// ============== TWITTER/X (disabled — no free API tier) ==============
/*
function generateOAuthSignature(
    method: string,
    url: string,
    params: Record<string, string>,
    consumerSecret: string,
    tokenSecret: string
): string {
    // Sort and encode parameters
    const sortedParams = Object.keys(params)
        .sort()
        .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join('&');

    // Create signature base string
    const signatureBase = [
        method.toUpperCase(),
        encodeURIComponent(url),
        encodeURIComponent(sortedParams),
    ].join('&');

    // Create signing key
    const signingKey = `${encodeURIComponent(consumerSecret)}&${encodeURIComponent(tokenSecret)}`;

    // Generate HMAC-SHA1 signature
    const signature = crypto
        .createHmac('sha1', signingKey)
        .update(signatureBase)
        .digest('base64');

    return signature;
}

function generateOAuthHeader(
    method: string,
    url: string,
    extraParams: Record<string, string> = {}
): string {
    const apiKey = process.env.TWITTER_API_KEY!;
    const apiSecret = process.env.TWITTER_API_SECRET!;
    const accessToken = process.env.TWITTER_ACCESS_TOKEN!;
    const accessTokenSecret = process.env.TWITTER_ACCESS_TOKEN_SECRET!;

    const oauthParams: Record<string, string> = {
        oauth_consumer_key: apiKey,
        oauth_nonce: crypto.randomBytes(16).toString('hex'),
        oauth_signature_method: 'HMAC-SHA1',
        oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
        oauth_token: accessToken,
        oauth_version: '1.0',
    };

    // Combine OAuth params with any extra params for signature
    const allParams = { ...oauthParams, ...extraParams };

    // Generate signature
    oauthParams.oauth_signature = generateOAuthSignature(
        method,
        url,
        allParams,
        apiSecret,
        accessTokenSecret
    );

    // Build Authorization header
    const headerParams = Object.keys(oauthParams)
        .sort()
        .map(key => `${encodeURIComponent(key)}="${encodeURIComponent(oauthParams[key])}"`)
        .join(', ');

    return `OAuth ${headerParams}`;
}

async function postToTwitter(text: string): Promise<boolean> {
    const apiKey = process.env.TWITTER_API_KEY;
    const apiSecret = process.env.TWITTER_API_SECRET;
    const accessToken = process.env.TWITTER_ACCESS_TOKEN;
    const accessTokenSecret = process.env.TWITTER_ACCESS_TOKEN_SECRET;

    if (!apiKey || !apiSecret || !accessToken || !accessTokenSecret) {
        console.log('[Twitter] Missing credentials, skipping');
        return false;
    }

    try {
        const url = 'https://api.twitter.com/2/tweets';
        const body = JSON.stringify({ text });

        const authHeader = generateOAuthHeader('POST', url);

        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': authHeader,
            },
            body,
        });

        if (!res.ok) {
            const err = await res.text();
            console.error('[Twitter] Post failed:', res.status, err);
            return false;
        }

        const result = await res.json();
        console.log('[Twitter] Posted successfully! Tweet ID:', (result as { data?: { id?: string } }).data?.id);
        return true;
    } catch (error) {
        console.error('[Twitter] Error:', error);
        return false;
    }
}
*/

// ============== MAIN ==============

function getTodayEST(): string {
    // Eastern Time date of this run (RUN_AT when the workflow sets it), as
    // YYYY-MM-DD; the 'en-CA' locale formats it that way.
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(runInstant());
}

function hasPostedToday(): boolean {
    if (!fs.existsSync(LAST_POST_BLUESKY)) {
        return false;
    }
    const lastPost = fs.readFileSync(LAST_POST_BLUESKY, 'utf-8').trim();
    return lastPost === getTodayEST();
}

function markPosted(): void {
    fs.writeFileSync(LAST_POST_BLUESKY, getTodayEST());
}

async function main(): Promise<void> {
    const forcePost = process.argv.includes('--force');
    const today = getTodayEST();

    console.log(`[${new Date().toISOString()}] Checking if we should post...`);
    console.log(`[Info] Today (EST): ${today}`);

    // Load stats
    if (!fs.existsSync(STATS_PATH)) {
        console.error('[Error] stats.json not found');
        process.exit(1);
    }

    const stats: Stats = JSON.parse(fs.readFileSync(STATS_PATH, 'utf-8'));

    // Post only when today is a counted golf day. stats.json counts today
    // only from rows the press pool has already logged, never from the
    // schedule published the night before.
    if (stats.currentDate !== today) {
        console.log(`[Info] stats.json is for ${stats.currentDate}, not ${today}; skipping post`);
        process.exit(0);
    }
    if (!stats.isGolfingToday) {
        console.log('[Info] Today is not a golf day, skipping post');
        process.exit(0);
    }

    console.log('[Info] Today IS a golf day!');

    const needBluesky = forcePost || !hasPostedToday();

    if (!needBluesky) {
        console.log('[Info] Already posted today, skipping');
        process.exit(0);
    }

    // Build the post message
    const message = buildMessage(stats);

    console.log(`[Info] Posting: "${message}"`);

    const blueskySuccess = await postToBluesky(message);
    if (blueskySuccess) markPosted();

    // Twitter/X branch disabled — see comment at top of file.
    // if (needTwitter) {
    //     twitterSuccess = await postToTwitter(message);
    //     if (twitterSuccess) markPosted('twitter');
    // }

    if (!blueskySuccess) {
        console.error('[Error] Failed to post to BlueSky');
        process.exit(1);
    }

    console.log('[Info] Done!');
}

main().catch(err => {
    console.error('[Fatal]', err);
    process.exit(1);
});
