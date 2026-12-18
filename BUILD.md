# nextCut Build Documentation

## Overview

nextCut is an Electron/Vue 3 desktop application for precision automotive film cutting. This document covers building, packaging, and distribution.

## Prerequisites

### Development
- Node.js 20.x or later
- npm 10.x or later
- Windows 10/11 for native Windows builds (or Linux with wine for cross-compilation)

### Production Packaging
- electron-builder 24.x
- For Windows builds:
  - Wine (for Linux cross-compilation)
  - OR GitHub Actions with Windows runner
  - Code signing certificate (optional for unsigned builds)

## Build Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Development mode (Vite HMR + Electron) |
| `npm run build` | Build Vue app only |
| `npm run lint` | Run ESLint |
| `npm run lint:fix` | Auto-fix ESLint issues |
| `npm run test` | Run all tests |
| `npm run package` | Package for current platform |
| `npm run package:win` | Package for Windows (cross-compile) |
| `npm run build:prod` | Full production build |

## Development Build

```bash
npm install
npm run dev
```

The app will be available at `http://localhost:5173` and Electron will auto-restart on code changes.

## Production Build

### Linux/macOS (Native)

```bash
npm run build:prod
```

Output: `dist/nextCut-<version>.deb` (Linux) or `dist/nextCut-<version>.dmg` (macOS)

### Windows (Cross Compilation from Linux)

```bash
npm install -g wine
npm run package:win
```

Output: `dist/nextCut Setup <version>.exe`

### Windows (Native Build)

On Windows PowerShell:

```powershell
npm run package:win
```

## Build Configuration

Build settings are defined in `electron-builder.js` and `package.json`:

- `appId`: `com.nextcut.nextcut`
- `productName`: `nextCut`
- `win.target`: NSIS installer for x64
- `nsis.oneClick`: false (wizard mode)

## Production Hardening

The build process automatically:

1. **Removes development artifacts**:
   - Source maps (`.map` files)
   - ESLint/Vite configs
   - Test files
   - Documentation files

2. **Includes required native modules**:
   - better-sqlite3 node binary
   - node-pre-gyp binaries

3. **Applies asar packing**:
   - Archives all app code
   - Unpacks only necessary native binaries

## Security Considerations

### What's Included in Build
- ✅ Vue app bundle
- ✅ SQLite database (WAL mode)
- ✅ better-sqlite3 native module
- ✅ All JavaScript source
- ✅ Icons and assets

### What's Excluded from Build
- ❌ `.map` files (source maps)
- ❌ Test files (`*.test.js`, `*.spec.js`)
- ❌ Documentation (`*.md`)
- ❌ ESLint/Vite configs
- ❌ `.git` directory
- ❌ `node_modules` dev dependencies
- ❌ Private keys
- ❌ Developer credentials

## Environment Variables

| Variable | Purpose | Required |
|----------|---------|----------|
| CSC_KEY_PASSWORD | Code signing key password | No |
| CSC_LINK | Base64 encoded code signing certificate | No |
| WIN_CERT_FILE | Manual signing certificate path | No |
| WIN_CERT_PASS | Certificate password | No |

## Output Directory Structure

```
dist/
├── nextCut-<version>.exe          # Windows NSIS installer
├── nextCut-<version>.exe.sha256   # SHA256 checksum
├── nextCut-<version>.hash         # Plain text checksum
├── nextCut-<version>.dmg          # macOS app bundle
├── nextCut-<version>.deb          # Linux package
├── win-unpacked/                  # Unpacked Windows files (for testing)
│   └── resources/
└── mac/unpacked/                  # Unpacked macOS files
```

## Troubleshooting

### "Error: Cannot find module 'better-sqlite3'"
```bash
npm rebuild better-sqlite3
```

### Windows build fails on Linux
```bash
# Install wine
sudo apt-get install wine

# Verify electron-builder Windows support
npx electron-builder --win --mac
```

### Code signing fails
Ensure you have:
1. Valid code signing certificate
2. CSC_KEY_PASSWORD environment variable
3. CSC_LINK contains base64-encoded certificate

## Testing Builds Locally

### Inspect App Content
```bash
# Use 7-Zip or similar to open the EXE as archive
7z x "dist/nextCut Setup <version>.exe"

# Or extract asar bundle
npx asar extract dist/win-unpacked/resources/app.asar extracted-app
```

### Run Unpacked Build for Testing
```bash
# After packing, run the unpacked version
cd dist/win-unpacked
npm start
```

## CI/CD Integration

The project includes GitHub Actions workflow at `.github/workflows/build.yml` for automated cross-platform builds.

### Trigger a Build

```bash
# Create a test tag to trigger Windows build
git tag v0.1.0-test
git push origin v0.1.0-test
```

Or use manual dispatch in GitHub Actions UI:
1. Go to Actions → Build & Package
2. Click "Run workflow"
3. Select `workflow_dispatch` event
4. Enter version (optional)

### View Build Results

1. Monitor Actions tab for build completion
2. Download artifacts from workflow run
3. Verify installer before testing

## Next Steps

1. Test installer on clean Windows system
2. Verify installation completes successfully
3. Launch app and test core functionality
4. Run integration tests
5. Get code signing certificate (for release)
6. Test via GitHub Actions workflow