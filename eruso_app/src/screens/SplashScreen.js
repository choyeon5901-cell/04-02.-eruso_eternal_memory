/**
 * SplashScreen — 방향별 영상 맞춤
 *
 * - 세로: contain(축소 맞춤) — 확대 cover로 인한 화질 저하 방지
 * - 가로: cover 전체화면 (현재 OK)
 * - 원본 life-journey 전체(~20초), 터치 시 스킵
 */
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  useWindowDimensions,
  StatusBar,
  Platform,
  Image,
  Pressable,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView, useVideoPlayer } from "expo-video";
import * as ScreenOrientation from "expo-screen-orientation";
import * as NavigationBar from "expo-navigation-bar";

/** 원본 전체 길이(~20초). 터치 시 즉시 스킵 */
const SPLASH_TOTAL_MS = 20500;
const FADE_MS = 280;
/** splash-intro.mp4 실제 해상도 */
const VIDEO_ASPECT = 720 / 406;

const HERO_POSTER = require("../../assets/splash.png");
const HERO_VIDEO = require("../../assets/splash-intro.mp4");

/** 가로: 화면을 덮도록 확대 */
function coverBox(sw, sh, aspect) {
  const screenAspect = sw / Math.max(sh, 1);
  if (screenAspect > aspect) {
    const width = sw;
    const height = sw / aspect;
    return { width, height, left: 0, top: (sh - height) / 2 };
  }
  const height = sh;
  const width = sh * aspect;
  return { width, height, left: (sw - width) / 2, top: 0 };
}

/**
 * 세로: 화면 안에 비율 유지하며 축소 맞춤 (폭 기준 contain).
 * cover처럼 세로를 채우며 키우지 않아 화질 저하가 덜함.
 */
function containBox(sw, sh, aspect) {
  const screenAspect = sw / Math.max(sh, 1);
  if (screenAspect > aspect) {
    const height = sh;
    const width = sh * aspect;
    return { width, height, left: (sw - width) / 2, top: 0 };
  }
  const width = sw;
  const height = sw / aspect;
  return { width, height, left: 0, top: (sh - height) / 2 };
}

async function setImmersive(on) {
  try {
    StatusBar.setHidden(!!on, "fade");
  } catch {
    /* ignore */
  }
  if (Platform.OS !== "android") return;
  try {
    await NavigationBar.setVisibilityAsync(on ? "hidden" : "visible");
  } catch {
    /* ignore */
  }
  try {
    if (!on) {
      await NavigationBar.setBackgroundColorAsync("#070d18");
    }
  } catch {
    /* ignore */
  }
}

export default function SplashScreen({ onFinish }) {
  const { width: SW, height: SH } = useWindowDimensions();
  const isLandscape = SW > SH;
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const copyY = useRef(new Animated.Value(12)).current;

  const finishedRef = useRef(false);
  const exitStartedRef = useRef(false);

  const mediaBox = useMemo(
    () =>
      isLandscape
        ? coverBox(SW, SH, VIDEO_ASPECT)
        : containBox(SW, SH, VIDEO_ASPECT),
    [SW, SH, isLandscape]
  );

  const fit = isLandscape ? "cover" : "contain";

  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => {});
  }, []);

  useEffect(() => {
    setImmersive(isLandscape);
    return () => {
      setImmersive(false);
    };
  }, [isLandscape]);

  const finishOnce = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setImmersive(false).finally(() => {
      onFinish?.();
    });
  }, [onFinish]);

  const startExit = useCallback(() => {
    if (exitStartedRef.current || finishedRef.current) return;
    exitStartedRef.current = true;
    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: FADE_MS,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) finishOnce();
    });
  }, [overlayOpacity, finishOnce]);

  const onSkipPress = useCallback(() => {
    if (finishedRef.current) return;
    exitStartedRef.current = true;
    finishOnce();
  }, [finishOnce]);

  const player = useVideoPlayer(HERO_VIDEO, (p) => {
    p.loop = false;
    p.muted = true;
    try {
      p.play();
    } catch {
      /* wait */
    }
  });

  useEffect(() => {
    Animated.parallel([
      Animated.timing(copyOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.timing(copyY, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [copyOpacity, copyY]);

  useEffect(() => {
    if (!player) return undefined;
    const tryPlay = () => {
      try {
        player.muted = true;
        player.loop = false;
        player.play();
      } catch {
        /* ignore */
      }
    };
    tryPlay();
    let subStatus;
    let subEnd;
    try {
      subStatus = player.addListener?.("statusChange", (payload) => {
        const status = payload?.status || payload;
        if (status === "readyToPlay") tryPlay();
      });
    } catch {
      /* ignore */
    }
    try {
      subEnd = player.addListener?.("playToEnd", () => {
        startExit();
      });
    } catch {
      /* ignore */
    }
    const poll = setInterval(() => {
      try {
        if (!player.playing && Number(player.currentTime || 0) < 0.15) tryPlay();
      } catch {
        /* ignore */
      }
    }, 500);
    return () => {
      clearInterval(poll);
      try {
        subStatus?.remove?.();
      } catch {
        /* ignore */
      }
      try {
        subEnd?.remove?.();
      } catch {
        /* ignore */
      }
    };
  }, [player, startExit]);

  useEffect(() => {
    const exitAt = Math.max(0, SPLASH_TOTAL_MS - FADE_MS);
    const t = setTimeout(() => startExit(), exitAt);
    const failsafe = setTimeout(finishOnce, SPLASH_TOTAL_MS + FADE_MS + 800);
    return () => {
      clearTimeout(t);
      clearTimeout(failsafe);
    };
  }, [startExit, finishOnce]);

  return (
    <View style={S.root}>
      <StatusBar
        hidden={isLandscape}
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <View style={S.mediaClip} collapsable={false}>
        <View
          style={[
            S.mediaLayer,
            {
              width: mediaBox.width,
              height: mediaBox.height,
              left: mediaBox.left,
              top: mediaBox.top,
            },
          ]}
          pointerEvents="none"
        >
          <Image
            source={HERO_POSTER}
            style={StyleSheet.absoluteFill}
            resizeMode={fit}
            accessibilityIgnoresInvertColors
          />
          <VideoView
            key={`splash-video-${fit}-${Math.round(mediaBox.width)}x${Math.round(mediaBox.height)}`}
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit={fit}
            nativeControls={false}
            allowsFullscreen={false}
            allowsPictureInPicture={false}
          />
        </View>
      </View>

      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: overlayOpacity }]}
        pointerEvents="box-none"
      >
        <LinearGradient
          colors={
            isLandscape
              ? [
                  "rgba(7,13,24,0.05)",
                  "rgba(7,13,24,0.12)",
                  "rgba(7,13,24,0.5)",
                ]
              : [
                  "rgba(7,13,24,0.22)",
                  "rgba(7,13,24,0.38)",
                  "rgba(7,13,24,0.72)",
                ]
          }
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <Animated.View
          style={[
            S.copyWrap,
            isLandscape && S.copyWrapLandscape,
            {
              paddingBottom: isLandscape ? 16 : SH * 0.06,
              opacity: copyOpacity,
              transform: [{ translateY: copyY }],
            },
          ]}
          pointerEvents="none"
        >
          {!isLandscape ? (
            <>
              <Text style={S.eyebrow}>ERUSO</Text>
              <Text style={S.brand}>이루소</Text>
              <View style={S.rule} />
              <Text style={S.slogan}>
                {"조문이 끝난 뒤에도,\n기억은 이어집니다"}
              </Text>
            </>
          ) : null}
          <Text style={[S.sub, isLandscape && S.subLandscape]}>
            화면을 터치하면 이동합니다
          </Text>
        </Animated.View>
      </Animated.View>

      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onSkipPress}
        accessibilityRole="button"
        accessibilityLabel="인트로 건너뛰기"
      />
    </View>
  );
}

const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#070d18",
  },
  mediaClip: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  mediaLayer: {
    position: "absolute",
    overflow: "hidden",
  },
  copyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 36,
  },
  copyWrapLandscape: {
    justifyContent: "flex-end",
    paddingHorizontal: 24,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(200,169,110,0.9)",
    letterSpacing: 3.2,
    textAlign: "center",
    marginBottom: 14,
    lineHeight: 16,
  },
  brand: {
    fontSize: 44,
    fontWeight: "700",
    color: "#FAF8F5",
    letterSpacing: -0.8,
    textAlign: "center",
    lineHeight: 52,
    ...Platform.select({
      android: { includeFontPadding: false },
      default: {},
    }),
  },
  rule: {
    width: 40,
    height: 2,
    backgroundColor: "#C7A65B",
    marginTop: 16,
    marginBottom: 18,
    alignSelf: "center",
  },
  slogan: {
    fontSize: 18,
    fontWeight: "600",
    color: "#F5F1E8",
    letterSpacing: -0.2,
    textAlign: "center",
    lineHeight: 30,
    marginBottom: 12,
  },
  sub: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(245,241,232,0.68)",
    letterSpacing: 0.4,
    textAlign: "center",
    lineHeight: 20,
  },
  subLandscape: {
    color: "rgba(245,241,232,0.85)",
    marginBottom: 8,
  },
});
