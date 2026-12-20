import React, { useCallback, useState } from "react";
import { View, ScrollView, TouchableOpacity, Image, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth";
import { useCart } from "../../src/cart";
import { Heading, Body, Label, Button, Card } from "../../src/ui";
import api from "../../src/api";

const { width } = Dimensions.get("window");
const COLS = width > 600 ? 3 : 2;
const CARD_W = (width - 48 - (COLS - 1) * 12) / COLS;

const CATEGORIES: { key: string; label: string; icon: any }[] = [
  { key: "decks", label: "Decks", icon: "albums" },
  { key: "gifts", label: "Gifts", icon: "gift" },
  { key: "wellness", label: "Wellness", icon: "leaf" },
];

export default function StoreTab() {
  const { theme } = useAuth();
  const { add, count } = useCart();
  const router = useRouter();
  const [cat, setCat] = useState("decks");
  const [products, setProducts] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const [pr, ft] = await Promise.all([
        api.get(`/store/products?category=${cat}`),
        api.get("/store/featured"),
      ]);
      setProducts(pr.data.products || []);
      setFeatured(ft.data.products || []);
    } catch {}
  }, [cat]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 100 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Label style={{ color: theme.colors.gold }}>Kamoraa Store</Label>
            <Heading size="xl" style={{ marginTop: 4 }}>Shop</Heading>
            <Body muted style={{ marginTop: 4, fontSize: 13 }}>Decks, gifts, and wellness picks.</Body>
          </View>
          <TouchableOpacity onPress={() => router.push("/cart")} testID="store-cart" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="bag" size={20} color={theme.colors.primary} />
            {count > 0 ? (
              <View style={{ position: "absolute", top: -4, right: -4, backgroundColor: theme.colors.gold, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" }}>
                <Body style={{ fontSize: 10, fontWeight: "800", color: "#1C1618" }}>{count}</Body>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={() => router.push("/orders")} style={{ marginTop: 14, alignSelf: "flex-start" }} testID="store-orders">
          <Body style={{ color: theme.colors.primary, fontSize: 13 }}>My orders →</Body>
        </TouchableOpacity>

        {/* Love Task Kits banner */}
        <TouchableOpacity testID="store-kits-banner" activeOpacity={0.9} onPress={() => router.push("/kits" as any)} style={{ marginTop: 16 }}>
          <LinearGradient colors={theme.gradients.primary as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 18, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="gift" size={22} color="#FFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Body style={{ color: "#FFF", fontWeight: "800", fontSize: 16 }}>Love Task Kits</Body>
              <Body style={{ color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2 }}>Premium bundles of guided dates · from ₹299</Body>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFF" />
          </LinearGradient>
        </TouchableOpacity>

        {/* Featured products carousel */}
        {featured.length > 0 ? (
          <View style={{ marginTop: 18 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <Label style={{ color: theme.colors.gold }}>★ Featured</Label>
              <Body muted style={{ fontSize: 11 }}>{featured.length} picks</Body>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 24 }}>
              {featured.map((p) => (
                <TouchableOpacity
                  key={`f-${p.id}`}
                  testID={`featured-${p.id}`}
                  onPress={() => router.push(`/product/${p.id}` as any)}
                  activeOpacity={0.85}
                  style={{ width: 200, backgroundColor: theme.colors.surface, borderColor: theme.colors.gold, borderWidth: 1, borderRadius: 16, overflow: "hidden" }}
                >
                  <View style={{ height: 130, backgroundColor: theme.colors.surfaceElevated }}>
                    {p.image_url ? <Image source={{ uri: p.image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
                    <View style={{ position: "absolute", top: 8, left: 8, backgroundColor: theme.colors.gold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9999 }}>
                      <Body style={{ fontSize: 10, fontWeight: "700", color: "#1C1618" }}>★ FEATURED</Body>
                    </View>
                  </View>
                  <View style={{ padding: 10 }}>
                    <Body style={{ fontWeight: "700", fontSize: 13 }} numberOfLines={1}>{p.name}</Body>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
                      <Body style={{ color: theme.colors.primary, fontWeight: "800" }}>₹{p.price_inr}</Body>
                      <TouchableOpacity
                        testID={`featured-add-${p.id}`}
                        onPress={(e) => { e.stopPropagation(); add({ product_id: p.id, name: p.name, price_inr: p.price_inr, image_url: p.image_url, category: p.category }); }}
                        style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}
                      >
                        <Ionicons name="add" size={14} color="#FFF" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Category tabs */}
        <View style={{ flexDirection: "row", marginTop: 20, gap: 8 }}>
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c.key}
              onPress={() => setCat(c.key)}
              testID={`store-cat-${c.key}`}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 9999, borderWidth: 1.5, borderColor: cat === c.key ? theme.colors.primary : theme.colors.border, backgroundColor: cat === c.key ? theme.colors.primary : "transparent", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}
            >
              <Ionicons name={c.icon} size={14} color={cat === c.key ? "#FFF" : theme.colors.text} />
              <Body style={{ color: cat === c.key ? "#FFF" : theme.colors.text, fontSize: 13, fontWeight: "600" }}>{c.label}</Body>
            </TouchableOpacity>
          ))}
        </View>

        {/* Grid */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 20 }}>
          {products.map((p) => (
            <TouchableOpacity
              key={p.id}
              onPress={() => router.push(`/product/${p.id}` as any)}
              activeOpacity={0.85}
              testID={`product-${p.id}`}
              style={{ width: CARD_W, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 16, overflow: "hidden" }}
            >
              <View style={{ height: CARD_W * 1.0, backgroundColor: theme.colors.surfaceElevated }}>
                {p.image_url ? <Image source={{ uri: p.image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
                {p.is_premium ? (
                  <View style={{ position: "absolute", top: 8, right: 8, backgroundColor: theme.colors.gold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9999 }}>
                    <Body style={{ fontSize: 10, fontWeight: "700", color: "#1C1618" }}>PREMIUM</Body>
                  </View>
                ) : null}
              </View>
              <View style={{ padding: 12 }}>
                <Body style={{ fontWeight: "700", fontSize: 14 }} numberOfLines={2}>{p.name}</Body>
                <Body muted style={{ fontSize: 11, marginTop: 4 }} numberOfLines={2}>{p.description}</Body>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                  <Body style={{ color: theme.colors.primary, fontWeight: "800", fontSize: 15 }}>₹{p.price_inr}</Body>
                  <TouchableOpacity
                    testID={`add-${p.id}`}
                    onPress={(e) => {
                      e.stopPropagation();
                      add({ product_id: p.id, name: p.name, price_inr: p.price_inr, image_url: p.image_url, category: p.category });
                    }}
                    style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}
                  >
                    <Ionicons name="add" size={18} color="#FFF" />
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          ))}
          {products.length === 0 ? <Body muted>No products in this category yet.</Body> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
