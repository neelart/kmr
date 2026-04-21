import React from "react";
import { Text, View, TouchableOpacity, StyleSheet, ActivityIndicator, TextStyle, ViewStyle } from "react-native";
import { useAuth } from "./auth";

export const Screen: React.FC<{ children: React.ReactNode; style?: ViewStyle }> = ({ children, style }) => {
  const { theme } = useAuth();
  return <View style={[{ flex: 1, backgroundColor: theme.colors.bg, padding: 24 }, style]}>{children}</View>;
};

export const Heading: React.FC<{ children: React.ReactNode; size?: "xl" | "lg" | "md"; style?: TextStyle; testID?: string }> = ({ children, size = "lg", style, testID }) => {
  const { theme } = useAuth();
  const sz = size === "xl" ? 36 : size === "lg" ? 28 : 22;
  return (
    <Text testID={testID} style={[{ fontFamily: theme.fontDisplay, color: theme.colors.text, fontSize: sz, fontWeight: "600", letterSpacing: -0.5 }, style]}>
      {children}
    </Text>
  );
};

export const Body: React.FC<{ children: React.ReactNode; muted?: boolean; style?: TextStyle; testID?: string }> = ({ children, muted, style, testID }) => {
  const { theme } = useAuth();
  return (
    <Text testID={testID} style={[{ color: muted ? theme.colors.textMuted : theme.colors.text, fontSize: 15, lineHeight: 22 }, style]}>
      {children}
    </Text>
  );
};

export const Label: React.FC<{ children: React.ReactNode; style?: TextStyle }> = ({ children, style }) => {
  const { theme } = useAuth();
  return (
    <Text style={[{ color: theme.colors.gold, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: "700" }, style]}>
      {children}
    </Text>
  );
};

export const Button: React.FC<{ title: string; onPress: () => void; variant?: "primary" | "outline" | "ghost" | "gold"; loading?: boolean; disabled?: boolean; testID?: string; style?: ViewStyle }> = ({ title, onPress, variant = "primary", loading, disabled, testID, style }) => {
  const { theme } = useAuth();
  const isOutline = variant === "outline";
  const isGhost = variant === "ghost";
  const isGold = variant === "gold";
  const bg = isGhost ? "transparent" : isOutline ? "transparent" : isGold ? theme.colors.gold : theme.colors.primary;
  const border = isOutline ? theme.colors.primary : isGhost ? "transparent" : "transparent";
  const fg = isOutline ? theme.colors.primary : isGhost ? theme.colors.text : isGold ? "#1C1618" : "#FFFFFF";
  return (
    <TouchableOpacity testID={testID} onPress={onPress} disabled={disabled || loading} style={[{
      backgroundColor: bg, borderColor: border, borderWidth: isOutline ? 1.5 : 0, paddingVertical: 14, paddingHorizontal: 20,
      borderRadius: 9999, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1,
    }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: "600", fontSize: 15, letterSpacing: 0.3 }}>{title}</Text>}
    </TouchableOpacity>
  );
};

export const Card: React.FC<{ children: React.ReactNode; style?: ViewStyle; onPress?: () => void; testID?: string }> = ({ children, style, onPress, testID }) => {
  const { theme } = useAuth();
  const node = (
    <View style={[{
      backgroundColor: theme.colors.surface, borderRadius: 16, padding: 20,
      borderWidth: 1, borderColor: theme.colors.border,
    }, style]}>
      {children}
    </View>
  );
  if (onPress) return <TouchableOpacity testID={testID} onPress={onPress} activeOpacity={0.85}>{node}</TouchableOpacity>;
  return <View testID={testID}>{node}</View>;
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
        borderRadius: 12,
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

import { TextInput as TextInputRN } from "react-native";
