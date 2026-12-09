import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'np.com.sathi.app',
  appName: 'Sathi',
  webDir: 'dist',
  backgroundColor: '#2E7D5B',
  android: {
    allowMixedContent: true,
    backgroundColor: '#2E7D5B',
    // Identifies the WebView as the Sathi app instead of a browser. Some free
    // tunnel providers show an interstitial to browser user agents, which
    // would break API calls and images. Google sign-in uses the native account
    // picker, so it is unaffected.
    overrideUserAgent: 'SathiApp/1.0 (Android)',
  },
  server: {
    androidScheme: 'https',
    cleartext: true,
    allowNavigation: [
      '192.168.1.72',
    ],
  },
  plugins: {
    SocialLogin: {
      providers: {
        google: true,
        facebook: false,
        // Apple stays enabled only to satisfy the plugin's androidx.browser
        // dependency graph; the UI never calls Apple sign-in.
        apple: true,
        twitter: false,
      },
    },
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#2E7D5B',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#2E7D5B',
    },
  },
};

export default config;
