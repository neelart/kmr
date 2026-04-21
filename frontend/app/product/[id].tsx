import React, { useEffect, useState } from "react";
import { View, ScrollView, Image, TouchableOpacity, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { useCart } from "../../src/cart";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api from "../../src/api";

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAuth();
  const { add } = useCart();
  const router = useRouter();
  const [p, setP] = useState<any>(null);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState("");
  const [added, setAdded] = useState(false);

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get(`/store/products/${id}`); setP(data.product); } catch {}
    })();
  }, [id]);

  if (!p) return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} />;

  const onAdd = () => {
    add({ product_id: p.id, name: p.name, price_inr: p.price_inr, image_url: p.image_url, category: p.category, custom_message: p.customizable ? msg : undefined }, qty);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 24, paddingTop: 10 }}>
          <TouchableOpacity onPress={() => router.back()}>
            <Body style={{ color: theme.colors.primary }}>← Back</Body>
          </TouchableOpacity>
        </View>
        <View style={{ width: "100%", aspectRatio: 1, backgroundColor: theme.colors.surfaceElevated, marginTop: 16 }}>
          {p.image_url ? <Image source={{ uri: p.image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
        </View>
        <View style={{ padding: 24 }}>
          <Label style={{ textTransform: "uppercase" }}>{p.category}</Label>
          <Heading size="xl" style={{ marginTop: 6 }}>{p.name}</Heading>
          <Heading size="lg" style={{ color: theme.colors.primary, marginTop: 10 }}>₹{p.price_inr}</Heading>
          <Body muted style={{ marginTop: 14, lineHeight: 22 }}>{p.description}</Body>

          {p.customizable ? (
            <Card style={{ marginTop: 20 }}>
              <Label>Personalise (optional)</Label>
              <TextInput
                testID="product-message"
                multiline
                value={msg}
                onChangeText={setMsg}
                placeholder="Add a short message (max 240 chars)"
                placeholderTextColor={theme.colors.textMuted}
                maxLength={240}
                style={{ backgroundColor: theme.colors.bg, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10, padding: 12, color: theme.colors.text, marginTop: 10, minHeight: 80, fontSize: 14 }}
              />
            </Card>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 20, gap: 12 }}>
            <TouchableOpacity onPress={() => setQty(Math.max(1, qty - 1))} testID="qty-minus" style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="remove" size={18} color={theme.colors.text} />
            </TouchableOpacity>
            <Body style={{ fontWeight: "700", fontSize: 16 }}>{qty}</Body>
            <TouchableOpacity onPress={() => setQty(Math.min(10, qty + 1))} testID="qty-plus" style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="add" size={18} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          <View style={{ height: 18 }} />
          <Button title={added ? "Added ✓" : `Add to cart · ₹${p.price_inr * qty}`} onPress={onAdd} testID="product-add" />
          <TouchableOpacity onPress={() => router.push("/cart")} style={{ alignSelf: "center", marginTop: 14 }}>
            <Body style={{ color: theme.colors.primary }}>Go to cart →</Body>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
