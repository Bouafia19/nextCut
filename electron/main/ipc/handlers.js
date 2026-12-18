/**
 * @fileoverview Validated Electron IPC handler registrations.
 */
import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, ipcMain, nativeTheme } from 'electron';
import {
  IPC_CHANNELS,
  assertNonEmptyString,
  assertOptionalString,
  assertPositiveInt,
  validateCalibrationPayload,
  validateComponentPayload,
  validateCreateProjectPayload,
  validateGenerationPayload,
  validateManufacturerPayload,
  validateMaterialListPayload,
  validateMaterialPayload,
  validateNestingJobPayload,
  validateConsumeMaterialPayload,
  validatePlotterProfilePayload,
  validatePreparedJobPayload,
  validateProjectListPayload,
  validateSettingPayload,
  validateUpdateProjectPayload,
  validateVehicleModelPayload,
} from '../../../shared/ipc-channels.js';
import { storePatternFile, sanitizeAndParseSvg } from '../services/pattern-service.js';
import { PlotterManager } from '../plotter/plotter-manager.js';

const plotterManager = new PlotterManager();

/**
 * Registers all main-process IPC handlers with runtime input validation.
 * @param {{
 *   getRepos: () => ReturnType<import('../db/database.js').createRepositories>,
 *   getPatternsDir: () => string,
 *   restoreDatabaseFromFile: (srcPath: string) => void,
 * }} ctx
 */
export function registerIpcHandlers(ctx) {
  const {
    getRepos,
    getPatternsDir,
    restoreDatabaseFromFile,
    createFullAppBackup,
    restoreFullAppBackup,
  } = ctx;

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => ({
    name: 'nextCut',
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron,
    systemDark: nativeTheme.shouldUseDarkColors,
  }));

  ipcMain.handle(IPC_CHANNELS.DASHBOARD_GET_SUMMARY, () => {
    return getRepos().dashboard.getSummary();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_ALL, () => {
    return getRepos().settings.getAll();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, (_event, payload) => {
    const { key, value } = validateSettingPayload(payload);
    return getRepos().settings.set(key, value);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_LIST, (_event, payload) => {
    const filters = validateProjectListPayload(payload);
    return getRepos().projects.list(filters);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_GET, (_event, id) => {
    const validId = assertPositiveInt(id, 'projectId');
    return getRepos().projects.getById(validId);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_CREATE, (_event, payload) => {
    const validated = validateCreateProjectPayload(payload);
    return getRepos().projects.create(validated);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_UPDATE, (_event, payload) => {
    const { id, updates } = validateUpdateProjectPayload(payload);
    return getRepos().projects.update(id, updates);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_ARCHIVE, (_event, id) => {
    const validId = assertPositiveInt(id, 'projectId');
    return getRepos().projects.archive(validId);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_RESTORE, (_event, id) => {
    const validId = assertPositiveInt(id, 'projectId');
    return getRepos().projects.restore(validId);
  });

  ipcMain.handle(IPC_CHANNELS.PROJECTS_DELETE, (_event, id) => {
    const validId = assertPositiveInt(id, 'projectId');
    return getRepos().projects.remove(validId);
  });

  ipcMain.handle(IPC_CHANNELS.MATERIALS_LIST, (_event, payload) => {
    const filters = validateMaterialListPayload(payload);
    return getRepos().materials.list(filters);
  });

  ipcMain.handle(IPC_CHANNELS.MATERIALS_CREATE, (_event, payload) => {
    const validated = validateMaterialPayload(payload, false);
    return getRepos().materials.create(validated);
  });

  ipcMain.handle(IPC_CHANNELS.MATERIALS_UPDATE, (_event, payload) => {
    const validated = validateMaterialPayload(payload, true);
    return getRepos().materials.update(validated.id, validated);
  });

  ipcMain.handle(IPC_CHANNELS.MATERIALS_DELETE, (_event, id) => {
    const validId = assertPositiveInt(id, 'materialId');
    return getRepos().materials.remove(validId);
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_GET_DB_INFO, () => {
    return getRepos().system.getDbInfo();
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_BACKUP_DB, async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Backup nextCut Database',
      defaultPath: `nextcut-backup-${stamp}.db`,
      filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    await getRepos().system.backupTo(filePath);
    return { canceled: false, filePath };
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_RESTORE_DB, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Restore nextCut Database',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite'] }],
    });
    if (canceled || !filePaths.length) return { canceled: true };
    restoreDatabaseFromFile(filePaths[0]);
    return { canceled: false, filePath: filePaths[0] };
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_BACKUP_FULL, async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Complete Application Backup (Database + Pattern Files)',
      defaultPath: `nextcut-full-backup-${stamp}.ncbak`,
      filters: [{ name: 'nextCut Full Backup', extensions: ['ncbak'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    const res = await createFullAppBackup(filePath);
    return { canceled: false, ...res };
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_RESTORE_FULL, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Restore Complete Application Backup',
      properties: ['openFile'],
      filters: [{ name: 'nextCut Full Backup', extensions: ['ncbak'] }],
    });
    if (canceled || !filePaths.length) return { canceled: true };
    const res = restoreFullAppBackup(filePaths[0]);
    return { canceled: false, filePath: filePaths[0], ...res };
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_EXPORT_SETTINGS, async () => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export nextCut Settings',
      defaultPath: 'nextcut-settings.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    const settings = getRepos().settings.getAll();
    fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf8');
    return { canceled: false, filePath };
  });

  // Licensing handlers registered via registerLicensingIpcHandlers in index.js

  // --- Manufacturers ---
  ipcMain.handle(IPC_CHANNELS.MFG_LIST, (_e, opts) => getRepos().manufacturers.list(opts || {}));
  ipcMain.handle(IPC_CHANNELS.MFG_CREATE, (_e, p) =>
    getRepos().manufacturers.create(validateManufacturerPayload(p, false))
  );
  ipcMain.handle(IPC_CHANNELS.MFG_UPDATE, (_e, p) => {
    const v = validateManufacturerPayload(p, true);
    return getRepos().manufacturers.update(v.id, v);
  });
  ipcMain.handle(IPC_CHANNELS.MFG_DELETE, (_e, id) =>
    getRepos().manufacturers.remove(assertPositiveInt(id, 'manufacturerId'))
  );

  // --- Vehicle Models ---
  ipcMain.handle(IPC_CHANNELS.MODEL_LIST, (_e, opts) => getRepos().models.list(opts || {}));
  ipcMain.handle(IPC_CHANNELS.MODEL_CREATE, (_e, p) =>
    getRepos().models.create(validateVehicleModelPayload(p, false))
  );
  ipcMain.handle(IPC_CHANNELS.MODEL_UPDATE, (_e, p) => {
    const v = validateVehicleModelPayload(p, true);
    return getRepos().models.update(v.id, v);
  });
  ipcMain.handle(IPC_CHANNELS.MODEL_DELETE, (_e, id) =>
    getRepos().models.remove(assertPositiveInt(id, 'modelId'))
  );

  // --- Vehicle Generations ---
  ipcMain.handle(IPC_CHANNELS.GEN_LIST, (_e, opts) => getRepos().generations.list(opts || {}));
  ipcMain.handle(IPC_CHANNELS.GEN_CREATE, (_e, p) =>
    getRepos().generations.create(validateGenerationPayload(p, false))
  );
  ipcMain.handle(IPC_CHANNELS.GEN_UPDATE, (_e, p) => {
    const v = validateGenerationPayload(p, true);
    return getRepos().generations.update(v.id, v);
  });
  ipcMain.handle(IPC_CHANNELS.GEN_DELETE, (_e, id) =>
    getRepos().generations.remove(assertPositiveInt(id, 'generationId'))
  );

  // --- Vehicle Components ---
  ipcMain.handle(IPC_CHANNELS.COMP_LIST, (_e, opts) => getRepos().components.list(opts || {}));
  ipcMain.handle(IPC_CHANNELS.COMP_CREATE, (_e, p) =>
    getRepos().components.create(validateComponentPayload(p))
  );
  ipcMain.handle(IPC_CHANNELS.COMP_DELETE, (_e, id) =>
    getRepos().components.remove(assertPositiveInt(id, 'componentId'))
  );

  // --- Patterns, Versioning, & Calibration ---
  ipcMain.handle(IPC_CHANNELS.PATTERN_LIST, (_e, opts) => getRepos().patterns.list(opts || {}));
  ipcMain.handle(IPC_CHANNELS.PATTERN_GET, (_e, id) =>
    getRepos().patterns.getById(assertPositiveInt(id, 'patternId'))
  );

  ipcMain.handle(IPC_CHANNELS.PATTERN_IMPORT_DIALOG, async (_e, payload) => {
    if (!payload || typeof payload !== 'object') {
      throw new TypeError('Import metadata payload is required');
    }
    const category = String(payload.category || 'ppf');
    if (!['ppf', 'tint'].includes(category)) {
      throw new RangeError(`Invalid pattern category: ${category}`);
    }
    const generationId = payload.generationId ? assertPositiveInt(payload.generationId, 'generationId') : null;
    const componentId = payload.componentId ? assertPositiveInt(payload.componentId, 'componentId') : null;
    const notes = assertOptionalString(payload.notes, 'notes', 1000);
    const customName = payload.name ? assertNonEmptyString(payload.name, 'name', 160) : null;

    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Import Vehicle Pattern Files (SVG / ASCII DXF)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Vector Patterns', extensions: ['svg', 'dxf'] }],
    });
    if (canceled || !filePaths.length) return { canceled: true, imported: [], errors: [], duplicates: [] };

    const imported = [];
    const duplicates = [];
    const errors = [];
    const repos = getRepos();
    const patternsDir = getPatternsDir();

    for (const filePath of filePaths) {
      const baseName = path.basename(filePath);
      try {
        const buffer = fs.readFileSync(filePath);
        const storedFile = storePatternFile({
          patternsDir,
          originalFilename: baseName,
          buffer,
        });

        const existingDup = repos.patterns.findByChecksum(storedFile.checksum);
        if (existingDup && !payload.allowDuplicates) {
          duplicates.push({
            filename: baseName,
            existingPatternName: existingDup.pattern_name,
            existingVersion: existingDup.version_number,
          });
          fs.rmSync(storedFile.storedPath, { force: true });
          continue;
        }

        const patternName =
          filePaths.length === 1 && customName
            ? customName
            : baseName.replace(/\.[^.]+$/, '');

        const created = repos.patterns.importPattern({
          generationId,
          componentId,
          name: patternName,
          category,
          notes,
          storedFile,
        });
        imported.push(created);
      } catch (err) {
        errors.push({
          filename: baseName,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { canceled: false, imported, duplicates, errors };
  });

  ipcMain.handle(IPC_CHANNELS.PATTERN_IMPORT_VERSION_DIALOG, async (_e, payload) => {
    if (!payload || typeof payload !== 'object') {
      throw new TypeError('Version import payload is required');
    }
    const patternId = assertPositiveInt(payload.patternId, 'patternId');
    const notes = assertOptionalString(payload.notes, 'notes', 1000);

    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Import New Pattern Version (SVG / ASCII DXF)',
      properties: ['openFile'],
      filters: [{ name: 'Vector Patterns', extensions: ['svg', 'dxf'] }],
    });
    if (canceled || !filePaths.length) return { canceled: true };

    const filePath = filePaths[0];
    const buffer = fs.readFileSync(filePath);
    const storedFile = storePatternFile({
      patternsDir: getPatternsDir(),
      originalFilename: path.basename(filePath),
      buffer,
    });
    const updated = getRepos().patterns.importNewVersion({ patternId, notes, storedFile });
    return { canceled: false, pattern: updated };
  });

  ipcMain.handle(IPC_CHANNELS.PATTERN_ACTIVATE_VERSION, (_e, payload) => {
    const patternId = assertPositiveInt(payload?.patternId, 'patternId');
    const versionId = assertPositiveInt(payload?.versionId, 'versionId');
    return getRepos().patterns.activateVersion({ patternId, versionId });
  });

  ipcMain.handle(IPC_CHANNELS.PATTERN_CALIBRATE, (_e, payload) => {
    const validated = validateCalibrationPayload(payload);
    return getRepos().patterns.calibrate(validated);
  });

  ipcMain.handle(IPC_CHANNELS.PATTERN_RESET_CALIBRATION, (_e, id) =>
    getRepos().patterns.resetCalibration(assertPositiveInt(id, 'patternId'))
  );

  ipcMain.handle(IPC_CHANNELS.PATTERN_DELETE, (_e, id) =>
    getRepos().patterns.remove(assertPositiveInt(id, 'patternId'))
  );

  // --- Vector Editor SVG Import/Export ---
  ipcMain.handle(IPC_CHANNELS.EDITOR_IMPORT_SVG_DIALOG, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Import SVG into Design',
      properties: ['openFile'],
      filters: [{ name: 'SVG Vector Graphics', extensions: ['svg'] }],
    });
    if (canceled || !filePaths.length) return { canceled: true };
    const raw = fs.readFileSync(filePaths[0], 'utf8');
    const parsed = sanitizeAndParseSvg(raw);
    return {
      canceled: false,
      filename: path.basename(filePaths[0]),
      ...parsed,
    };
  });

  ipcMain.handle(IPC_CHANNELS.EDITOR_EXPORT_SVG_DIALOG, async (_e, payload) => {
    const svgContent = assertNonEmptyString(payload?.svgContent, 'svgContent', 5_000_000);
    const defaultName = assertOptionalString(payload?.defaultName, 'defaultName', 120) || 'design.svg';
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Design as SVG',
      defaultPath: defaultName.endsWith('.svg') ? defaultName : `${defaultName}.svg`,
      filters: [{ name: 'SVG Vector Graphics', extensions: ['svg'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, svgContent, 'utf8');
    return { canceled: false, filePath };
  });

  // --- Cutting Preparation Jobs ---
  ipcMain.handle(IPC_CHANNELS.CUTTING_JOB_LIST, (_e, projectId) =>
    getRepos().preparedJobs.list(projectId ? assertPositiveInt(projectId, 'projectId') : null)
  );
  ipcMain.handle(IPC_CHANNELS.CUTTING_JOB_GET, (_e, id) =>
    getRepos().preparedJobs.getById(assertPositiveInt(id, 'jobId'))
  );
  ipcMain.handle(IPC_CHANNELS.CUTTING_JOB_SAVE, (_e, payload) =>
    getRepos().preparedJobs.save(validatePreparedJobPayload(payload))
  );
  ipcMain.handle(IPC_CHANNELS.CUTTING_JOB_DELETE, (_e, id) =>
    getRepos().preparedJobs.remove(assertPositiveInt(id, 'jobId'))
  );
  ipcMain.handle(IPC_CHANNELS.CUTTING_JOB_EXPORT_JSON, async (_e, payload) => {
    const jobJson = assertNonEmptyString(payload?.jobJson, 'jobJson', 5_000_000);
    const defaultName = assertOptionalString(payload?.defaultName, 'defaultName', 120) || 'cutting-job.json';
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Cutting Job (JSON)',
      defaultPath: defaultName.endsWith('.json') ? defaultName : `${defaultName}.json`,
      filters: [{ name: 'JSON Cutting Job', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, jobJson, 'utf8');
    return { canceled: false, filePath };
  });
  ipcMain.handle(IPC_CHANNELS.CUTTING_JOB_EXPORT_SVG, async (_e, payload) => {
    const svgContent = assertNonEmptyString(payload?.svgContent, 'svgContent', 5_000_000);
    const defaultName = assertOptionalString(payload?.defaultName, 'defaultName', 120) || 'cutting-paths.svg';
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Cutting Paths (SVG)',
      defaultPath: defaultName.endsWith('.svg') ? defaultName : `${defaultName}.svg`,
      filters: [{ name: 'SVG Vector Graphics', extensions: ['svg'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, svgContent, 'utf8');
    return { canceled: false, filePath };
  });

  // --- Nesting Jobs ---
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_LIST, () => getRepos().nestingJobs.list());
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_GET, (_e, id) =>
    getRepos().nestingJobs.getById(assertPositiveInt(id, 'nestingJobId'))
  );
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_SAVE, (_e, payload) =>
    getRepos().nestingJobs.save(validateNestingJobPayload(payload))
  );
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_UPDATE, (_e, payload) => {
    const id = assertPositiveInt(payload?.id, 'nestingJobId');
    const validated = validateNestingJobPayload(payload);
    return getRepos().nestingJobs.update(id, validated);
  });
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_DUPLICATE, (_e, payload) => {
    const id = assertPositiveInt(payload?.id, 'nestingJobId');
    const name = assertOptionalString(payload?.name, 'name', 160) || null;
    return getRepos().nestingJobs.duplicate(id, name);
  });
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_DELETE, (_e, id) =>
    getRepos().nestingJobs.remove(assertPositiveInt(id, 'nestingJobId'))
  );
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_CONSUME_MATERIAL, (_e, payload) =>
    getRepos().nestingJobs.consumeMaterial(validateConsumeMaterialPayload(payload))
  );
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_EXPORT_JSON, async (_e, payload) => {
    const jobJson = assertNonEmptyString(payload?.jobJson, 'jobJson', 10_000_000);
    const defaultName = assertOptionalString(payload?.defaultName, 'defaultName', 120) || 'nesting-job.json';
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Nesting Job (JSON)',
      defaultPath: defaultName.endsWith('.json') ? defaultName : `${defaultName}.json`,
      filters: [{ name: 'JSON Nesting Job', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, jobJson, 'utf8');
    return { canceled: false, filePath };
  });
  ipcMain.handle(IPC_CHANNELS.NESTING_JOB_EXPORT_SVG, async (_e, payload) => {
    const svgContent = assertNonEmptyString(payload?.svgContent, 'svgContent', 10_000_000);
    const defaultName = assertOptionalString(payload?.defaultName, 'defaultName', 120) || 'nesting-layout.svg';
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Nesting Layout (SVG)',
      defaultPath: defaultName.endsWith('.svg') ? defaultName : `${defaultName}.svg`,
      filters: [{ name: 'SVG Vector Graphics', extensions: ['svg'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, svgContent, 'utf8');
    return { canceled: false, filePath };
  });

  // --- Plotter Integration (Phase 8) ---
  ipcMain.handle(IPC_CHANNELS.PLOTTER_DISCOVER, () => plotterManager.discover());
  ipcMain.handle(IPC_CHANNELS.PLOTTER_PROFILE_LIST, () => getRepos().plotters.listProfiles());
  ipcMain.handle(IPC_CHANNELS.PLOTTER_PROFILE_CREATE, (_e, payload) =>
    getRepos().plotters.createProfile(validatePlotterProfilePayload(payload))
  );
  ipcMain.handle(IPC_CHANNELS.PLOTTER_PROFILE_UPDATE, (_e, payload) => {
    const id = assertPositiveInt(payload?.id, 'profileId');
    return getRepos().plotters.updateProfile(id, validatePlotterProfilePayload(payload));
  });
  ipcMain.handle(IPC_CHANNELS.PLOTTER_PROFILE_DELETE, (_e, id) =>
    getRepos().plotters.deleteProfile(assertPositiveInt(id, 'profileId'))
  );
  ipcMain.handle(IPC_CHANNELS.PLOTTER_PROFILE_SET_DEFAULT, (_e, id) =>
    getRepos().plotters.setDefaultProfile(assertPositiveInt(id, 'profileId'))
  );

  ipcMain.handle(IPC_CHANNELS.PLOTTER_CONNECT, async (_e, id) => {
    const profileRow = getRepos().plotters.getProfile(assertPositiveInt(id, 'profileId'));
    if (!profileRow) throw new Error('Plotter profile not found.');
    const res = await plotterManager.connect(profileRow);
    getRepos().plotters.logConnection(profileRow.id, 'connected', res);
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.PLOTTER_DISCONNECT, async (_e, id) => {
    const pid = assertPositiveInt(id, 'profileId');
    const res = await plotterManager.disconnect(pid);
    getRepos().plotters.logConnection(pid, 'disconnected', {});
    return res;
  });
  ipcMain.handle(IPC_CHANNELS.PLOTTER_STATUS, (_e, id) => {
    const profileRow = getRepos().plotters.getProfile(assertPositiveInt(id, 'profileId'));
    if (!profileRow) throw new Error('Plotter profile not found.');
    return plotterManager.getStatus(profileRow);
  });

  ipcMain.handle(IPC_CHANNELS.PLOTTER_GENERATE_COMMANDS, (_e, payload) => {
    const profileRow = getRepos().plotters.getProfile(assertPositiveInt(payload?.profileId, 'profileId'));
    if (!profileRow) throw new Error('Plotter profile not found.');
    const paths = Array.isArray(payload?.paths) ? payload.paths : [];
    const jobParams = payload?.jobParams && typeof payload.jobParams === 'object' ? payload.jobParams : {};
    return plotterManager.generateCommands({ paths, profileRow, jobParams });
  });

  ipcMain.handle(IPC_CHANNELS.PLOTTER_TEST_MOVE, async (_e, payload) => {
    const profileRow = getRepos().plotters.getProfile(assertPositiveInt(payload?.profileId, 'profileId'));
    if (!profileRow) throw new Error('Plotter profile not found.');
    return plotterManager.sendSafeTestMove({
      profileRow,
      widthMm: Number(payload?.widthMm) || 100,
      heightMm: Number(payload?.heightMm) || 100,
    });
  });

  ipcMain.handle(IPC_CHANNELS.PLOTTER_SEND_JOB, async (_e, payload) => {
    const profileRow = getRepos().plotters.getProfile(assertPositiveInt(payload?.profileId, 'profileId'));
    if (!profileRow) throw new Error('Plotter profile not found.');
    const commandText = assertNonEmptyString(payload?.commandText, 'commandText', 10_000_000);
    const executionToken = assertNonEmptyString(payload?.executionToken, 'executionToken', 120);
    const jobName = assertOptionalString(payload?.jobName, 'jobName', 160) || 'Plotter Job';
    const nestingJobId = payload?.nestingJobId ? assertPositiveInt(payload.nestingJobId, 'nestingJobId') : null;
    const isSimulated = profileRow.connection_type === 'sim';

    const dbJob = getRepos().plotters.createJob({
      plotter_profile_id: profileRow.id,
      nesting_job_id: nestingJobId,
      job_name: jobName,
      protocol: profileRow.protocol,
      execution_token: executionToken,
      status: 'running',
      transmission_state: 'queued',
      estimated_length_mm: Number(payload?.estimatedLengthMm) || 0,
      is_simulated: isSimulated,
      machine_commands: commandText,
    });

    const result = await plotterManager.sendJob({
      profileRow,
      commandText,
      executionToken,
    });

    const finalStatus =
      result.transmissionState === 'completed'
        ? 'completed'
        : result.transmissionState === 'cancelled'
          ? 'cancelled'
          : result.transmissionState === 'failed'
            ? 'failed'
            : 'running';

    const updated = getRepos().plotters.updateJobState(dbJob.id, {
      status: finalStatus,
      transmission_state: result.transmissionState,
      progress_percent: result.progressPercent ?? 0,
      error_message: (result.errors || []).join('; '),
      simulation_log_json: JSON.stringify(result.movementHistory || []),
    });

    return { job: updated, result };
  });

  ipcMain.handle(IPC_CHANNELS.PLOTTER_PAUSE_JOB, (_e, id) =>
    plotterManager.pause(assertPositiveInt(id, 'profileId'))
  );
  ipcMain.handle(IPC_CHANNELS.PLOTTER_RESUME_JOB, (_e, id) =>
    plotterManager.resume(assertPositiveInt(id, 'profileId'))
  );
  ipcMain.handle(IPC_CHANNELS.PLOTTER_CANCEL_JOB, (_e, id) =>
    plotterManager.cancel(assertPositiveInt(id, 'profileId'))
  );
  ipcMain.handle(IPC_CHANNELS.PLOTTER_EMERGENCY_STOP, (_e, id) =>
    plotterManager.emergencyStop(assertPositiveInt(id, 'profileId'))
  );
  ipcMain.handle(IPC_CHANNELS.PLOTTER_JOB_LIST, () => getRepos().plotters.listJobs());

  ipcMain.handle(IPC_CHANNELS.PLOTTER_EXPORT_PROTOCOL, async (_e, payload) => {
    const commandText = assertNonEmptyString(payload?.commandText, 'commandText', 10_000_000);
    const ext = payload?.protocol === 'dmpl' ? 'dmpl' : 'hpgl';
    const defaultName = assertOptionalString(payload?.defaultName, 'defaultName', 120) || `cut-job.${ext}`;
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: `Export Plotter Commands (${ext.toUpperCase()})`,
      defaultPath: defaultName.endsWith(`.${ext}`) ? defaultName : `${defaultName}.${ext}`,
      filters: [{ name: `${ext.toUpperCase()} Plotter File`, extensions: [ext, 'plt', 'txt'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, commandText, 'utf8');
    return { canceled: false, filePath };
  });
}
