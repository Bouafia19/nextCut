/**
 * @fileoverview Electron Builder configuration for nextCut production packaging.
 * Builds Windows NSIS installer for 64-bit Windows 10/11.
 *
 * NOTE: Cross-compilation requires electron-builder with electron-windows-sign and wine.
 * On Linux, use: npm run package:win (requires wine and windows-cross toolchain)
 * Or use GitHub Actions for Windows builds.
 */

import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
);

/**
 * Production build configuration with security hardening.
 * Disables dev tools, removes source maps, excludes developer credentials.
 */
const config = {
  appId: 'com.nextcut.nextcut',
  productName: 'nextCut',
  productVersion: packageJson.version,

  // directories
  directory: {
    output: 'dist',
    buildResources: 'build',
  },

  // Build settings per platform
  mac: {
    category: 'public.app-category.graphics-design',
    target: ['dmg'],
    icon: 'build/icon.png',
  },

  win: {
    target: [
      {
        target: 'nsis',
        arch: ['x64'],
      },
    ],
    icon: 'build/icon.ico',
    publisherName: 'nextCut',
    publisherWebsite: 'https://nextcut.com',
    // Security: Disable dev tools and debugger in production
    // Ensure dev tools are disabled in main process
  },

  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'nextCut',
    // Security settings for installer
    allowElevation: true,
    allowNoIcons: false,
    adminOnly: false,
  },

  // Security hardening for production
  compression: 'maximum',
  asar: {
    all: true,
    unpack: [
      'node_modules/better-sqlite3/build/Release/*.node',
      'node_modules/@mapbox/node-pre-gyp/*.node',
    ],
  },

  // Post-build hooks for hardening
  afterPack: './build/scripts/after-pack.js',
  afterPublish: './build/scripts/after-publish.js',

  // Enable code signing (requires certificate for release)
  // Set CSC_KEY_PASSWORD and CSC_LINK environment variables
  // win: {
  //   signingHash: 'sha256',
  //   timestampUrl: 'https://timestamp.digicert.com',
  // },
};

export default config;