/**
 * @fileoverview Electron main process entry point for nextCut.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain } from 'electron';
import { initDatabase, createRepositories } from './db/database.js';
import { registerIpcHandlers } from './ipc/handlers.js';
import { registerLicensingIpcHandlers, startHeartbeatScheduler } from './licensing/service.js';
import { createFullBackup, restoreFullBackup } from './services/backup-service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = !app.isPackaged;

/** @type {import('better-sqlite3').Database | null} */
let dbInstance = null;
/** @type {ReturnType<typeof createRepositories> | null} */
let reposInstance = null;
/** @type {string} */
let activeDbPath = '';
/** @type {string} */
let activePatternsDir = '';

/**
 * Validates that a file is a readable SQLite 3 database and replaces the active DB safely.
 * @param {string} srcPath
 */
function restoreDatabaseFromFile(srcPath) {
  const fd = fs.openSync(srcPath, 'r');
  try {
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    if (header.toString('utf8') !== 'SQLite format 3\0') {
      throw new Error('Selected file is not a valid SQLite 3 database.');
    }
  } finally {
    fs.closeSync(fd);
  }

  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }

  if (fs.existsSync(activeDbPath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(activeDbPath, `${activeDbPath}.pre-restore.${stamp}.bak`);
  }

  fs.copyFileSync(srcPath, activeDbPath);
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(`${activeDbPath}${suffix}`)) {
      fs.rmSync(`${activeDbPath}${suffix}`, { force: true });
    }
  }

  dbInstance = initDatabase(activeDbPath);
  reposInstance = createRepositories(dbInstance, activeDbPath, activePatternsDir);
}

/**
 * Creates the main application window with strict security defaults.
 * @returns {BrowserWindow}
 */
function createMainWindow() {
  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#030712',
    title: 'nextCut — Precision Automotive Film Cutting Software',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev && process.env.NEXTCUT_LOAD_DIST === '1') {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  } else if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  return mainWindow;
}

app.whenReady().then(() => {
  activeDbPath = path.join(app.getPath('userData'), 'data', 'nextcut.db');
  activePatternsDir = path.join(app.getPath('userData'), 'patterns');
  fs.mkdirSync(activePatternsDir, { recursive: true });
  dbInstance = initDatabase(activeDbPath);
  reposInstance = createRepositories(dbInstance, activeDbPath, activePatternsDir);

  registerIpcHandlers({
    getRepos: () => reposInstance,
    getPatternsDir: () => activePatternsDir,
    restoreDatabaseFromFile,
    createFullAppBackup: (destPath) =>
      createFullBackup({ db: dbInstance, patternsDir: activePatternsDir, destPath }),
    restoreFullAppBackup: (srcPath) =>
      restoreFullBackup({
        srcPath,
        activeDbPath,
        patternsDir: activePatternsDir,
        closeDb: () => {
          if (dbInstance) {
            dbInstance.close();
            dbInstance = null;
          }
        },
        reopenDb: () => {
          dbInstance = initDatabase(activeDbPath);
          reposInstance = createRepositories(dbInstance, activeDbPath, activePatternsDir);
        },
      }),
  });

  // Register licensing IPC handlers and start heartbeat scheduler
  registerLicensingIpcHandlers(ipcMain, reposInstance.licensing);
  startHeartbeatScheduler(reposInstance.licensing);

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});


// Cleanup on app quit
app.on('before-quit', () => {
  if (global.__nextCutHeartbeatTimer) {
    clearInterval(global.__nextCutHeartbeatTimer);
    global.__nextCutHeartbeatTimer = null;
  }
});

app.on('window-all-closed', () => {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
