#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v gh >/dev/null 2>&1; then
  echo "Error: GitHub CLI (gh) is not installed."
  echo "Install with: brew install gh && gh auth login"
  exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "Error: GitHub CLI is not authenticated. Run: gh auth login"
  exit 1
fi

GRADLE_PROPS="android/gradle.properties"
KEYSTORE_FILE="android/app/upload.keystore"
ENV_FILE=".env"
SA_JSON="$(ls -1 techthainews-*.json 2>/dev/null | head -n 1 || true)"

for f in "$GRADLE_PROPS" "$KEYSTORE_FILE" "$ENV_FILE"; do
  if [ ! -f "$f" ]; then
    echo "Error: Required file not found: $f"
    exit 1
  fi
done

if [ -z "$SA_JSON" ] || [ ! -f "$SA_JSON" ]; then
  echo "Error: Google Play Service Account JSON (techthainews-*.json) not found in project root."
  exit 1
fi

read_prop() {
  local file="$1"
  local key="$2"
  grep -E "^${key}=" "$file" | tail -n 1 | cut -d'=' -f2- | tr -d '\r'
}

ANDROID_KEY_ALIAS="$(read_prop "$GRADLE_PROPS" "MYAPP_UPLOAD_KEY_ALIAS")"
ANDROID_STORE_PASSWORD="$(read_prop "$GRADLE_PROPS" "MYAPP_UPLOAD_STORE_PASSWORD")"
ANDROID_KEY_PASSWORD="$(read_prop "$GRADLE_PROPS" "MYAPP_UPLOAD_KEY_PASSWORD")"

EXPO_PUBLIC_SUPABASE_URL="$(read_prop "$ENV_FILE" "EXPO_PUBLIC_SUPABASE_URL")"
EXPO_PUBLIC_SUPABASE_ANON_KEY="$(read_prop "$ENV_FILE" "EXPO_PUBLIC_SUPABASE_ANON_KEY")"
EXPO_PUBLIC_RSS_FEED_URL="$(read_prop "$ENV_FILE" "EXPO_PUBLIC_RSS_FEED_URL")"
EXPO_PUBLIC_RSS_PROXY_URL="$(read_prop "$ENV_FILE" "EXPO_PUBLIC_RSS_PROXY_URL")"

echo "Uploading GitHub Actions Secrets to current repository..."

gh secret set GOOGLE_PLAY_SERVICE_ACCOUNT_JSON < "$SA_JSON"
base64 -i "$KEYSTORE_FILE" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64
printf '%s' "$ANDROID_KEY_ALIAS" | gh secret set ANDROID_KEY_ALIAS
printf '%s' "$ANDROID_STORE_PASSWORD" | gh secret set ANDROID_STORE_PASSWORD
printf '%s' "$ANDROID_KEY_PASSWORD" | gh secret set ANDROID_KEY_PASSWORD
printf '%s' "$EXPO_PUBLIC_SUPABASE_URL" | gh secret set EXPO_PUBLIC_SUPABASE_URL
printf '%s' "$EXPO_PUBLIC_SUPABASE_ANON_KEY" | gh secret set EXPO_PUBLIC_SUPABASE_ANON_KEY

if [ -n "$EXPO_PUBLIC_RSS_FEED_URL" ]; then
  printf '%s' "$EXPO_PUBLIC_RSS_FEED_URL" | gh secret set EXPO_PUBLIC_RSS_FEED_URL
fi
if [ -n "$EXPO_PUBLIC_RSS_PROXY_URL" ]; then
  printf '%s' "$EXPO_PUBLIC_RSS_PROXY_URL" | gh secret set EXPO_PUBLIC_RSS_PROXY_URL
fi

echo "Done! All Android Play Store CI/CD secrets have been synced to GitHub Secrets."
