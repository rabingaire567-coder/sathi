import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Android home-screen notifications.
 *
 * Sathi runs in a Capacitor WebView. While the app is running (foreground or
 * recently backgrounded) new message and admin notifications can be posted to
 * the Android notification tray through the local-notifications plugin. A
 * closed app still needs FCM to wake up, which requires Firebase credentials
 * and a service account on the server.
 */

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

let permissionGranted = false;
let permissionAsked = false;
let channelReady = false;
let nextId = 1000;

async function prepare() {
  if (!isNativeApp()) return false;
  if (permissionGranted && channelReady) return true;

  let display = (await LocalNotifications.checkPermissions()).display;
  if (display !== 'granted' && !permissionAsked) {
    permissionAsked = true;
    try {
      display = (await LocalNotifications.requestPermissions()).display;
    } catch {
      return false;
    }
  }
  permissionGranted = display === 'granted';
  if (!permissionGranted) return false;

  if (!channelReady) {
    try {
      await LocalNotifications.createChannel({
        id: 'sathi',
        name: 'Sathi activity',
        description: 'Messages, admin notices and new activity on Sathi',
        importance: 5,
        visibility: 1,
        sound: 'sathi_notify',
        vibration: true,
        lights: true,
        lightColor: '#2E7D5B',
      });
      channelReady = true;
    } catch {
      // Older Android versions create the channel on first post instead.
      channelReady = true;
    }
  }
  return true;
}

/** Asks for the Android notification permission once, after sign-in. */
export async function initLocalNotifications() {
  try {
    await prepare();
  } catch {
    // A denied permission must never break the app.
  }
}

export async function showLocalNotification(options: {
  title: string;
  body: string;
  link?: string;
}) {
  if (!isNativeApp()) return;
  try {
    if (!(await prepare())) return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: nextId++,
          title: options.title.slice(0, 80) || 'Sathi',
          body: options.body.slice(0, 240),
          channelId: 'sathi',
          smallIcon: 'ic_stat_sathi',
          iconColor: '#2E7D5B',
          sound: 'sathi_notify',
          group: 'sathi',
          autoCancel: true,
          extra: { link: options.link || '/notifications' },
        },
      ],
    });
    if (nextId > 2000000000) nextId = 1000;
  } catch {
    // Notifications are best-effort; the in-app notification list is canonical.
  }
}

/** Opens the target screen when the member taps a home-screen notification. */
export async function onLocalNotificationTap(handler: (link: string) => void) {
  if (!isNativeApp()) return () => undefined;
  try {
    const listener = await LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (event) => {
        const link = event.notification.extra?.link;
        if (typeof link === 'string' && link.startsWith('/')) handler(link);
      },
    );
    return () => {
      void listener.remove();
    };
  } catch {
    return () => undefined;
  }
}
