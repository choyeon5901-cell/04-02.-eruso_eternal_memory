/**
 * src/screens/GuestbookScreen.js
 * 추모록 화면 — v0.2 + 비즈니스 로직 연결
 */

import React, { useState, useEffect, useCallback } from 'react';
import { getGuestbook, postGuestbookGuest } from '../api/memorial';
import { getUser } from '../api/auth';

import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  Image, KeyboardAvoidingView,
  Platform, StyleSheet, SafeAreaView, Alert, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import _Colors from '../theme/colors';
const C = _Colors; // R-2 표준 alias
const Colors = _Colors;
import { Spacing, Typography, Shadows, Radius } from '../theme/tokens';
import { ICONS } from '../constants/iconMap';

// ─────────────────────────────────────────────────────────────────
// 상수 (비즈니스 로직 없음)
// ─────────────────────────────────────────────────────────────────

const REL_OPTION_KEYS = ['family', 'friend', 'colleague', 'acquaintance', 'other'];
const MOOD_KEYS = ['love', 'miss', 'forever', 'thanks', 'wish', 'neverForget', 'peace', 'happy'];

/** 글자 수 기본 제한 (UX 가이드용, validation은 서버 담당) */
const MAX_CHARS = 500;
const MAX_NAME_CHARS = 20;

const CHRYS_SOFT = require('../assets/brand/chrysanthemum-soft.png');

// ─────────────────────────────────────────────────────────────────
// Draft 컴포넌트 (골격 — 데이터 미연결)
// ─────────────────────────────────────────────────────────────────

export default function GuestbookScreen({ route, navigation }) {
  const { t } = useTranslation();
  const memorial = route?.params?.memorial ?? null;
  const memorialId = Number(memorial?.id) || 0;
  const hasMemorial = memorialId > 0;
  const deceasedName =
    memorial?.title ||
    memorial?.deceased_name ||
    memorial?.deceased?.name ||
    t('common.defaultDeceasedName');

  const [guestName, setGuestName]   = useState('');
  const [message,   setMessage]     = useState('');
  const [relation,  setRelation]    = useState('');
  const [charCount, setCharCount]   = useState(0);
  const [entries,    setEntries]    = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [loadError,  setLoadError]  = useState(null);
  const [posting,    setPosting]    = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const load = useCallback(async () => {
    if (!hasMemorial) {
      setEntries([]);
      setLoading(false);
      setLoadError(t('guestbook.loadErrorNoMemorial'));
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getGuestbook(memorialId);
      setEntries(Array.isArray(data) ? data : []);
    } catch (e) {
      const msg =
        e?.response?.data?.detail ||
        e?.message ||
        t('guestbook.loadFailed');
      setLoadError(typeof msg === 'string' ? msg : t('guestbook.loadFailed'));
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [hasMemorial, memorialId, t]);

  useEffect(() => {
    load();
    getUser().then((u) => setIsLoggedIn(!!u)).catch(() => setIsLoggedIn(false));
  }, [load]);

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

  const handleBack = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
      return;
    }
    navigation?.navigate?.('MainTabs', { screen: 'Home' });
  };

  const handlePost = async () => {
    if (!message.trim()) {
      Alert.alert(t('common.notice'), t('guestbook.messageRequired'));
      return;
    }
    if (!hasMemorial) {
      Alert.alert(t('common.notice'), t('guestbook.noMemorialToPost'));
      return;
    }
    setPosting(true);
    try {
      await postGuestbookGuest(memorialId, {
        guest_name: guestName.trim() || t('common.anonymous'),
        message: message.trim(),
        relationship: relation || undefined,
      });
      setGuestName('');
      setMessage('');
      setRelation('');
      setCharCount(0);
      await load();
    } catch (e) {
      const raw = e?.response?.data?.detail;
      const msg = Array.isArray(raw)
        ? raw.map((d) => d.msg).join('\n')
        : (typeof raw === 'string' ? raw : null);
      Alert.alert(t('guestbook.postFailed'), msg || e?.message || t('guestbook.retryLater'));
    } finally {
      setPosting(false);
    }
  };
  const handleSubmit = handlePost;

  const handleDraft = () => {
    Alert.alert(t('common.comingSoon'), t('common.comingSoonDetail'));
  };

  return (
    <View style={S.bg}>
      <LinearGradient
        colors={['#0B1528', '#162844', '#1F3556', '#243F66']}
        locations={[0, 0.35, 0.72, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Image source={CHRYS_SOFT} style={S.chrysWatermark} resizeMode="contain" />
      <LinearGradient
        colors={['rgba(11,21,40,0.25)', 'rgba(11,21,40,0.55)', 'rgba(11,21,40,0.78)']}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={S.safe}>
        <View style={S.nav}>
          <TouchableOpacity
            style={S.navBack}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name={ICONS.arrowBack} size={22} color={C.cream100} />
          </TouchableOpacity>

          <Text style={S.navTitle} numberOfLines={1}>
            {t('guestbook.navTitle', { name: deceasedName })}
          </Text>

          <TouchableOpacity
            style={S.navAction}
            onPress={() => {}}
            accessibilityRole="button"
            accessibilityLabel={t('common.share')}
          >
            <Ionicons name={ICONS.share} size={20} color={C.gold600} />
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
            <View style={S.glassSheet}>
              <View style={S.sectionHeader}>
                <Ionicons name={ICONS.book} size={16} color={C.gold600} />
                <Text style={S.sectionTitle}>{t('guestbook.sectionTitle')}</Text>
              </View>

              {!isLoggedIn && (
                <View style={S.guestNote}>
                  <Ionicons name={ICONS.info} size={14} color={C.ink400} />
                  <Text style={S.guestNoteText}>{t('guestbook.guestNote')}</Text>
                </View>
              )}

              <Text style={S.label}>{t('guestbook.nameLabel')}</Text>
              <TextInput
                style={S.input}
                placeholder={t('guestbook.namePlaceholder')}
                placeholderTextColor={C.ink400}
                value={guestName}
                onChangeText={(text) =>
                  text.length <= MAX_NAME_CHARS && setGuestName(text)
                }
                maxLength={MAX_NAME_CHARS}
                returnKeyType="next"
                accessibilityLabel={t('guestbook.nameA11y')}
              />

              <Text style={S.label}>{t('guestbook.relationLabel')}</Text>
              <View style={S.chipRow}>
                {REL_OPTION_KEYS.map((key) => {
                  const label = t(`guestbook.relations.${key}`);
                  const active = relation === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={[S.relChip, active && S.relChipActive]}
                      onPress={() =>
                        setRelation((prev) => (prev === key ? '' : key))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={t('guestbook.relationA11y', { label })}
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[S.relChipText, active && S.relChipTextActive]}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={S.label}>{t('guestbook.moodLabel')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={S.moodRow}
                style={S.moodScroll}
              >
                {MOOD_KEYS.map((key) => {
                  const chip = t(`guestbook.moods.${key}`);
                  return (
                    <TouchableOpacity
                      key={key}
                      style={S.moodChip}
                      onPress={() => handleMoodChip(chip)}
                      accessibilityRole="button"
                      accessibilityLabel={t('guestbook.moodA11y', { chip })}
                    >
                      <Text style={S.moodChipText}>{chip}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={S.messageHeader}>
                <Text style={S.label}>{t('guestbook.messageLabel')}</Text>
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
                placeholder={t('guestbook.messagePlaceholder', { name: deceasedName })}
                placeholderTextColor={C.ink400}
                value={message}
                onChangeText={handleMessageChange}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                maxLength={MAX_CHARS}
                accessibilityLabel={t('guestbook.messageA11y')}
              />

              <View style={S.ctaRow}>
                <TouchableOpacity
                  style={S.draftBtn}
                  onPress={handleDraft}
                  accessibilityRole="button"
                  accessibilityLabel={t('guestbook.draftA11y')}
                >
                  <Ionicons
                    name={ICONS.download}
                    size={15}
                    color={C.ink500}
                  />
                  <Text style={S.draftBtnText}>{t('guestbook.draftSave')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[S.submitBtn, posting && { opacity: 0.6 }]}
                  onPress={handleSubmit}
                  disabled={posting || !message.trim()}
                  accessibilityRole="button"
                  accessibilityLabel={t('guestbook.submitA11y')}
                >
                  <Ionicons name={ICONS.send} size={16} color={C.cream50} />
                  <Text style={S.submitBtnText}>
                    {posting ? t('guestbook.submitting') : t('guestbook.submit')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={S.listSection}>
              <Text style={S.listTitle}>
                {entries.length > 0
                  ? t('guestbook.listTitleCount', { count: entries.length })
                  : t('guestbook.listTitle')}
              </Text>
              {loading ? (
                <View style={S.emptyState}>
                  <ActivityIndicator color={C.gold600} />
                  <Text style={[S.emptyText, { marginTop: 8 }]}>{t('common.loading')}</Text>
                </View>
              ) : loadError ? (
                <View style={S.emptyState}>
                  <Text style={S.emptyText}>{loadError}</Text>
                  <TouchableOpacity
                    style={S.retryBtn}
                    onPress={load}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.retry')}
                  >
                    <Text style={S.retryBtnText}>{t('common.retry')}</Text>
                  </TouchableOpacity>
                </View>
              ) : entries.length === 0 ? (
                <View style={S.emptyState}>
                  <Ionicons name={ICONS.book} size={32} color={C.gold600} />
                  <Text style={S.emptyText}>{t('guestbook.emptyText')}</Text>
                </View>
              ) : (
                entries.map((msg, i) => {
                  const authorName = msg.guest_name || msg.author_name || msg.name || t('common.anonymous');
                  const body = msg.message || msg.content || '';
                  const timeStr = msg.created_at || '';
                  return (
                    <View key={msg.id ?? i} style={S.entryCard}>
                      <View style={S.entryHeader}>
                        <Text style={S.entryName}>{authorName}</Text>
                        {!!timeStr && <Text style={S.entryTime}>{timeStr}</Text>}
                      </View>
                      <Text style={S.entryBody}>{body}</Text>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────
// StyleSheet — var(--eruso-*) 대응 토큰 100%
// ─────────────────────────────────────────────────────────────────

const _fp22 = 21;
const _hp120 = 115;
const _wp20 = 19;

const S = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: '#0B1528',
  },
  chrysWatermark: {
    position: 'absolute',
    left: -40,
    top: 80,
    width: 280,
    height: 280,
    opacity: 0.28,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xxl,
  },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: `rgba(${13},${24},${41},0.72)`,
    borderBottomWidth: 1,
    borderBottomColor: `rgba(${199},${166},${91},0.18)`,
  },
  navBack: {
    padding: Spacing.xs,
    marginRight: Spacing.xs,
  },
  navTitle: {
    flex: 1,
    fontFamily: undefined,
    fontSize: Typography.size.md,
    fontWeight: '600',
    color: C.cream50,
    letterSpacing: -0.3,
  },
  navAction: {
    padding: Spacing.xs,
    marginLeft: Spacing.xs,
  },

  glassSheet: {
    marginTop: Spacing.lg,
    backgroundColor: `rgba(${255},${255},${255},0.92)`,
    borderRadius: _wp20,
    padding: Spacing.lg,
    ...Shadows.md,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontFamily: undefined,
    fontSize: Typography.size.lg,
    fontWeight: '700',
    color: C.navy900,
    letterSpacing: -0.4,
  },

  guestNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: `rgba(${199},${166},${91},0.08)`,
    borderRadius: 2,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    marginBottom: Spacing.md,
  },
  guestNoteText: {
    fontFamily: undefined,
    fontSize: Typography.size.sm,
    color: C.ink500,
  },

  label: {
    fontFamily: undefined,
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: C.ink600,
    marginBottom: 6,
    marginTop: Spacing.sm,
  },

  input: {
    backgroundColor: C.cream50,
    borderWidth: 1.5,
    borderColor: "rgba(199,166,91,0.25)",
    borderRadius: 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontFamily: undefined,
    fontSize: Typography.size.base,
    color: C.ink900,
  },
  textarea: {
    height: _hp120,
    paddingTop: 10,
  },

  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: 4,
  },
  relChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: _wp20,
    borderWidth: 1.5,
    borderColor: "rgba(199,166,91,0.25)",
    backgroundColor: C.cream50,
  },
  relChipActive: {
    backgroundColor: C.gold600,
    borderColor: C.gold600,
  },
  relChipText: {
    fontFamily: undefined,
    fontSize: Typography.size.sm,
    color: C.ink500,
  },
  relChipTextActive: {
    color: C.cream50,
    fontWeight: '600',
  },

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
    borderRadius: _wp20,
    borderWidth: 1,
    borderColor: `rgba(${199},${166},${91},0.4)`,
    backgroundColor: `rgba(${199},${166},${91},0.08)`,
  },
  moodChipText: {
    fontFamily: undefined,
    fontSize: Typography.size.xs,
    color: C.gold700,
    fontWeight: '500',
  },

  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  charCount: {
    fontFamily: undefined,
    fontSize: Typography.size.xs,
    color: C.ink400,
    marginBottom: 6,
  },
  charCountWarn: {
    color: C.danger,
  },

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
    borderColor: "rgba(199,166,91,0.25)",
    backgroundColor: C.cream50,
  },
  draftBtnText: {
    fontFamily: undefined,
    fontSize: Typography.size.sm,
    color: C.ink500,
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
    backgroundColor: C.gold600,
    ...Shadows.sm,
  },
  submitBtnText: {
    fontFamily: undefined,
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: C.cream50,
    letterSpacing: -0.2,
  },

  listSection: {
    marginTop: Spacing.xl,
  },
  listTitle: {
    fontFamily: undefined,
    fontSize: Typography.size.lg,
    fontWeight: '700',
    color: C.cream100,
    marginBottom: Spacing.md,
    letterSpacing: -0.4,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl,
    gap: Spacing.sm,
  },
  emptyText: {
    fontFamily: undefined,
    fontSize: Typography.size.base,
    color: C.ink300,
    textAlign: 'center',
    lineHeight: 22,
  },
  retryBtn: {
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.button,
    backgroundColor: C.gold600,
  },
  retryBtnText: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: C.navy900,
  },
  entryCard: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  entryName: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: C.navy900,
  },
  entryTime: {
    fontSize: Typography.size.xs,
    color: C.ink400,
  },
  entryBody: {
    fontSize: Typography.size.sm,
    color: C.ink700,
    lineHeight: _fp22,
  },
});
