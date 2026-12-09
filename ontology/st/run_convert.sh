#!/bin/sh
ROOT=$(cd "$(dirname "$0")/.." && pwd)
# Read the twelve test exports (and the comments file, joined to the Twitter posts) into one corpus.
S="$ROOT/../fx"; F="$ROOT/../fx"
mkdir -p st/out
python3 tools/convert.py st/out/all.json $S/twitter_1000.csv:twitter --comments $F/twitter_comments.csv $S/reddit_1000.csv:reddit $S/youtube.csv:youtube $S/tiktok.csv:tiktok $S/instagram.json:instagram $S/telegram.json:telegram $S/mastodon.csv:mastodon $S/bluesky.ndjson:bluesky $S/whatsapp.tsv:whatsapp $S/generic.csv:generic $F/facebook_demo.csv:facebook $S/tiktok_real.csv:tiktok > st/out/coverage.txt
