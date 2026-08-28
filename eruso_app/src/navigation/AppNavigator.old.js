/**
 * src/navigation/AppNavigator.js
 * 루트 네비게이터 — 인증 상태에 따라 Auth/Main 분기
 */
import React, { useEffect, useState, useCallback } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text, ActivityIndicator, View } from "react-native";
import { Colors, Spacing, Typography, Radius } from "../theme/tokens";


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
import AlbumScreen           from "../screens/AlbumScreen";
import CreateMemorialScreen  from "../screens/CreateMemorialScreen";
import CommunityScreen       from "../screens/CommunityScreen";
import PlanScreen            from "../screens/PlanScreen";

export { onAuthChange, notifyAuthChange };

const Stack = createNativeStackNavigator();
const Tab   = createBottomTabNavigator();

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login"    component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor:   Colors.gold600,
        tabBarInactiveTintColor: Colors.ink400,
        tabBarStyle: {
          backgroundColor: Colors.navy900,
          borderTopColor: "rgba(199,166,91,0.25)",
          height: 62,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: "내 추모관",
          tabBarIcon: () => <Text style={{ fontSize: 20 }}>🕊️</Text>,
        }}
      />
      <Tab.Screen
        name="Album"
        component={AlbumScreen}
        options={{
          tabBarLabel: "앨범",
          tabBarIcon: () => <Text style={{ fontSize: 20 }}>📷</Text>,
        }}
      />
      <Tab.Screen
        name="Community"
        component={CommunityScreen}
        options={{
          tabBarLabel: "커뮤니티",
          tabBarIcon: () => <Text style={{ fontSize: 20 }}>💬</Text>,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: "내 정보",
          tabBarIcon: () => <Text style={{ fontSize: 20 }}>👤</Text>,
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: "설정",
          tabBarIcon: () => <Text style={{ fontSize: 20 }}>⚙️</Text>,
        }}
      />
    </Tab.Navigator>
  );
}

function MainStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="MainTabs"      component={MainTabs}            options={{ headerShown: false }} />
      <Stack.Screen name="MemorialDetail" component={MemorialDetailScreen} options={{ headerShown: false }} />
      <Stack.Screen name="PhotoUpload"   component={PhotoUploadScreen}
        options={{ title: "사진 업로드", headerStyle: { backgroundColor: Colors.navy900 }, headerTintColor: Colors.gold600, headerTitleStyle: { color: "#fff" } }}
      />
      <Stack.Screen name="Guestbook"     component={GuestbookScreen}
        options={{ title: "방명록", headerStyle: { backgroundColor: Colors.navy900 }, headerTintColor: Colors.gold600, headerTitleStyle: { color: "#fff" } }}
      />
      <Stack.Screen name="CreateMemorial" component={CreateMemorialScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Plan"           component={PlanScreen}           options={{ headerShown: false }} />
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
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.cream50 }}>
        <ActivityIndicator size="large" color=Colors.gold600 />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {isLoggedIn ? <MainStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
