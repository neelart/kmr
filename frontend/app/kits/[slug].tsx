import React, { useCallback, useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Localization from "expo-localization";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api, { formatApiError } from "../../src/api";
import { openRazorpay } from "../../src/razorpay";
import { useRealtime } from "../../src/realtime";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL || "";
type Method = "razorpay" | "stripe";

export default function KitDetail() {
  const { slug, session_id } = useLocalSearchParams<{ slug: string; session_id?: string }>();
  const { theme, user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [kit, setKit] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const isIndia = (Localization.getLocales?.()[0]?.regionCode || "").toUpperCase() === "IN";
  const [method, setMethod] = useState<Method>(isIndia ? "razorpay" : "stripe");

  const load = useCallback(async () => {
    try { const { data } = await api.get(`/task-kits/${slug}`); setKit(data.kit); }
    catch (e) { setErr(formatApiError(e)); }
  }, [slug]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useRealtime((ev) => { if (ev.type === "kit_unlocked" && ev.slug === slug) load(); });

  const pollStripe = useCallback(async (sid: string) => {
    for (let i = 0; i < 10; i++) {
      try {
        const { data } = await api.get(`/task-kits/stripe-status/${sid}`);
        if (data.payment_status === "paid") { await load(); setJustUnlocked(true); return true; }
      } catch {}
      await new Promise((r) => setTimeout(r, 1800));
    }
    setErr("Payment is still processing. Pull to refresh in a moment.");
    return false;
  }, [load]);

  // Returning from Stripe on web
  useEffect(() => { if (session_id) { setBusy(true); pollStripe(String(session_id)).finally(() => setBusy(false)); } }, [session_id, pollStripe]);

  const buyRazorpay = async () => {
    const { data } = await api.post(`/task-kits/${slug}/razorpay/create-order`);
    let payment_id = `pay_mock_${Math.random().toString(36).slice(2, 12)}`;
    let signature: string | undefined;
    if (data.mode !== "mock" && data.key_id) {
      const rz = await openRazorpay({ key: data.key_id, order_id: data.order_id, amount: data.amount, currency: data.currency, name: "Kamoraa", description: data.kit_name, prefill: { name: user?.name, email: user?.email } });
      payment_id = rz.razorpay_payment_id; signature = rz.razorpay_signature;
    }
    await api.post("/task-kits/razorpay/verify", { order_id: data.order_id, payment_id, signature });
    await load();
    setJustUnlocked(true);
  };

  const buyStripe = async () => {
    const origin = Platform.OS === "web" ? window.location.origin : (BACKEND || "https://kamoraa.app");
    const { data } = await api.post(`/task-kits/${slug}/stripe-checkout`, { origin_url: origin });
    if (Platform.OS === "web") { window.location.href = data.url; return; }
    await WebBrowser.openAuthSessionAsync(data.url, `${origin}/kits/${slug}`);
    await pollStripe(data.session_id);
  };

  const buy = async () => {
    setBusy(true); setErr("");
    try { if (method === "razorpay") await buyRazorpay(); else await buyStripe(); }
    catch (e: any) { setErr(String(e?.message || "").toLowerCase() === "cancelled" ? "Payment cancelled" : formatApiError(e)); }
    finally { setBusy(false); }
  };

  if (!kit) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg, alignItems: "center", justifyContent: "center" }}>
        {err ? <Body style={{ color: theme.colors.error }}>{err}</Body> : <ActivityIndicator color={theme.colors.primary} />}
      </SafeAreaView>
    );
  }

  const owned = kit.owned;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 200 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: 240, backgroundColor: theme.colors.surfaceElevated }}>
          {kit.cover_url ? <Image source={{ uri: kit.cover_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 240, backgroundColor: "rgba(20,10,25,0.35)" }} />
          <TouchableOpacity onPress={() => router.back()} testID="kit-back" style={{ position: "absolute", top: 12, left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="chevron-back" size={22} color="#1F1520" />
          </TouchableOpacity>
          <View style={{ position: "absolute", left: 24, right: 24, bottom: 18 }}>
            <Label style={{ color: "#FFF" }}>{kit.task_count} Love Tasks</Label>
            <Heading size="xl" style={{ color: "#FFF", marginTop: 4 }}>{kit.name}</Heading>
          </View>
        </View>

        <View style={{ padding: 24 }}>
          {justUnlocked ? (
            <Card testID="kit-unlocked-banner" style={{ backgroundColor: theme.colors.goldSubtle, borderColor: theme.colors.gold, marginBottom: 16 }}>
              <Body style={{ fontWeight: "800", color: theme.colors.primary }}>Unlocked for you both 🎁</Body>
              <Body muted style={{ fontSize: 13, marginTop: 4 }}>Pick a task below to start it together.</Body>
            </Card>
          ) : null}
          <Body muted style={{ lineHeight: 22 }}>{kit.description}</Body>

          <Label style={{ marginTop: 22 }}>Inside this kit</Label>
          <View style={{ marginTop: 10, gap: 10 }}>
            {kit.tasks.map((t: any, i: number) => (
              <TouchableOpacity key={t.id} testID={`kit-task-${i}`} disabled={!owned} onPress={() => router.push(`/task/${t.id}` as any)} activeOpacity={0.85}
                style={{ flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface, opacity: owned ? 1 : 0.6 }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: owned ? theme.colors.primary : theme.colors.surfaceElevated, alignItems: "center", justifyContent: "center" }}>
                  {owned ? <Body style={{ color: "#FFF", fontWeight: "800" }}>{i + 1}</Body> : <Ionicons name="lock-closed" size={15} color={theme.colors.textMuted} />}
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Body style={{ fontWeight: "700" }}>{t.title}</Body>
                  <Body muted style={{ fontSize: 12 }} numberOfLines={1}>{t.description}</Body>
                </View>
                <Body muted style={{ fontSize: 11, marginLeft: 8 }}>~{t.estimated_minutes}m</Body>
                {owned ? <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} style={{ marginLeft: 4 }} /> : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      {!owned ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: theme.colors.surface, borderTopWidth: 1, borderColor: theme.colors.border }}>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
            {([["razorpay", "UPI / Card", "wallet"], ["stripe", "Intl. card", "card"]] as const).map(([k, label, icon]) => (
              <TouchableOpacity key={k} testID={`kit-method-${k}`} onPress={() => setMethod(k)} style={{ flex: 1, minHeight: 44, borderRadius: 9999, borderWidth: 1.5, borderColor: method === k ? theme.colors.primary : theme.colors.border, backgroundColor: method === k ? theme.colors.goldSubtle : "transparent", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Ionicons name={icon} size={15} color={theme.colors.primary} />
                <Body style={{ fontSize: 13, fontWeight: "700" }}>{label}</Body>
              </TouchableOpacity>
            ))}
          </View>
          {err ? <Body testID="kit-error" style={{ color: theme.colors.error, fontSize: 13, marginBottom: 8, textAlign: "center" }}>{err}</Body> : null}
          <Button title={`Unlock kit · ₹${kit.price_inr}`} onPress={buy} loading={busy} testID="kit-buy" />
          <Body muted style={{ fontSize: 11, textAlign: "center", marginTop: 8 }}>One-time purchase · unlocks for you and your partner</Body>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
