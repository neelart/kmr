import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";

const api = axios.create({
  baseURL: `${BASE}/api`,
  timeout: 20000,
  withCredentials: true,
});

let memToken: string | null = null;

export const setToken = async (token: string | null) => {
  memToken = token;
  if (token) await AsyncStorage.setItem("kamoraa_token", token);
  else await AsyncStorage.removeItem("kamoraa_token");
};

export const getToken = () => memToken;

export const loadToken = async () => {
  const t = await AsyncStorage.getItem("kamoraa_token");
  memToken = t;
  return t;
};

api.interceptors.request.use((config) => {
  if (memToken) {
    config.headers = config.headers || {};
    (config.headers as any).Authorization = `Bearer ${memToken}`;
  }
  return config;
});

export const formatApiError = (e: any): string => {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x: any) => x?.msg || JSON.stringify(x)).join(", ");
  if (d?.msg) return d.msg;
  return e?.message || "Something went wrong";
};

export default api;
