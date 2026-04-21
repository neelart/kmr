import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { loadToken, setToken } from "./api";
import { Appearance } from "react-native";
import { makeTheme, ThemeMode, KTheme } from "./theme";

export type User = {
  id: string;
  name: string;
  email: string;
  role: "partner_a" | "partner_b" | "admin";
  couple_id: string | null;
  subscription_tier: "free" | "monthly" | "yearly" | "premium";
  preferences?: any;
  theme?: "light" | "dark" | "system";
  unlocked_deck_ids?: string[];
  kamasutra_unlocked?: boolean;
};

type AuthCtx = {
  user: User | null | undefined; // undefined = loading, null = unauthenticated
  theme: KTheme;
  themePref: "light" | "dark" | "system";
  setThemePref: (t: "light" | "dark" | "system") => Promise<void>;
  signup: (name: string, email: string, password: string, role: "partner_a" | "partner_b") => Promise<User>;
  login: (email: string, password: string) => Promise<User>;
  adminLogin: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
};

const Ctx = createContext<AuthCtx | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [themePref, setThemePrefState] = useState<"light" | "dark" | "system">("system");
  const [systemMode, setSystemMode] = useState<ThemeMode>((Appearance.getColorScheme() as ThemeMode) || "light");

  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemMode((colorScheme as ThemeMode) || "light");
    });
    return () => sub.remove();
  }, []);

  const setThemePref = useCallback(async (t: "light" | "dark" | "system") => {
    setThemePrefState(t);
    await AsyncStorage.setItem("kamoraa_theme", t);
    try {
      await api.patch("/auth/me", { theme: t });
    } catch {}
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      if (data.user?.theme) setThemePrefState(data.user.theme);
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      const saved = (await AsyncStorage.getItem("kamoraa_theme")) as "light" | "dark" | "system" | null;
      if (saved) setThemePrefState(saved);
      const token = await loadToken();
      if (!token) {
        setUser(null);
        return;
      }
      await refreshUser();
    })();
  }, [refreshUser]);

  const signup = async (name: string, email: string, password: string, role: "partner_a" | "partner_b") => {
    const { data } = await api.post("/auth/signup", { name, email, password, role });
    await setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const login = async (email: string, password: string) => {
    const { data } = await api.post("/auth/login", { email, password });
    await setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const adminLogin = async (username: string, password: string) => {
    const { data } = await api.post("/auth/admin-login", { username, password });
    await setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    await setToken(null);
    setUser(null);
  };

  const effectiveMode: ThemeMode = themePref === "system" ? systemMode : themePref;
  const theme = makeTheme(effectiveMode);

  return (
    <Ctx.Provider value={{ user, theme, themePref, setThemePref, signup, login, adminLogin, logout, refreshUser }}>
      {children}
    </Ctx.Provider>
  );
};

export const useAuth = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside provider");
  return v;
};
