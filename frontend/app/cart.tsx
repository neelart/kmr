import React, { useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { useCart } from "../src/cart";
import { Heading, Body, Label, Button, Card, Divider } from "../src/ui";
import api, { formatApiError } from "../src/api";

export default function Cart() {
  const { theme } = useAuth();
  const { items, update, remove, total, clear } = useCart();
  const router = useRouter();
  const [addr, setAddr] = useState({ name: "", phone: "", line1: "", city: "", pincode: "" });
  const [placing, setPlacing] = useState(false);
  const [err, setErr] = useState("");
  const [placed, setPlaced] = useState<any | null>(null);

  const checkout = async () => {
    if (!items.length) return;
    setPlacing(true); setErr("");
    try {
      const { data } = await api.post("/orders", {
        items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, custom_message: i.custom_message })),
        shipping_address: addr,
        payment_method: "cod",
      });
      setPlaced(data.order);
      clear();
    } catch (e) { setErr(formatApiError(e)); }
    finally { setPlacing(false); }
  };

  if (placed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 24 }}>
          <View style={{ alignItems: "center", marginTop: 40 }}>
            <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: theme.colors.success, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="checkmark" size={40} color="#FFF" />
            </View>
            <Heading size="xl" style={{ marginTop: 20 }}>Order placed</Heading>
            <Body muted style={{ marginTop: 6 }}>#{placed.id.slice(0, 8).toUpperCase()}</Body>
            <Body muted style={{ marginTop: 14, textAlign: "center", paddingHorizontal: 20 }}>
              Your order is processing. We'll update the status as it ships and arrives.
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

            <Card style={{ marginTop: 14, backgroundColor: theme.colors.surfaceElevated }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Body muted>Subtotal</Body>
                <Body style={{ fontWeight: "700" }}>₹{total}</Body>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                <Body muted>Shipping</Body>
                <Body style={{ fontWeight: "700" }}>Free</Body>
              </View>
              <Divider />
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Heading size="md">Total</Heading>
                <Heading size="md" style={{ color: theme.colors.primary }}>₹{total}</Heading>
              </View>
            </Card>

            {err ? <Body style={{ color: theme.colors.error, marginTop: 10 }} testID="cart-error">{err}</Body> : null}
            <View style={{ height: 14 }} />
            <Button title={placing ? "Placing…" : "Place order · Cash on delivery"} onPress={checkout} loading={placing} testID="cart-checkout" />
            <Body muted style={{ fontSize: 11, marginTop: 10, textAlign: "center" }}>Prepaid checkout (Stripe/Razorpay) launches in V02.</Body>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
