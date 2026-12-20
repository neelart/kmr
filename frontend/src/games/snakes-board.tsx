import React from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth";
import { Body } from "../ui";

export const LADDERS: Record<number, number> = { 4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91 };
export const SNAKES: Record<number, number> = { 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78 };

const cellXY = (n: number, cell: number) => {
  const r = Math.floor((n - 1) / 10);
  let c = (n - 1) % 10;
  if (r % 2 === 1) c = 9 - c;
  return { x: c * cell, y: (9 - r) * cell };
};
const center = (n: number, cell: number) => {
  const { x, y } = cellXY(n, cell);
  return { x: x + cell / 2, y: y + cell / 2 };
};

// A straight bar between two points (rotated View) — used for ladders and snakes.
const Segment: React.FC<{ a: { x: number; y: number }; b: { x: number; y: number }; thick: number; style?: any; children?: React.ReactNode }> = ({ a, b, thick, style, children }) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  return (
    <View pointerEvents="none" style={[{ position: "absolute", left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - thick / 2, width: len, height: thick, transform: [{ rotate: `${angle}rad` }] }, style]}>
      {children}
    </View>
  );
};

export const SnakesBoard: React.FC<{ size: number; positions: number[]; colors: string[]; names: string[] }> = ({ size, positions, colors, names }) => {
  const { theme } = useAuth();
  const cell = size / 10;
  const tok = cell * 0.62;
  return (
    <View testID="snakes-board" style={{ width: size, height: size, borderRadius: 18, overflow: "hidden", backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
      {Array.from({ length: 100 }, (_, i) => i + 1).map((n) => {
        const { x, y } = cellXY(n, cell);
        const tint = LADDERS[n] ? theme.colors.goldSubtle : SNAKES[n] ? theme.colors.bgAlt : (Math.floor((n - 1) / 10) + n) % 2 ? theme.colors.surface : theme.colors.surfaceElevated;
        return (
          <View key={n} style={{ position: "absolute", left: x, top: y, width: cell, height: cell, backgroundColor: n === 100 ? theme.colors.goldSubtle : tint, borderWidth: 0.5, borderColor: theme.colors.border, padding: 2 }}>
            <Body style={{ fontSize: Math.max(8, cell * 0.22), lineHeight: Math.max(10, cell * 0.28), color: theme.colors.textMuted, fontWeight: "600" }}>{n}</Body>
            {n === 100 ? <Ionicons name="heart" size={cell * 0.45} color={theme.colors.primary} style={{ alignSelf: "center" }} /> : null}
          </View>
        );
      })}
      {Object.entries(LADDERS).map(([from, to]) => {
        const len = Math.hypot(center(+to, cell).x - center(+from, cell).x, center(+to, cell).y - center(+from, cell).y);
        const rungs = Math.max(2, Math.floor(len / (cell * 0.45)));
        return (
          <Segment key={`l${from}`} a={center(+from, cell)} b={center(+to, cell)} thick={cell * 0.36}
            style={{ borderTopWidth: 3, borderBottomWidth: 3, borderColor: theme.colors.gold, flexDirection: "row", justifyContent: "space-evenly" }}>
            {Array.from({ length: rungs }).map((_, i) => <View key={i} style={{ width: 2.5, backgroundColor: theme.colors.gold }} />)}
          </Segment>
        );
      })}
      {Object.entries(SNAKES).map(([head, tail]) => {
        const h = center(+head, cell);
        const thick = cell * 0.2;
        return (
          <React.Fragment key={`s${head}`}>
            <Segment a={h} b={center(+tail, cell)} thick={thick} style={{ backgroundColor: theme.colors.coral, borderRadius: thick / 2, opacity: 0.85 }} />
            <View pointerEvents="none" style={{ position: "absolute", left: h.x - cell * 0.22, top: h.y - cell * 0.22, width: cell * 0.44, height: cell * 0.44, borderRadius: cell * 0.22, backgroundColor: theme.colors.coral, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: cell * 0.06 }}>
              <View style={{ width: cell * 0.08, height: cell * 0.08, borderRadius: cell * 0.04, backgroundColor: "#FFFFFF" }} />
              <View style={{ width: cell * 0.08, height: cell * 0.08, borderRadius: cell * 0.04, backgroundColor: "#FFFFFF" }} />
            </View>
          </React.Fragment>
        );
      })}
      {positions.map((p, i) => {
        const c = center(Math.max(1, p), cell);
        const off = (i === 0 ? -1 : 1) * cell * 0.16;
        return (
          <View key={i} testID={`snake-token-${i}`} pointerEvents="none" style={{ position: "absolute", left: c.x - tok / 2 + off, top: c.y - tok / 2 + off, width: tok, height: tok, borderRadius: tok / 2, backgroundColor: colors[i], borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", opacity: p === 0 ? 0.7 : 1 }}>
            <Body style={{ color: "#FFF", fontSize: tok * 0.42, lineHeight: tok * 0.55, fontWeight: "700" }}>{names[i]?.[0]?.toUpperCase()}</Body>
          </View>
        );
      })}
    </View>
  );
};
