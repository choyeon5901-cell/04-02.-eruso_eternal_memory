/**
 * src/navigation/AppNavigator.js
 * 루트 네비게이터 — 인증 상태에 따라 Auth/Main 분기
 * v0.3 — One UI / iOS 탭바 세이프에리어·터치 타겟 개선
 */
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { NavigationContainer, getStateFromPath } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { ActivityIndicator, View, Platform, Dimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
// Colors 직접 정의 — Metro inlineRequires로 인한 Hermes ReferenceError 방지
const _C = {
  gold600: "#C7A65B",
  ink400:  "#9CA3AF",
  navy900: "#1F3556",
  cream50: "#FAF8F5",
};
import { ICONS } from "../constants/iconMap";
import { PlatformTabBar } from "../theme/platform";

import { getUser }                        from "../api/auth";
import { onAuthChange, notifyAuthChange } from "../store/authStore";

import LoginScreen           from "../screens/LoginScreen";
import RegisterScreen        from "../screens/RegisterScreen";
import HomeScreen            from "../screens/HomeScreen";
import MemorialDetailScreen  from "../screens/MemorialDetailScreen";
import PhotoUploadScreen     from "../screens/PhotoUploadScreen";
import GuestbookScreen       from "../screens/GuestbookScreen";
import ProfileScreen         from "../screens/ProfileScreen";
import SettingsScreen        from "../screens/SettingsScreen";
import CreateMemorialScreen  from "../screens/CreateMemorialScreen";
import PublicMemorialWallScreen from "../screens/PublicMemorialWallScreen";
import GuestbookComposeScreen   from "../screens/GuestbookComposeScreen";
import MemorialGuideScreen      from "../screens/MemorialGuideScreen";
import PricingScreen            from "../screens/PricingScreen";
import PointsScreen             from "../screens/PointsScreen";
import NoticesScreen            from "../screens/NoticesScreen";
import IlchonScreen             from "../screens/IlchonScreen";

export { onAuthChange, notifyAuthChange };

const Stack = createNativeStackNavigator();
const Tab   = createBottomTabNavigator();

/** 제스처바/홈 인디케이터 추정 — SafeAreaProvider 없이 안정적으로 */
function estimateBottomInset() {
  const { height, width } = Dimensions.get("window");
  if (Platform.OS === "ios") {
    const short = Math.min(width, height);
    const long  = Math.max(width, height);
    return long / short > 1.8 ? 34 : 0;
  }
  // Android One UI 제스처 네비
  return PlatformTabBar.safeBottomFallback;
}

// StyleSheet import 없이 hairline
const StyleSheetHairline = Platform.OS === "ios" ? 0.5 : 1;

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login"    component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  const { t } = useTranslation();
  const bottomInset = useMemo(() => estimateBottomInset(), []);
  const tabHeight = PlatformTabBar.baseHeight + bottomInset;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor:   _C.gold600,
        tabBarInactiveTintColor: "rgba(245,241,232,0.45)",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: "#05080f",
          borderTopColor: "rgba(199,166,91,0.22)",
          borderTopWidth: StyleSheetHairline,
          height: tabHeight,
          paddingTop: PlatformTabBar.paddingTop,
          paddingBottom: Math.max(bottomInset, 8),
          elevation: Platform.OS === "android" ? 12 : 0,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: Platform.OS === "ios" ? 0.2 : 0,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: PlatformTabBar.labelSize,
          fontWeight: Platform.OS === "ios" ? "500" : "600",
          marginBottom: Platform.OS === "ios" ? 0 : 2,
        },
        tabBarIconStyle: {
          marginTop: Platform.OS === "ios" ? 2 : 0,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: t("nav.home"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={ICONS.home} size={size ?? PlatformTabBar.iconSize} color={color} />
          ),
          tabBarAccessibilityLabel: t("nav.homeTabA11y"),
        }}
      />
      <Tab.Screen
        name="PublicWall"
        component={PublicMemorialWallScreen}
        options={{
          tabBarLabel: t("nav.publicWall"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" size={size ?? PlatformTabBar.iconSize} color={color} />
          ),
          tabBarAccessibilityLabel: t("nav.publicWallTabA11y"),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: t("nav.profile"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={ICONS.user} size={size ?? PlatformTabBar.iconSize} color={color} />
          ),
          tabBarAccessibilityLabel: t("nav.profileTabA11y"),
        }}
      />
    </Tab.Navigator>
  );
}

function MainStack() {
  const { t } = useTranslation();
  return (
    <Stack.Navigator>
      <Stack.Screen name="MainTabs"      component={MainTabs}            options={{ headerShown: false }} />
      <Stack.Screen name="MemorialDetail" component={MemorialDetailScreen} options={{ headerShown: false }} />
      <Stack.Screen name="PhotoUpload"   component={PhotoUploadScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Guestbook"     component={GuestbookScreen}
        options={{ title: t("nav.guestbook"), headerStyle: { backgroundColor: _C.navy900 }, headerTintColor: _C.gold600, headerTitleStyle: { color: "#F5F1E8" } }}
      />
      <Stack.Screen name="CreateMemorial"  component={CreateMemorialScreen}  options={{ headerShown: false }} />
      {/* Plan = Pricing 별칭 (구 딥링크/호출 호환). UI는 PricingScreen 단일 */}
      <Stack.Screen name="Plan"            component={PricingScreen}         options={{ headerShown: false }} />
      <Stack.Screen name="GuestbookCompose"   component={GuestbookComposeScreen}  options={{ headerShown: false }} />
      <Stack.Screen name="MemorialGuide"      component={MemorialGuideScreen}     options={{ headerShown: false }} />
      <Stack.Screen name="Pricing"            component={PricingScreen}           options={{ headerShown: false }} />
      <Stack.Screen name="Points"             component={PointsScreen}            options={{ headerShown: false }} />
      <Stack.Screen name="Settings"           component={SettingsScreen}          options={{ headerShown: false }} />
      <Stack.Screen name="Notices"            component={NoticesScreen}           options={{ headerShown: false }} />
      <Stack.Screen name="Ilchon"             component={IlchonScreen}            options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const [isLoggedIn, setIsLoggedIn] = useState(null);

  const refresh = useCallback(async () => {
    const u = await getUser();
    setIsLoggedIn(!!u);
  }, []);

  useEffect(() => {
    refresh();
    const unsub = onAuthChange((v) => setIsLoggedIn(v));
    return unsub;
  }, [refresh]);

  if (isLoggedIn === null) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#05080f" }}>
        <ActivityIndicator size="large" color={_C.gold600} />
      </View>
    );
  }

  const linking = {
    prefixes: ["eruso://", "https://erum2026.co.kr"],
    config: {
      screens: {
        Pricing:          "pricing",
        Points:           "points",
        Settings:         "settings",
        Notices:          "notices",
        Ilchon:           "ilchon",
        MemorialDetail:   "memorial/:id",
        MainTabs: {
          screens: {
            Home:        "home",
            PublicWall:  "memorials/wall",
            Profile:     "profile",
          },
        },
      },
    },
    // 결제 콜백: eruso://payment, eruso://payment/points
    getStateFromPath: (path, options) => {
      const clean = (path || "").split("?")[0].replace(/^\//, "");
      if (clean === "payment") {
        return { routes: [{ name: "Pricing" }] };
      }
      if (clean === "payment/points") {
        return { routes: [{ name: "Points" }] };
      }
      return getStateFromPath(path, options);
    },
  };

  return (
    <NavigationContainer linking={linking}>
      {isLoggedIn ? <MainStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
