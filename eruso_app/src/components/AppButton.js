/**
 * src/components/AppButton.js
 * 플랫폼 적응형 CTA — Pressable + spring scale + Android ripple
 *
 * variants: primary | secondary | navy | ghost | danger
 */
import React, { useRef, useCallback } from "react";
import {
  Text,
  Pressable,
  ActivityIndicator,
  Animated,
  StyleSheet,
  Platform,
  View,
} from "react-native";
import {
  PlatformRadius,
  PlatformTouch,
  PlatformPress,
  PlatformType,
} from "../theme/platform";

// Hermes 안전 — colors CommonJS
import _Colors from "../theme/colors";
const C = _Colors;

const VARIANTS = {
  primary: {
    bg: C.gold600,
    text: C.cream50,
    border: C.gold600,
    borderWidth: 0,
    spinner: C.cream50,
  },
  secondary: {
    bg: "transparent",
    text: C.gold600,
    border: C.gold600,
    borderWidth: 1.5,
    spinner: C.gold600,
  },
  navy: {
    bg: C.navy700,
    text: C.cream50,
    border: C.navy700,
    borderWidth: 0,
    spinner: C.cream50,
  },
  ghost: {
    bg: "transparent",
    text: C.ink700,
    border: C.ink200,
    borderWidth: 1,
    spinner: C.ink700,
  },
  danger: {
    bg: C.dangerBg,
    text: C.danger,
    border: C.dangerBorder,
    borderWidth: 1,
    spinner: C.danger,
  },
};

/**
 * @param {object} props
 * @param {string} props.title
 * @param {() => void} [props.onPress]
 * @param {'primary'|'secondary'|'navy'|'ghost'|'danger'} [props.variant]
 * @param {boolean} [props.loading]
 * @param {boolean} [props.disabled]
 * @param {'md'|'lg'|'sm'} [props.size]
 * @param {import('react-native').StyleProp<import('react-native').ViewStyle>} [props.style]
 * @param {import('react-native').StyleProp<import('react-native').TextStyle>} [props.textStyle]
 * @param {React.ReactNode} [props.leftIcon]
 * @param {React.ReactNode} [props.rightIcon]
 * @param {string} [props.accessibilityLabel]
 */
export default function AppButton({
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  size = "md",
  style,
  textStyle,
  leftIcon,
  rightIcon,
  accessibilityLabel,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;
  const palette = VARIANTS[variant] || VARIANTS.primary;

  const height =
    size === "lg"
      ? PlatformTouch.buttonHeightLg
      : size === "sm"
      ? PlatformTouch.minHeight
      : PlatformTouch.buttonHeight;

  const radius =
    size === "sm" ? PlatformRadius.buttonSm : PlatformRadius.button;

  const animateTo = useCallback(
    (to) => {
      Animated.spring(scale, {
        toValue: to,
        useNativeDriver: true,
        speed: Platform.OS === "ios" ? 42 : 50,
        bounciness: Platform.OS === "ios" ? 5 : 3,
      }).start();
    },
    [scale]
  );

  const onPressIn = () => {
    if (!isDisabled) animateTo(PlatformPress.scale);
  };
  const onPressOut = () => animateTo(1);

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        android_ripple={
          isDisabled || Platform.OS === "ios"
            ? undefined
            : {
                color:
                  variant === "primary"
                    ? "rgba(255,255,255,0.22)"
                    : "rgba(31,53,86,0.10)",
                borderless: false,
              }
        }
        style={({ pressed }) => [
          styles.base,
          {
            height,
            borderRadius: radius,
            backgroundColor: palette.bg,
            borderColor: palette.border,
            borderWidth: palette.borderWidth,
            opacity: isDisabled ? 0.55 : pressed && Platform.OS === "ios" ? 0.92 : 1,
            overflow: "hidden",
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
      >
        {loading ? (
          <ActivityIndicator color={palette.spinner} />
        ) : (
          <View style={styles.row}>
            {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
            <Text
              style={[
                styles.label,
                {
                  color: palette.text,
                  fontWeight: PlatformType.buttonWeight,
                  letterSpacing: PlatformType.letterSpacing,
                  fontSize: size === "sm" ? 14 : size === "lg" ? 16 : 15,
                },
                textStyle,
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
            {rightIcon ? <View style={styles.iconSlot}>{rightIcon}</View> : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * 카드/아이콘 등 임의 자식에 spring press 적용
 */
export function PressableScale({
  children,
  onPress,
  style,
  disabled,
  accessibilityLabel,
  accessibilityRole = "button",
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (to) => {
    Animated.spring(scale, {
      toValue: to,
      useNativeDriver: true,
      speed: 48,
      bounciness: 4,
    }).start();
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => !disabled && animateTo(PlatformPress.scale)}
      onPressOut={() => animateTo(1)}
      disabled={disabled}
      android_ripple={
        Platform.OS === "ios"
          ? undefined
          : { color: "rgba(31,53,86,0.08)", borderless: false }
      }
      style={[{ overflow: "hidden", transform: [{ scale }] }, style]}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    minHeight: PlatformTouch.minHeight,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  iconSlot: {
    justifyContent: "center",
    alignItems: "center",
  },
  label: {
    textAlign: "center",
    lineHeight: 20,
  },
});
