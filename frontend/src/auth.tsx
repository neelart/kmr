import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { loadToken, setToken } from "./api";
import { makeTheme, ThemeKey, KTheme } from "./theme";

export type User = {
  id: string;
  name: string;
  email: string;
  role: "partner_a" | "partner_b" | "admin";
  couple_id: string | null;
  subscription_tier: "free" | "monthly" | "yearly" | "premium";
  preferences?: any;
  theme?: string;
  unlocked_deck_ids?: string[];
  kamasutra_unlocked?: boolean;
};

type AuthCtx = {
  user: User | null | undefined;
  theme: KTheme;
  themeKey: ThemeKey;
  availableThemes: ThemeKey[];
  setThemeKey: (t: ThemeKey) => Promise<void>;
  signup: (name: string, email: string, password: string, role: "partner_a" | "partner_b") => Promise<User>;
  login: (email: string, password: string) => Promise<User>;
  adminLogin: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
};

const Ctx = createContext<AuthCtx | null>(null);

const VALID: ThemeKey[] = ["light_premium", "dark_elegant", "romantic", "minimal"];

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [themeKey, setThemeKeyState] = useState<ThemeKey>("light_premium");
  const [availableThemes, setAvailableThemes] = useState<ThemeKey[]>(VALID);

  const setThemeKey = useCallback(async (t: ThemeKey) => {
    setThemeKeyState(t);
    await AsyncStorage.setItem("kamoraa_theme", t);
    try { await api.patch("/auth/me", { theme: t }); } catch {}
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      if (data.user?.theme && VALID.includes(data.user.theme)) setThemeKeyState(data.user.theme);
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      // Load public theme settings (admin-configured default + enabled list)
      try {
        const { data } = await api.get("/themes");
        const enabledValid = (data.enabled || []).filter((k: string) => VALID.includes(k as ThemeKey)) as ThemeKey[];
        if (enabledValid.length) setAvailableThemes(enabledValid);
        const saved = (await AsyncStorage.getItem("kamoraa_theme")) as ThemeKey | null;
        if (saved && enabledValid.includes(saved)) setThemeKeyState(saved);
        else if (VALID.includes(data.default_theme)) setThemeKeyState(data.default_theme);
      } catch {
        const saved = (await AsyncStorage.getItem("kamoraa_theme")) as ThemeKey | null;
        if (saved && VALID.includes(saved)) setThemeKeyState(saved);
      }
      const token = await loadToken();
      if (!token) { setUser(null); return; }
      await refreshUser();
    })();
  }, [refreshUser]);

  const signup = async (name: string, email: string, password: string, role: "partner_a" | "partner_b") => {
    const { data } = await api.post("/auth/signup", { name, email, password, role });
    await setToken(data.token); setUser(data.user); return data.user;
  };
  const login = async (email: string, password: string) => {
    const { data } = await api.post("/auth/login", { email, password });
    await setToken(data.token); setUser(data.user); return data.user;
  };
  const adminLogin = async (username: string, password: string) => {
    const { data } = await api.post("/auth/admin-login", { username, password });
    await setToken(data.token); setUser(data.user); return data.user;
  };
  const logout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    await setToken(null); setUser(null);
  };

  const theme = makeTheme(themeKey);

  return (
    <Ctx.Provider value={{ user, theme, themeKey, availableThemes, setThemeKey, signup, login, adminLogin, logout, refreshUser }}>
      {children}
    </Ctx.Provider>
  );
};

export const useAuth = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside provider");
  return v;
};
