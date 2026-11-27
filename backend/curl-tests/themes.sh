#!/usr/bin/env bash
# Chat theme API smoke tests.
# Usage:
#   BASE=http://127.0.0.1:8787 TOKEN=<user-jwt> ADMIN_TOKEN=<admin-jwt> ./curl-tests/themes.sh
set -euo pipefail

BASE="${BASE:-http://127.0.0.1:8787}"
TOKEN="${TOKEN:-}"
ADMIN_TOKEN="${ADMIN_TOKEN:-}"

echo "== GET /api/themes (user) =="
curl -sS -i -H "Authorization: Bearer ${TOKEN}" "${BASE}/api/themes" | head -40
echo

echo "== GET /api/themes with If-None-Match =="
curl -sS -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H 'If-None-Match: "themes-v1"' \
  "${BASE}/api/themes"
echo

echo "== PUT /api/me/chat-theme =="
curl -sS -X PUT \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"themeId":null}' \
  "${BASE}/api/me/chat-theme"
echo

echo "== GET /api/admin/themes (admin) =="
curl -sS -H "Authorization: Bearer ${ADMIN_TOKEN}" "${BASE}/api/admin/themes" | head -c 500
echo

echo "== POST /api/admin/themes (create draft) =="
curl -sS -X POST \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"slug":"midnight","name":"Midnight","config":{"colors":{"primary":"#A828F5","background":"#0A0A0A","surface":"#1A1A1A","text":"#F7F7F7","accent":"#C77DFF"},"radius":12,"wallpaper":{"type":"solid","color":"#0A0A0A"}}}' \
  "${BASE}/api/admin/themes"
echo

echo "== POST /api/admin/themes/upload-url (admin) =="
curl -sS -X POST \
  -H "Authorization: Bearer ${ADMIN_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"kind":"wallpaper","contentType":"image/png"}' \
  "${BASE}/api/admin/themes/upload-url"
echo

# Replace THEME_ID below to exercise the remaining routes.
THEME_ID="${THEME_ID:-}"
if [ -n "${THEME_ID}" ]; then
  echo "== GET /api/admin/themes/:id =="
  curl -sS -H "Authorization: Bearer ${ADMIN_TOKEN}" "${BASE}/api/admin/themes/${THEME_ID}"
  echo

  echo "== GET /api/admin/themes/:id/audit =="
  curl -sS -H "Authorization: Bearer ${ADMIN_TOKEN}" "${BASE}/api/admin/themes/${THEME_ID}/audit"
  echo

  echo "== PUT /api/admin/themes/:id =="
  curl -sS -X PUT \
    -H "Authorization: Bearer ${ADMIN_TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{"name":"Midnight v2"}' \
    "${BASE}/api/admin/themes/${THEME_ID}"
  echo

  echo "== POST /api/admin/themes/:id/publish =="
  curl -sS -X POST -H "Authorization: Bearer ${ADMIN_TOKEN}" "${BASE}/api/admin/themes/${THEME_ID}/publish"
  echo

  echo "== POST /api/admin/themes/:id/unpublish =="
  curl -sS -X POST -H "Authorization: Bearer ${ADMIN_TOKEN}" "${BASE}/api/admin/themes/${THEME_ID}/unpublish"
  echo

  echo "== DELETE /api/admin/themes/:id (archive) =="
  curl -sS -X DELETE -H "Authorization: Bearer ${ADMIN_TOKEN}" "${BASE}/api/admin/themes/${THEME_ID}"
  echo
fi
