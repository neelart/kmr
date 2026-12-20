import React from "react";
import { View, TouchableOpacity } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth";
import { Body } from "../ui";
import { TRACK, HOME_COL, SAFE, coordFor } from "./ludo-path";

// Base token slots (row, col) per player when the token is still at home base.
const BASE_SLOTS = [[[2.5, 1.8], [2.5, 3.2]], [[11.5, 10.8], [11.5, 12.2]]];

export const LudoBoard: React.FC<{
  size: number; tokens: number[][]; colors: string[]; names: string[]; turn: number; movable: number[]; onTokenPress: (k: number) => void;
}> = ({ size, tokens, colors, names, turn, movable, onTokenPress }) => {
  const { theme } = useAuth();
  const cell = size / 15;
  const tok = cell * 0.82;
  const sq = (r: number, c: number, bg: string, key: string, child?: React.ReactNode) => (
    <View key={key} style={{ position: "absolute", top: r * cell, left: c * cell, width: cell, height: cell, backgroundColor: bg, borderWidth: 0.5, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>{child}</View>
  );
  const base = (r: number, c: number, color: string, key: string, active: boolean) => (
    <View key={key} style={{ position: "absolute", top: r * cell, left: c * cell, width: cell * 6, height: cell * 6, backgroundColor: color, opacity: active ? 1 : 0.35, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: cell * 4, height: cell * 4, borderRadius: cell, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center" }}>
        {!active ? <Ionicons name="heart" size={cell * 1.6} color={color} /> : null}
      </View>
    </View>
  );

  return (
    <View testID="ludo-board" style={{ width: size, height: size, borderRadius: 18, overflow: "hidden", backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
      {base(0, 0, colors[0], "b0", true)}
      {base(9, 9, colors[1], "b1", true)}
      {base(0, 9, theme.colors.lavender, "b2", false)}
      {base(9, 0, theme.colors.peach, "b3", false)}
      {/* unused home columns of the decorative corners */}
      {[1, 2, 3, 4, 5].map((r) => sq(r, 7, theme.colors.bgAlt, `u${r}`))}
      {[9, 10, 11, 12, 13].map((r) => sq(r, 7, theme.colors.bgAlt, `v${r}`))}
      {TRACK.map(([r, c], i) => {
        const bg = i === 0 ? colors[0] : i === 26 ? colors[1] : theme.colors.surface;
        const icon = SAFE.has(i) ? <Ionicons name={i === 0 || i === 26 ? "heart" : "star"} size={cell * 0.55} color={i === 0 || i === 26 ? "#FFFFFF" : theme.colors.gold} /> : null;
        return sq(r, c, bg, `t${i}`, icon);
      })}
      {HOME_COL.map((col, p) => col.map(([r, c], i) => sq(r, c, colors[p], `h${p}${i}`)))}
      <LinearGradient colors={theme.gradients.primary as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ position: "absolute", top: 6 * cell, left: 6 * cell, width: cell * 3, height: cell * 3, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="heart" size={cell * 1.4} color="#FFFFFF" />
      </LinearGradient>

      {tokens.map((pl, p) => pl.map((prog, k) => {
        const rc = coordFor(p, prog) || BASE_SLOTS[p][k];
        const same = pl[1 - k] === prog && prog >= 0 && prog < 56;
        const off = same ? (k === 0 ? -cell * 0.18 : cell * 0.18) : 0;
        const canTap = p === turn && movable.includes(k);
        return (
          <TouchableOpacity key={`${p}-${k}`} testID={`ludo-token-${p}-${k}`} disabled={!canTap} onPress={() => onTokenPress(k)} hitSlop={10}
            style={{ position: "absolute", top: rc[0] * cell + (cell - tok) / 2 + off, left: rc[1] * cell + (cell - tok) / 2 + off, width: tok, height: tok, borderRadius: tok / 2, backgroundColor: colors[p], borderWidth: canTap ? 3 : 2, borderColor: canTap ? theme.colors.gold : "#FFFFFF", alignItems: "center", justifyContent: "center", zIndex: canTap ? 3 : 2 }}>
            <Body style={{ color: "#FFF", fontSize: tok * 0.42, lineHeight: tok * 0.55, fontWeight: "700" }}>{names[p]?.[0]?.toUpperCase()}</Body>
          </TouchableOpacity>
        );
      }))}
    </View>
  );
};
