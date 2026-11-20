import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.bueroklarnie.app',
  appName: 'BüroKlarNie',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#0f2744',  // dein dark-blue
      showSpinner: false,
    },
  },
};

export default config;