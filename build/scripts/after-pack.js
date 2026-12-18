/**
 * @fileoverview After-pack hook for production hardening.
 * Removes dev tools, source maps, and developer-only artifacts from the packaged app.
 *
 * Security hardening for Windows NSIS installer distribution.
 */

import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Recursively delete a directory or file
 */
function deleteRecursive(path) {
  if (!existsSync(path)) return;

  const stat = statSync(path);
  if (stat.isDirectory()) {
    const entries = readdirSync(path);
    for (const entry of entries) {
      deleteRecursive(join(path, entry));
    }
    rmSync(path, { recursive: true });
  } else {
    rmSync(path);
  }
}

/**
 * Remove development artifacts from the packed app
 */
async function afterPack(context) {
  const { appDir } = context;

  console.log('[afterPack] Starting production hardening...');

  // Patterns to remove
  const patternsToRemove = [
    // Source maps
    /\.\.map$/,
    // Development config files
    /\.eslintignore$/,
    /\.eslintrc$/i,
    /eslint\.config\./,
    /vite\.config\./,
    /vitest\./,
    // Test files
    /\.spec\./,
    /\.test\./,
    /__tests__/,
    /node_modules\/[^/]*\/test\//i,
    // Documentation and non-production files
    /\.md$/,
    /\.gitignore$/,
    /\.git/,
    // Development tools
    /\.vscode/,
    /\.idea/,
    // Package lock files
    /package-lock\.json$/,
    /yarn\.lock$/,
    /pnpm-lock$/,
    // Editor configs
    /\.editorconfig$/,
  ];

  // Find and remove unwanted files
  function removeUnwantedFiles(dir) {
    if (!existsSync(dir)) return;

    const entries = readdirSync(dir);

    for (const entry of entries) {
      const fullPath = join(dir, entry);
      const relativePath = fullPath.replace(appDir, '');

      // Check if file matches patterns to remove
      for (const pattern of patternsToRemove) {
        if (pattern.test(entry) || pattern.test(relativePath)) {
          console.log(`[afterPack] Removing: ${relativePath}`);
          deleteRecursive(fullPath);
          break;
        }
      }

      // Recurse into directories
      if (statSync(fullPath).isDirectory()) {
        removeUnwantedFiles(fullPath);
      }
    }
  }

  // Clean up from app directory
  removeUnwantedFiles(appDir);

  // Remove source maps from the app.asar if unpacked
  const appPath = join(appDir, 'app.asar.unpacked');
  if (existsSync(appPath)) {
    removeUnwantedFiles(appPath);
  }

  // Remove any remaining source maps
  const appUnpackDir = join(appDir, 'resources');
  if (existsSync(appUnpackDir)) {
    removeUnwantedFiles(appUnpackDir);
  }

  console.log('[afterPack] Production hardening complete.');
}

export default afterPack;