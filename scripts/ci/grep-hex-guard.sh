#!/usr/bin/env bash
# scripts/ci/grep-hex-guard.sh
# Design System Guard — ESLint가 못 잡는 케이스 백업
# HEX/family 직접 호출이 0건이어야 통과
set -e

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

EXEMPT_FILE=".ds-exempt.yml"
TARGETS=("eruso_app/src/screens" "eruso_app/src/components" "frontend/src/pages" "frontend/src/components")

# 대상 디렉토리 중 존재하는 것만 필터
EXISTING=()
for t in "${TARGETS[@]}"; do
  [ -d "$t" ] && EXISTING+=("$t")
done

if [ ${#EXISTING[@]} -eq 0 ]; then
  echo "⚠️  대상 디렉토리 없음 — 통과"
  exit 0
fi

# 1) 후보 라인 수집 (HEX / rgba / Typography.family)
TMP="$(mktemp)"
grep -RInE \
  '"#[0-9a-fA-F]{3,8}"|'"'"'#[0-9a-fA-F]{3,8}'"'"'|rgba?\(|hsla?\(|Typography\.family' \
  "${EXISTING[@]}" \
  --include='*.js' --include='*.jsx' --include='*.ts' --include='*.tsx' \
  > "$TMP" || true

# 2) exempt 라인 제거
if [ -f "$EXEMPT_FILE" ]; then
  awk '/^ - /{gsub(/^ - /,""); sub(/ #.*$/,""); print}' "$EXEMPT_FILE" \
    | while IFS= read -r ex; do
        [ -z "$ex" ] && continue
        sed -i.bak -E "\\|^${ex//\//\\/}:|d" "$TMP" 2>/dev/null || true
      done
  rm -f "${TMP}.bak"
fi

# 3) 판정
HITS=$(wc -l < "$TMP" | tr -d ' ')
if [ "$HITS" -gt 0 ]; then
  echo ""
  echo "❌ Design System Guard — HEX/family 직접 호출 ${HITS} 건 발견:"
  echo ""
  cat "$TMP"
  echo ""
  echo "→ tokens (C.xxx / CSS var) 로 교체하거나 .ds-exempt.yml 에 사유와 함께 등록."
  rm -f "$TMP"
  exit 1
fi

rm -f "$TMP"
echo "✅ Design System Guard — HEX/family 직접 호출 0건. 통과."
