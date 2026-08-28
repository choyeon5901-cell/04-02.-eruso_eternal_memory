/**
 * _staging/GuestbookScreen.draft.js
 *
 * ⚠️  STAGING ONLY — import 연결 없음, AppNavigator 미등록
 * ⚠️  비즈니스 로직 hook 미연결 (골격 레이아웃만)
 * ⚠️  검증 통과 후 src/screens/GuestbookScreen.js로 머지
 *
 * 레이아웃 레퍼런스:
 *   - 보케 배경: bg-bokeh-candles.jpg (ImageBackground)
 *   - 글래스 시트: rgba(255,255,255,0.92) — expo-blur 없음
 *   - 추천 표현 칩: 가로 스크롤 (MOOD_CHIPS)
 *   - 관계 칩: REL_OPTIONS (기존 비즈니스 로직 그대로)
 *   - CTA: 등록하기 / 임시저장(placeholder) / 취소
 *
 * 비즈니스 로직 연결 지점 (머지 시 추가):
 *   - getGuestbook / postGuestbookGuest / getUser / BASE_URL
 *   - load / handlePost / handleShare / handleOpenBrowser
 *   - entries / guestName / message / relation / posting / isLoggedIn
 */

import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  ImageBackground, FlatList, KeyboardAvoidingView,
  Platform, StyleSheet, SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Typography, Shadows, Radius } from '../theme/tokens';
import { ICONS } from '../constants/iconMap';

// ─────────────────────────────────────────────────────────────────
// 상수 (비즈니스 로직 없음)
// ─────────────────────────────────────────────────────────────────

/** 관계 선택 칩 — 기존 REL_OPTIONS 그대로 유지 */
const REL_OPTIONS = [
  { key: 'family',       label: '가족' },
  { key: 'friend',       label: '친구' },
  { key: 'colleague',    label: '동료' },
  { key: 'acquaintance', label: '지인' },
  { key: 'other',        label: '기타' },
];

/** 추천 표현 칩 — 신규 (비즈니스 로직 없음, 클릭 시 message에 append) */
const MOOD_CHIPS = [
  '사랑합니다',
  '그리움',
  '영원히',
  '고맙습니다',
  '보고싶습니다',
  '잊지 않겠습니다',
  '평안하세요',
  '함께해서 행복했습니다',
];

/** 글자 수 기본 제한 (UX 가이드용, validation은 서버 담당) */
const MAX_CHARS = 500;
const MAX_NAME_CHARS = 20;

// 보케 배경 이미지
const BOKEH_BG = require('../assets/bg-bokeh-candles.jpg');

// ─────────────────────────────────────────────────────────────────
// Draft 컴포넌트 (골격 — 데이터 미연결)
// ─────────────────────────────────────────────────────────────────

export default function GuestbookScreenDraft({ route }) {
  // ── 골격 전용 로컬 상태 (머지 시 비즈니스 hook으로 대체) ──
  const memorial = route?.params?.memorial ?? {
    id: 0,
    title: '추모관',
    is_public: true,
    deceased: { name: '고인명' },
  };

  const [guestName, setGuestName]   = useState('');
  const [message,   setMessage]     = useState('');
  const [relation,  setRelation]    = useState('');
  const [charCount, setCharCount]   = useState(0);

  const deceasedName = memorial.deceased?.name || memorial.title;

  // 추천 표현 칩 → 메시지에 append
  const handleMoodChip = (chip) => {
    const next = message ? `${message} ${chip}` : chip;
    if (next.length > MAX_CHARS) return;
    setMessage(next);
    setCharCount(next.length);
  };

  const handleMessageChange = (text) => {
    if (text.length > MAX_CHARS) return;
    setMessage(text);
    setCharCount(text.length);
  };

  // ── NAV 뒤로가기 (머지 시 navigation.goBack() 연결) ──
  const handleBack = () => {};

  // ── CTA 등록 (머지 시 handlePost 연결) ──
  const handleSubmit = () => {};

  // ── 임시저장 (P2, 현재 placeholder) ──
  const handleDraft = () => {};

  return (
    <ImageBackground source={BOKEH_BG} style={S.bg} resizeMode="cover">
      {/* 어두운 오버레이 */}
      <View style={S.overlay} />

      <SafeAreaView style={S.safe}>
        {/* ── NAV 바 ── */}
        <View style={S.nav}>
          <TouchableOpacity
            style={S.navBack}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="뒤로 가기"
          >
            <Ionicons name={ICONS.arrowBack} size={22} color={Colors.cream100} />
          </TouchableOpacity>

          <Text style={S.navTitle} numberOfLines={1}>
            {deceasedName} 님의 추모록
          </Text>

          {/* 공유 버튼 (머지 시 handleShare 연결) */}
          <TouchableOpacity
            style={S.navAction}
            onPress={() => {}}
            accessibilityRole="button"
            accessibilityLabel="공유"
          >
            <Ionicons name={ICONS.share} size={20} color={Colors.gold600} />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          style={S.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={80}
        >
          <ScrollView
            style={S.flex}
            contentContainerStyle={S.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* ── 글래스 입력 시트 ── */}
            <View style={S.glassSheet}>

              {/* 섹션 타이틀 */}
              <View style={S.sectionHeader}>
                <Ionicons name={ICONS.book} size={16} color={Colors.gold600} />
                <Text style={S.sectionTitle}>추모 글 남기기</Text>
              </View>

              {/* 비로그인 안내 */}
              <View style={S.guestNote}>
                <Ionicons name={ICONS.info} size={14} color={Colors.ink400} />
                <Text style={S.guestNoteText}>
                  로그인 없이도 방명록을 남길 수 있습니다
                </Text>
              </View>

              {/* 이름 입력 */}
              <Text style={S.label}>이름</Text>
              <TextInput
                style={S.input}
                placeholder="홍길동 (익명 가능)"
                placeholderTextColor={Colors.ink400}
                value={guestName}
                onChangeText={(t) =>
                  t.length <= MAX_NAME_CHARS && setGuestName(t)
                }
                maxLength={MAX_NAME_CHARS}
                returnKeyType="next"
                accessibilityLabel="방문자 이름 입력"
              />

              {/* 관계 칩 */}
              <Text style={S.label}>관계</Text>
              <View style={S.chipRow}>
                {REL_OPTIONS.map((r) => {
                  const active = relation === r.key;
                  return (
                    <TouchableOpacity
                      key={r.key}
                      style={[S.relChip, active && S.relChipActive]}
                      onPress={() =>
                        setRelation((prev) => (prev === r.key ? '' : r.key))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`관계: ${r.label}`}
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[S.relChipText, active && S.relChipTextActive]}
                      >
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* 추천 표현 칩 (가로 스크롤) */}
              <Text style={S.label}>추천 표현</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={S.moodRow}
                style={S.moodScroll}
              >
                {MOOD_CHIPS.map((chip) => (
                  <TouchableOpacity
                    key={chip}
                    style={S.moodChip}
                    onPress={() => handleMoodChip(chip)}
                    accessibilityRole="button"
                    accessibilityLabel={`추천 표현: ${chip}`}
                  >
                    <Text style={S.moodChipText}>{chip}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* 메시지 입력 */}
              <View style={S.messageHeader}>
                <Text style={S.label}>메시지 *</Text>
                <Text
                  style={[
                    S.charCount,
                    charCount > MAX_CHARS * 0.9 && S.charCountWarn,
                  ]}
                >
                  {charCount}/{MAX_CHARS}
                </Text>
              </View>
              <TextInput
                style={[S.input, S.textarea]}
                placeholder={`${deceasedName}님께 추모의 말씀을 전해주세요...`}
                placeholderTextColor={Colors.ink400}
                value={message}
                onChangeText={handleMessageChange}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                maxLength={MAX_CHARS}
                accessibilityLabel="추모 메시지 입력"
              />

              {/* CTA 버튼 3종 */}
              <View style={S.ctaRow}>
                {/* 임시저장 (placeholder) */}
                <TouchableOpacity
                  style={S.draftBtn}
                  onPress={handleDraft}
                  accessibilityRole="button"
                  accessibilityLabel="임시저장"
                >
                  <Ionicons
                    name={ICONS.download}
                    size={15}
                    color={Colors.ink500}
                  />
                  <Text style={S.draftBtnText}>임시저장</Text>
                </TouchableOpacity>

                {/* 등록하기 */}
                <TouchableOpacity
                  style={S.submitBtn}
                  onPress={handleSubmit}
                  accessibilityRole="button"
                  accessibilityLabel="방명록 등록"
                >
                  <Ionicons name={ICONS.send} size={16} color={Colors.cream50} />
                  <Text style={S.submitBtnText}>등록하기</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* ── 방명록 목록 (placeholder) ── */}
            <View style={S.listSection}>
              <Text style={S.listTitle}>방명록</Text>
              {/* 머지 시 FlatList + entries 연결 */}
              <View style={S.emptyState}>
                <Ionicons name={ICONS.book} size={32} color={Colors.gold600} />
                <Text style={S.emptyText}>
                  아직 방명록이 없습니다{'\n'}첫 번째 추모 글을 남겨보세요
                </Text>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ImageBackground>
  );
}

// ─────────────────────────────────────────────────────────────────
// StyleSheet — var(--eruso-*) 대응 토큰 100%
// ─────────────────────────────────────────────────────────────────

const S = StyleSheet.create({
  // ── 배경 / 레이아웃 ──
  bg: {
    flex: 1,
    backgroundColor: Colors.navy900,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: `rgba(${13},${24},${41},0.55)`,  // navy900 0.55
  },
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing['2xl'],
  },

  // ── NAV ──
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: `rgba(${13},${24},${41},0.72)`,  // navy900 0.72
    borderBottomWidth: 1,
    borderBottomColor: `rgba(${199},${166},${91},0.18)`,  // gold600 0.18
  },
  navBack: {
    padding: Spacing.xs,
    marginRight: Spacing.xs,
  },
  navTitle: {
    flex: 1,
    fontFamily: Typography.family.display,
    fontSize: Typography.size.md,
    fontWeight: '600',
    color: Colors.cream50,
    letterSpacing: -0.3,
  },
  navAction: {
    padding: Spacing.xs,
    marginLeft: Spacing.xs,
  },

  // ── 글래스 입력 시트 ──
  glassSheet: {
    marginTop: Spacing.lg,
    backgroundColor: `rgba(${255},${255},${255},0.92)`,  // white 0.92
    borderRadius: 2,
    padding: Spacing.lg,
    ...Shadows.card,
  },

  // ── 섹션 헤더 ──
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Typography.family.display,
    fontSize: Typography.size.lg,
    fontWeight: '700',
    color: Colors.navy900,
    letterSpacing: -0.4,
  },

  // ── 비로그인 안내 ──
  guestNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: `rgba(${199},${166},${91},0.08)`,  // gold600 0.08
    borderRadius: 2,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    marginBottom: Spacing.md,
  },
  guestNoteText: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.sm,
    color: Colors.ink500,
  },

  // ── 라벨 ──
  label: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.ink700,
    marginBottom: 6,
    marginTop: Spacing.sm,
  },

  // ── 입력 필드 ──
  input: {
    backgroundColor: Colors.cream50,
    borderWidth: 1.5,
    borderColor: Colors.glassBorder,
    borderRadius: 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontFamily: Typography.family.body,
    fontSize: Typography.size.base,
    color: Colors.ink900,
  },
  textarea: {
    height: 120,
    paddingTop: 10,
  },

  // ── 관계 칩 ──
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: 4,
  },
  relChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: Colors.glassBorder,
    backgroundColor: Colors.cream50,
  },
  relChipActive: {
    backgroundColor: Colors.gold600,
    borderColor: Colors.gold600,
  },
  relChipText: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.sm,
    color: Colors.ink600,
  },
  relChipTextActive: {
    color: Colors.cream50,
    fontWeight: '600',
  },

  // ── 추천 표현 칩 ──
  moodScroll: {
    marginBottom: 4,
  },
  moodRow: {
    gap: Spacing.xs,
    paddingVertical: 4,
    paddingRight: Spacing.md,
  },
  moodChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: `rgba(${199},${166},${91},0.4)`,  // gold600 0.4
    backgroundColor: `rgba(${199},${166},${91},0.08)`,  // gold600 0.08
  },
  moodChipText: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.xs,
    color: Colors.gold700,
    fontWeight: '500',
  },

  // ── 글자 수 ──
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  charCount: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.xs,
    color: Colors.ink400,
    marginBottom: 6,
  },
  charCountWarn: {
    color: Colors.danger,
  },

  // ── CTA 버튼 ──
  ctaRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  draftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: Colors.glassBorder,
    backgroundColor: Colors.cream50,
  },
  draftBtnText: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.sm,
    color: Colors.ink500,
    fontWeight: '500',
  },
  submitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 2,
    backgroundColor: Colors.gold600,
    ...Shadows.btn,
  },
  submitBtnText: {
    fontFamily: Typography.family.display,
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.cream50,
    letterSpacing: -0.2,
  },

  // ── 방명록 목록 ──
  listSection: {
    marginTop: Spacing.xl,
  },
  listTitle: {
    fontFamily: Typography.family.display,
    fontSize: Typography.size.lg,
    fontWeight: '700',
    color: Colors.cream100,
    marginBottom: Spacing.md,
    letterSpacing: -0.4,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing['2xl'],
    gap: Spacing.sm,
  },
  emptyText: {
    fontFamily: Typography.family.body,
    fontSize: Typography.size.sm,
    color: Colors.ink300,
    textAlign: 'center',
    lineHeight: 22,
  },
});
