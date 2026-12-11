#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p assets
echo "Optimizing JPG/PNG assets in ./assets for fast iPhone PWA loading..."
shopt -s nullglob
count=0
for f in assets/*.png assets/*.jpeg assets/*.PNG assets/*.JPEG; do
  base="${f%.*}"
  sips -s format jpeg -s formatOptions 84 -Z 960 "$f" --out "${base}.jpg" >/dev/null
  rm -f "$f"
  count=$((count + 1))
done
for f in assets/*.jpg assets/*.JPG; do
  sips -s format jpeg -s formatOptions 84 -Z 960 "$f" --out "$f" >/dev/null
  count=$((count + 1))
done

echo "Processed $count image(s)."
git add assets sw.js
if ! git diff --cached --quiet; then
  git commit -m "R.EVO v6.0: sync & optimize Solo Monarch visual assets"
  GIT_TERMINAL_PROMPT=0 git push origin main
  echo "Pushed live to GitHub Pages!"
else
  echo "No new asset changes to push."
fi
