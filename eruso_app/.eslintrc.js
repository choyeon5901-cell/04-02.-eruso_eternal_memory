/**
 * eruso_app/.eslintrc.js
 * Design System Guard — v0.2 규칙
 *
 * 핵심 규칙:
 * 1. HEX 하드코딩 금지 → tokens C.xxx 참조
 * 2. rgba/hsl 리터럴 금지 → tokens 색상 키 정의 후 참조
 * 3. Typography.family 직접 호출 금지 (Track C 재발 방지)
 *
 * 예외: .ds-exempt.yml 에 등록된 라인만 허용
 */
module.exports = {
  root: true,
  extends: ['@react-native'],
  rules: {
    // ── Design System Guard ──────────────────────────────────────
    'no-restricted-syntax': [
      'error',
      // HEX 하드코딩 금지
      {
        selector: "Literal[value=/^#[0-9a-fA-F]{3,8}$/]",
        message:
          '❌ HEX 하드코딩 금지. C.xxx (colors.js alias) 또는 tokens.Colors.xxx 를 사용하세요. ' +
          '외부 라이브러리 prop 예외는 .ds-exempt.yml 에 등록.',
      },
      // Typography.family 직접 호출 금지
      {
        selector:
          "MemberExpression[object.name='Typography'][property.name='family']",
        message:
          '❌ Typography.family 직접 호출 금지 (Track C). ' +
          'Typography.h1 / bodyLg / body / caption 등 프리셋 키를 사용하세요.',
      },
    ],
  },
  // rgba 리터럴은 Literal selector로 정확히 잡기 어려워 CI grep guard로 처리
};
