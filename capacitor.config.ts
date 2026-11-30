import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shachimaru.meshitoku',
  appName: 'メシトク',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
