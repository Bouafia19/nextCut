/**
 * @fileoverview Vuetify 4 configuration with nextCut Dark & Light themes and RTL support.
 */
import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import { createVuetify } from 'vuetify';

export const vuetify = createVuetify({
  theme: {
    defaultTheme: 'nextCutDark',
    themes: {
      nextCutDark: {
        dark: true,
        colors: {
          background: '#030712',
          surface: '#0B1220',
          'surface-variant': '#111827',
          primary: '#00366F',
          secondary: '#38BDF8',
          accent: '#38BDF8',
          success: '#34D399',
          info: '#38BDF8',
          warning: '#FBBF24',
          error: '#F87171',
        },
      },
      nextCutLight: {
        dark: false,
        colors: {
          background: '#F8FAFC',
          surface: '#FFFFFF',
          'surface-variant': '#E2E8F0',
          primary: '#00366F',
          secondary: '#0284C7',
          accent: '#38BDF8',
          success: '#059669',
          info: '#0284C7',
          warning: '#D97706',
          error: '#DC2626',
        },
      },
    },
  },
  locale: {
    locale: 'en',
    rtl: {
      ar: true,
      en: false,
      fr: false,
    },
  },
});
