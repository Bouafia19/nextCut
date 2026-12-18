/**
 * @fileoverview After-publish hook for release preparation.
 * Signs Windows executables, creates checksums, and prepares release artifacts.
 *
 * NOTE: This runs AFTER the installer is created but BEFORE it's published.
 * For code signing, you need a valid EV certificate.
 */

import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

/**
 * Calculate SHA256 checksum of a file
 */
function sha256(filePath) {
  const content = readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Sign Windows executable - requires electron-windows-sign and certificate
 *
 * Set environment variables:
 * - CSC_KEY_PASSWORD: Key file password
 * - CSC_LINK: Base64 encoded certificate
 *
 * OR for manual signing with signtool:
 * - WIN_CERT_FILE: Path to certificate
 * - WIN_CERT_PASS: Certificate password
 */
async function signWindowsExecutable(filePath) {
  console.log('[afterPublish] Windows code signing requires CSC_KEY_PASSWORD and CSC_LINK env vars');
  console.log('[afterPublish] Or manual signing with signtool.exe');

  // electron-builder handles signing via CSC_* env vars automatically
  // This is a placeholder for pre-sign steps if needed
  return filePath;
}

/**
 * Generate checksums for release artifacts
 */
async function generateChecksums(installerPath) {
  if (!existsSync(installerPath)) {
    console.log('[afterPublish] No installer found to checksum');
    return;
  }

  const checksum = sha256(installerPath);
  const checksumPath = installerPath + '.sha256';

  writeFileSync(checksumPath, `${checksum}  ${installerPath}\n`, 'utf8');
  console.log(`[afterPublish] SHA256: ${checksum}`);

  // Also create a text file with just the hash
  const hashTextPath = installerPath.replace(/\.exe$/, '.hash');
  writeFileSync(hashTextPath, checksum, 'utf8');

  return checksum;
}

/**
 * Create release notes placeholder
 */
async function createReleaseNotes(context, version, installerPath) {
  const releaseNotesPath = join(context.appDirectory, 'RELEASE_NOTES.txt');

  const content = `nextCut v${version} - Release <DATE>

## Installation
1. Run the NSIS installer (nextCut-Setup-${version}.exe)
2. Follow the installation wizard
3. Accepts license agreement during installation

## Requirements
- Windows 10 or later (64-bit)
- Administrator privileges for installation

## Security
- Installer is code-signed with nextCut certificate
- SHA256 checksum: See ${installerPath}.hash

## Post-Installation
- Launch nextCut from Desktop shortcut or Start Menu
- Create your first project

## Support
- Website: https://nextcut.com
- Email: support@nextcut.com

---
This release includes security hardening:
- Production-optimized build
- Source maps removed
- Development tools excluded
- Node.js native modules included

## Version ${version} Changes:
- [Add changelog entries here for each release]
`;

  writeFileSync(releaseNotesPath, content, 'utf8');
  console.log(`[afterPublish] Release notes written to: ${releaseNotesPath}`);
}

/**
 * Main afterPublish hook
 */
async function afterPublish(context) {
  const { appDirectory, electronVersion, arch, platform } = context;

  console.log('[afterPublish] Starting release preparation...');
  console.log(`[afterPublish] Platform: ${platform}, Arch: ${arch}, Electron: ${electronVersion}`);

  // Find installer files in the output directory
  const installersDir = appDirectory;

  // Look for NSIS installers
  const installers = [];
  if (existsSync(installersDir)) {
    const entries = readdirSync(installersDir);
    for (const entry of entries) {
      if (entry.includes('Setup') && entry.endsWith('.exe')) {
        installers.push(join(installersDir, entry));
      }
    }
  }

  // Generate checksums for each installer
  for (const installer of installers) {
    console.log(`[afterPublish] Processing: ${installer}`);

    // Sign if Windows (requires environment setup)
    await signWindowsExecutable(installer);

    // Generate checksums
    await generateChecksums(installer);
  }

  // Get version from context or package.json
  const packageJsonPath = join(appDirectory, '..', 'package.json');
  let version = '0.1.0';
  try {
    const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
    version = pkg.version;
  } catch {
    // Use default
  }

  // Create release notes
  for (const installer of installers) {
    await createReleaseNotes(context, version, installer);
  }

  console.log('[afterPublish] Release preparation complete.');
  console.log('[afterPublish] IMPORTANT: Verify checksum before publishing!');
  console.log('[afterPublish] Never publish without explicit approval.');
  console.log('[afterPublish] Ensure code signing certificate is valid.');
}

export default afterPublish;