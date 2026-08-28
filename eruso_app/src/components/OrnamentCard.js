/**
 * src/components/OrnamentCard.js
 * 4모서리 금색 꺾쇠 장식 카드 — 목업 디자인 핵심 컴포넌트
 */
import React from "react";
import { View, StyleSheet } from "react-native";
// Colors.goldDim, Colors.bgCard → 리터럴로 교체 (Hermes forward-reference 방지)
const CORNER = 14;   // 꺾쇠 크기
const THICK  = 2;    // 선 굵기
const C      = "rgba(199,166,91,0.55)";  // goldDim ≈ gold600 @ 55%

function Corner({ pos }) {
  const isTop    = pos.includes("top");
  const isLeft   = pos.includes("left");
  return (
    <View style={[CS.corner, {
      top:    isTop  ? 0 : undefined,
      bottom: !isTop ? 0 : undefined,
      left:   isLeft ? 0 : undefined,
      right:  !isLeft? 0 : undefined,
    }]}>
      {/* 가로선 */}
      <View style={[CS.hLine, {
        top:    isTop  ? 0 : undefined,
        bottom: !isTop ? 0 : undefined,
        left:   isLeft ? 0 : undefined,
        right:  !isLeft? 0 : undefined,
      }]}/>
      {/* 세로선 */}
      <View style={[CS.vLine, {
        top:    isTop  ? 0 : undefined,
        bottom: !isTop ? 0 : undefined,
        left:   isLeft ? 0 : undefined,
        right:  !isLeft? 0 : undefined,
      }]}/>
    </View>
  );
}

export default function OrnamentCard({ children, style, padding = 20 }) {
  return (
    <View style={[CS.card, style]}>
      <Corner pos="top-left"     />
      <Corner pos="top-right"    />
      <Corner pos="bottom-left"  />
      <Corner pos="bottom-right" />
      <View style={{ padding }}>
        {children}
      </View>
    </View>
  );
}

const CS = StyleSheet.create({
  card: {
    backgroundColor: "#1F3556",  // "#F7F5F2" ≈ navy900
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(200,160,96,0.2)",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  corner: {
    position: "absolute",
    width: CORNER + 4,
    height: CORNER + 4,
    zIndex: 2,
  },
  hLine: {
    position: "absolute",
    width: CORNER,
    height: THICK,
    backgroundColor: C,
  },
  vLine: {
    position: "absolute",
    width: THICK,
    height: CORNER,
    backgroundColor: C,
  },
});;
