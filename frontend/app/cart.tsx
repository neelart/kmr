import React, { useEffect, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, TextInput, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Localization from "expo-localization";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { useCart } from "../src/cart";
import { Heading, Body, Label, Button, Card, Divider } from "../src/ui";
import api, { formatApiError } from "../src/api";
import { openRazorpay } from "../src/razorpay";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL || "";

type PayMethod = "stripe" | "razorpay" | "cod";

export default function Cart() {
  const { theme, refreshUser, user } = useAuth();
  const { items, update, remove, total, clear } = useCart();
  const router = useRouter();
  const [addr, setAddr] = useState({ name: "", phone: "", line1: "", city: "", pincode: "" });
  const [placing, setPlacing] = useState(false);
  const [err, setErr] = useState("");
  const [placed, setPlaced] = useState<any | null>(null);

  const regionCode = (Localization.getLocales?.()[0]?.regionCode || "").toUpperCase();
  const isIndia = regionCode === "IN";
  const [method, setMethod] = useState<PayMethod>(isIndia ? "razorpay" : "stripe");

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<any | null>(null);
  const [applying, setApplying] = useState(false);
  const [couponErr, setCouponErr] = useState("");
  const discount = coupon?.discount_inr || 0;
  const grandTotal = Math.max(0, total - discount);

  const applyCoupon = async () => {
    setCouponErr(""); setApplying(true);
    try {
      const { data } = await api.post("/coupons/validate", { code: couponInput.trim(), subtotal_inr: total });
      setCoupon(data);
    } catch (e) { setCoupon(null); setCouponErr(formatApiError(e)); }
    finally { setApplying(false); }
  };
  const clearCoupon = () => { setCoupon(null); setCouponInput(""); setCouponErr(""); };

  // Re-validate coupon whenever cart total changes
  useEffect(() => { if (coupon && couponInput) { applyCoupon().catch(() => {}); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  const basePayload = () => ({
    items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, custom_message: i.custom_message })),
    shipping_address: addr,
    coupon_code: coupon?.code,
  });

  const addressInvalid = !addr.name.trim() || !addr.phone.trim() || !addr.line1.trim() || !addr.city.trim() || !addr.pincode.trim();

  const placeCod = async () => {
    const { data } = await api.post("/orders", { ...basePayload(), payment_method: "cod" });
    setPlaced(data.order);
    clear();
  };

  const placeStripe = async () => {
    const origin = Platform.OS === "web" ? window.location.origin : (BACKEND || "https://kamoraa.app");
    const { data } = await api.post("/orders/stripe-checkout", { ...basePayload(), origin_url: origin });
    if (Platform.OS === "web") {
      clear();
      window.location.href = data.url;
    } else {
      const r = await WebBrowser.openAuthSessionAsync(data.url, `${origin}/orders`);
      if (r.type === "success" || r.type === "dismiss") {
        // Poll status
        for (let i = 0; i < 10; i++) {
          try {
            const st = await api.get(`/orders/stripe-status/${data.session_id}`);
            if (st.data.payment_status === "paid") {
              clear();
              const ord = await api.get(`/orders/${data.order_id}`);
              setPlaced(ord.data.order);
              await refreshUser();
              return;
            }
          } catch {}
          await new Promise((r2) => setTimeout(r2, 1800));
        }
        setErr("Still processing. Check your orders in a moment.");
      }
    }
  };

  const placeRazorpay = async () => {
    const { data } = await api.post("/orders/razorpay/create-order", basePayload());
    if (data.mode === "mock" || !data.key_id) {
      // No live keys — simulate verify so flows work end-to-end in dev
      const payment_id = `pay_mock_${Math.random().toString(36).slice(2, 12)}`;
      await api.post("/orders/razorpay/verify", { order_id: data.order_id, payment_id });
      const ord = await api.get(`/orders/${data.kamoraa_order_id}`);
      clear();
      setPlaced(ord.data.order);
      await refreshUser();
      return;
    }
    // Live: open Razorpay native/web checkout
    try {
      const rz = await openRazorpay({
        key: data.key_id,
        order_id: data.order_id,
        amount: data.amount,
        currency: data.currency || "INR",
        name: "Kamoraa",
        description: "Order payment",
        prefill: { name: addr.name || user?.name, contact: addr.phone, email: user?.email },
      });
      await api.post("/orders/razorpay/verify", { order_id: data.order_id, payment_id: rz.razorpay_payment_id, signature: rz.razorpay_signature });
      const ord = await api.get(`/orders/${data.kamoraa_order_id}`);
      clear();
      setPlaced(ord.data.order);
      await refreshUser();
    } catch (e: any) {
      if (String(e?.message || "").toLowerCase() === "cancelled") throw new Error("Payment cancelled");
      throw e;
    }
  };

  const checkout = async () => {
    if (!items.length) return;
    if (addressInvalid) { setErr("Please fill all shipping fields."); return; }
    setPlacing(true); setErr("");
    try {
      if (method === "cod") await placeCod();
      else if (method === "stripe") await placeStripe();
      else await placeRazorpay();
    } catch (e) { setErr(formatApiError(e)); }
    finally { setPlacing(false); }
  };

  if (placed) {
    const paid = placed.payment_status === "paid";
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 24 }}>
          <View style={{ alignItems: "center", marginTop: 40 }}>
            <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: theme.colors.success, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name={paid ? "shield-checkmark" : "checkmark"} size={40} color="#FFF" />
            </View>
            <Heading size="xl" style={{ marginTop: 20 }}>{paid ? "Payment received" : "Order placed"}</Heading>
            <Body muted style={{ marginTop: 6 }}>#{placed.id.slice(0, 8).toUpperCase()}</Body>
            <Body muted style={{ marginTop: 14, textAlign: "center", paddingHorizontal: 20 }}>
              {paid ? "We're preparing your order. You'll be notified on each status change." : "Your order is processing. Pay on delivery when it arrives."}
            </Body>
            <View style={{ height: 24 }} />
            <Button title="Track order" onPress={() => router.replace("/orders")} testID="cart-track" />
            <TouchableOpacity onPress={() => router.replace("/(tabs)/store")} style={{ marginTop: 14 }}>
              <Body style={{ color: theme.colors.primary }}>Continue shopping</Body>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const inputStyle = { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginBottom: 10, fontSize: 14 };

  const methods: { key: PayMethod; label: string; icon: any; hint: string }[] = [
    { key: "stripe", label: "Card (Stripe)", icon: "card", hint: "International · Visa / Mastercard / Amex" },
    { key: "razorpay", label: "UPI / Card (Razorpay)", icon: "wallet", hint: "India · UPI, cards, netbanking" },
    { key: "cod", label: "Cash on Delivery", icon: "cash", hint: "Pay when the parcel arrives" },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.back()}>
          <Body style={{ color: theme.colors.primary }}>← Back</Body>
        </TouchableOpacity>
        <Label style={{ marginTop: 14 }}>Your bag</Label>
        <Heading size="xl" style={{ marginTop: 6 }}>Cart</Heading>

        {items.length === 0 ? (
          <Card style={{ marginTop: 24, alignItems: "center" }}>
            <Ionicons name="bag-outline" size={36} color={theme.colors.textMuted} />
            <Body muted style={{ marginTop: 10 }}>Your cart is empty.</Body>
            <View style={{ height: 12 }} />
            <Button title="Shop now" onPress={() => router.replace("/(tabs)/store")} />
          </Card>
        ) : (
          <>
            <View style={{ marginTop: 18, gap: 10 }}>
              {items.map((i) => (
                <Card key={i.product_id} testID={`cart-item-${i.product_id}`}>
                  <View style={{ flexDirection: "row", gap: 12 }}>
                    <View style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: theme.colors.surfaceElevated, overflow: "hidden" }}>
                      {i.image_url ? <Image source={{ uri: i.image_url }} style={{ width: "100%", height: "100%" }} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: "700" }} numberOfLines={2}>{i.name}</Body>
                      <Body style={{ color: theme.colors.primary, fontWeight: "700", marginTop: 4 }}>₹{i.price_inr}</Body>
                      {i.custom_message ? <Body muted style={{ fontSize: 11, marginTop: 4, fontStyle: "italic" }} numberOfLines={2}>&quot;{i.custom_message}&quot;</Body> : null}
                      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, gap: 10 }}>
                        <TouchableOpacity onPress={() => update(i.product_id, i.quantity - 1)} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
                          <Ionicons name="remove" size={14} color={theme.colors.text} />
                        </TouchableOpacity>
                        <Body style={{ fontWeight: "700" }}>{i.quantity}</Body>
                        <TouchableOpacity onPress={() => update(i.product_id, i.quantity + 1)} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
                          <Ionicons name="add" size={14} color={theme.colors.text} />
                        </TouchableOpacity>
                        <View style={{ flex: 1 }} />
                        <TouchableOpacity onPress={() => remove(i.product_id)} testID={`remove-${i.product_id}`}>
                          <Body style={{ color: theme.colors.error, fontSize: 12 }}>Remove</Body>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                </Card>
              ))}
            </View>

            <Divider />

            <Card>
              <Label>Shipping address</Label>
              <View style={{ height: 10 }} />
              <TextInput placeholder="Full name" value={addr.name} onChangeText={(t) => setAddr({ ...addr, name: t })} placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
              <TextInput placeholder="Phone" value={addr.phone} onChangeText={(t) => setAddr({ ...addr, phone: t })} keyboardType="phone-pad" placeholderTextColor={theme.colors.textMuted} style={inputStyle} />
              <TextInput placeholder="Address" value={addr.line1} onChangeText={(t) => setAddr({ ...addr, line1: t })} placeholderTextColor={theme.colors.textMuted} style={inputStyle} multiline />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput placeholder="City" value={addr.city} onChangeText={(t) => setAddr({ ...addr, city: t })} placeholderTextColor={theme.colors.textMuted} style={[inputStyle, { flex: 1 }]} />
                <TextInput placeholder="PIN" value={addr.pincode} onChangeText={(t) => setAddr({ ...addr, pincode: t })} keyboardType="numeric" placeholderTextColor={theme.colors.textMuted} style={[inputStyle, { width: 100 }]} />
              </View>
            </Card>

            <Card style={{ marginTop: 14 }}>
              <Label>Payment method</Label>
              <View style={{ height: 10 }} />
              {methods.map((m) => {
                const active = method === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    testID={`pay-method-${m.key}`}
                    onPress={() => setMethod(m.key)}
                    style={{ flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.goldSubtle : "transparent", marginBottom: 8 }}
                  >
                    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated, alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name={m.icon} size={18} color={active ? theme.colors.gold : theme.colors.primary} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Body style={{ fontWeight: "700" }}>{m.label}</Body>
                      <Body muted style={{ fontSize: 11 }}>{m.hint}</Body>
                    </View>
                    <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={20} color={active ? theme.colors.primary : theme.colors.textMuted} />
                  </TouchableOpacity>
                );
              })}
            </Card>

            <Card style={{ marginTop: 14 }}>
              <Label>Coupon code</Label>
              <View style={{ height: 8 }} />
              {coupon ? (
                <View style={{ flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 10, backgroundColor: theme.colors.goldSubtle, borderWidth: 1, borderColor: theme.colors.gold }}>
                  <Ionicons name="pricetag" size={18} color={theme.colors.primary} />
                  <View style={{ marginLeft: 10, flex: 1 }}>
                    <Body style={{ fontWeight: "700", color: theme.colors.primary }}>{coupon.code} applied</Body>
                    <Body style={{ fontSize: 12, color: theme.colors.primary }}>You saved ₹{Math.round(coupon.discount_inr)}</Body>
                  </View>
                  <TouchableOpacity onPress={clearCoupon} testID="clear-coupon">
                    <Body style={{ color: theme.colors.error, fontSize: 12 }}>Remove</Body>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <TextInput
                    value={couponInput}
                    onChangeText={setCouponInput}
                    autoCapitalize="characters"
                    placeholder="Try LOVE10"
                    placeholderTextColor={theme.colors.textMuted}
                    style={[inputStyle, { flex: 1, marginBottom: 0 }]}
                    testID="coupon-input"
                  />
                  <Button title={applying ? "..." : "Apply"} onPress={applyCoupon} variant="outline" disabled={!couponInput.trim()} testID="coupon-apply" />
                </View>
              )}
              {couponErr ? <Body style={{ color: theme.colors.error, fontSize: 12, marginTop: 6 }}>{couponErr}</Body> : null}
            </Card>

            <Card style={{ marginTop: 14, backgroundColor: theme.colors.surfaceElevated }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Body muted>Subtotal</Body>
                <Body style={{ fontWeight: "700" }}>₹{total}</Body>
              </View>
              {discount > 0 ? (
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                  <Body muted>Discount ({coupon?.code})</Body>
                  <Body style={{ fontWeight: "700", color: theme.colors.success }}>−₹{Math.round(discount)}</Body>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                <Body muted>Shipping</Body>
                <Body style={{ fontWeight: "700" }}>Free</Body>
              </View>
              <Divider />
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Heading size="md">Total</Heading>
                <Heading size="md" style={{ color: theme.colors.primary }}>₹{grandTotal}</Heading>
              </View>
            </Card>

            {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }} testID="cart-error">{err}</Body> : null}
            <View style={{ height: 14 }} />
            <Button
              title={placing ? "Processing…" : method === "cod" ? "Place order · Cash on delivery" : method === "stripe" ? "Pay with Stripe" : "Pay with Razorpay"}
              onPress={checkout}
              loading={placing}
              testID="cart-checkout"
            />
            {placing ? <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 8 }}><ActivityIndicator color={theme.colors.primary} /></View> : null}
            <Body muted style={{ fontSize: 11, marginTop: 10, textAlign: "center" }}>Secure checkout · Your data is encrypted.</Body>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
