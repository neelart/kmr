import React from "react";
import { Text, View, TouchableOpacity, ActivityIndicator, TextStyle, ViewStyle, Platform, TextInput as TextInputRN } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "./auth";

export const Screen: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({ children, style }) => {
  const { theme } = useAuth();
  return <View style={[{ flex: 1, backgroundColor: theme.colors.bg, padding: 24 }, style]}>{children}</View>;
};

export const Heading: React.FC<{ children: React.ReactNode; size?: "xl" | "lg" | "md"; style?: TextStyle; testID?: string }> = ({ children, size = "lg", style, testID }) => {
  const { theme } = useAuth();
  const sz = size === "xl" ? 36 : size === "lg" ? 28 : 22;
  return (
    <Text testID={testID} style={[{ fontFamily: theme.fontDisplay, color: theme.colors.text, fontSize: sz, fontWeight: "700", letterSpacing: -0.5 }, style]}>
      {children}
    </Text>
  );
};

export const Body: React.FC<{ children: React.ReactNode; muted?: boolean; style?: TextStyle; testID?: string; numberOfLines?: number }> = ({ children, muted, style, testID, numberOfLines }) => {
  const { theme } = useAuth();
  return (
    <Text testID={testID} numberOfLines={numberOfLines} style={[{ color: muted ? theme.colors.textMuted : theme.colors.text, fontSize: 15, lineHeight: 22 }, style]}>
      {children}
    </Text>
  );
};

export const Label: React.FC<{ children: React.ReactNode; style?: TextStyle }> = ({ children, style }) => {
  const { theme } = useAuth();
  return (
    <Text style={[{ color: theme.colors.primary, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: "700" }, style]}>
      {children}
    </Text>
  );
};

// Cross-platform premium shadow helper
const premiumShadow = (t: any, level: "soft" | "lifted" = "soft"): ViewStyle => {
  if (Platform.OS === "web") {
    const color = level === "soft" ? "rgba(226,75,143,0.10)" : "rgba(139,92,246,0.18)";
    const y = level === "soft" ? 6 : 14;
    const blur = level === "soft" ? 20 : 32;
    // @ts-ignore - boxShadow is supported on web
    return { boxShadow: `0 ${y}px ${blur}px ${color}` };
  }
  return t.shadow[level];
};

export const Button: React.FC<{
  title: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "ghost" | "gold";
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: ViewStyle;
  icon?: React.ReactNode;
}> = ({ title, onPress, variant = "primary", loading, disabled, testID, style, icon }) => {
  const { theme } = useAuth();
  const isPrimary = variant === "primary";
  const isOutline = variant === "outline";
  const isGhost = variant === "ghost";
  const isGold = variant === "gold";
  const fg = isOutline ? theme.colors.primary : isGhost ? theme.colors.text : "#FFFFFF";

  const inner = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon}
          <Text style={{ color: fg, fontWeight: "700", fontSize: 15, letterSpacing: 0.3 }}>{title}</Text>
        </>
      )}
    </View>
  );

  if (isPrimary) {
    return (
      <TouchableOpacity testID={testID} onPress={onPress} disabled={disabled || loading} activeOpacity={0.9} style={[{ borderRadius: theme.radius.pill, opacity: disabled ? 0.5 : 1 }, premiumShadow(theme, "soft"), style]}>
        <LinearGradient
          colors={theme.gradients.primary as any}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingVertical: 14, paddingHorizontal: 22, borderRadius: theme.radius.pill, alignItems: "center", justifyContent: "center" }}
        >
          {inner}
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  const bg = isGhost ? "transparent" : isOutline ? "transparent" : isGold ? theme.colors.gold : theme.colors.primary;
  const border = isOutline ? theme.colors.primary : "transparent";
  return (
    <TouchableOpacity testID={testID} onPress={onPress} disabled={disabled || loading} activeOpacity={0.85} style={[{
      backgroundColor: bg, borderColor: border, borderWidth: isOutline ? 1.5 : 0, paddingVertical: 14, paddingHorizontal: 22,
      borderRadius: theme.radius.pill, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1,
    }, style]}>
      {inner}
    </TouchableOpacity>
  );
};

export const Card: React.FC<{ children: React.ReactNode; style?: ViewStyle; onPress?: () => void; testID?: string; elevated?: boolean; glass?: boolean }> = ({ children, style, onPress, testID, elevated, glass }) => {
  const { theme } = useAuth();
  const bg = glass ? theme.colors.glass : theme.colors.surface;
  const node = (
    <View style={[{
      backgroundColor: bg,
      borderRadius: theme.radius.lg,
      padding: 20,
      borderWidth: 1,
      borderColor: theme.colors.border,
    }, premiumShadow(theme, elevated ? "lifted" : "soft"), style]}>
      {children}
    </View>
  );
  if (onPress) return <TouchableOpacity testID={testID} onPress={onPress} activeOpacity={0.9}>{node}</TouchableOpacity>;
  return <View testID={testID}>{node}</View>;
};

export const GradientCard: React.FC<{ children: React.ReactNode; style?: ViewStyle; colors?: string[]; onPress?: () => void; testID?: string }> = ({ children, style, colors, onPress, testID }) => {
  const { theme } = useAuth();
  const node = (
    <LinearGradient
      colors={(colors || theme.gradients.primary) as any}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ borderRadius: theme.radius.lg, padding: 20 }, premiumShadow(theme, "lifted"), style]}
    >
      {children}
    </LinearGradient>
  );
  if (onPress) return <TouchableOpacity testID={testID} onPress={onPress} activeOpacity={0.9}>{node}</TouchableOpacity>;
  return <View testID={testID}>{node}</View>;
};

// Decorative floating blob for background depth
export const Blob: React.FC<{ size?: number; color?: string; top?: number; left?: number; right?: number; bottom?: number; opacity?: number }> = ({ size = 220, color, top, left, right, bottom, opacity = 0.35 }) => {
  const { theme } = useAuth();
  return (
    <View pointerEvents="none" style={{
      position: "absolute", top, left, right, bottom, width: size, height: size,
      borderRadius: size / 2, backgroundColor: color || theme.colors.lavender, opacity,
      // @ts-ignore
      filter: Platform.OS === "web" ? "blur(60px)" : undefined,
    }} />
  );
};

export const Divider = () => {
  const { theme } = useAuth();
  return <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 16 }} />;
};

export const TextInput2 = React.forwardRef<any, any>((props, ref) => {
  const { theme } = useAuth();
  return (
    <View style={{ marginBottom: 12 }}>
      {props.label ? <Label style={{ marginBottom: 6 }}>{props.label}</Label> : null}
      <TextInputRN ref={ref} placeholderTextColor={theme.colors.textMuted} {...props} style={[{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
        color: theme.colors.text,
        fontSize: 15,
      }, props.style]} />
    </View>
  );
});
TextInput2.displayName = "TextInput2";
