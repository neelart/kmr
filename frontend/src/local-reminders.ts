import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

let initialized = false;

export async function setupNotifications() {
  if (initialized) return true;
  initialized = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true } as any),
    });
  } catch {}
  if (Platform.OS === "web") return true;
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    return status === "granted";
  } catch { return false; }
}

export async function scheduleReminder(opts: { id?: string; title: string; body?: string; at: Date }): Promise<string | null> {
  if (Platform.OS === "web") return null;
  const ok = await setupNotifications();
  if (!ok) return null;
  try {
    const secondsFromNow = Math.max(1, Math.floor((opts.at.getTime() - Date.now()) / 1000));
    const notifId = await Notifications.scheduleNotificationAsync({
      identifier: opts.id,
      content: { title: opts.title, body: opts.body || "" },
      trigger: { seconds: secondsFromNow } as any,
    });
    return notifId;
  } catch { return null; }
}

export async function cancelReminder(id: string) {
  if (Platform.OS === "web" || !id) return;
  try { await Notifications.cancelScheduledNotificationAsync(id); } catch {}
}
