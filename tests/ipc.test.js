import { describe, it, expect } from 'vitest';
import {
  IPC_CHANNELS,
  assertPositiveInt,
  validateCreateProjectPayload,
  validateMaterialPayload,
  validateNestingJobPayload,
  validateConsumeMaterialPayload,
  validatePreparedJobPayload,
  validateProjectListPayload,
  validateSettingPayload,
  validateUpdateProjectPayload,
} from '../shared/ipc-channels.js';

describe('IPC Runtime Validators & Contracts', () => {
  it('validates settings payloads and rejects invalid values', () => {
    expect(validateSettingPayload({ key: 'theme', value: 'system' })).toEqual({
      key: 'theme',
      value: 'system',
    });
    expect(validateSettingPayload({ key: 'locale', value: 'ar' })).toEqual({
      key: 'locale',
      value: 'ar',
    });
    expect(() => validateSettingPayload({ key: 'theme', value: 'neon' })).toThrow();
    expect(() => validateSettingPayload({ key: 'bad key!', value: 'x' })).toThrow();
    expect(() => validateSettingPayload(null)).toThrow();
  });

  it('validates project create, update, list, and id payloads', () => {
    expect(
      validateCreateProjectPayload({
        name: '  Model Y Tint  ',
        description: 'Rear windows',
        customer_ref: 'C-12',
        status: 'draft',
      })
    ).toEqual({
      name: 'Model Y Tint',
      description: 'Rear windows',
      customer_ref: 'C-12',
      status: 'draft',
    });

    expect(
      validateUpdateProjectPayload({ id: 3, name: 'Renamed', status: 'ready' })
    ).toEqual({
      id: 3,
      updates: { name: 'Renamed', status: 'ready' },
    });

    expect(validateProjectListPayload({ archived: true, sortBy: 'name', sortDir: 'asc' })).toEqual({
      search: '',
      status: 'all',
      archived: true,
      sortBy: 'name',
      sortDir: 'asc',
    });

    expect(() => validateCreateProjectPayload({ name: '   ' })).toThrow();
    expect(() => validateCreateProjectPayload({ name: 'Valid', status: 'hacked' })).toThrow();
    expect(() => assertPositiveInt(-1)).toThrow();
    expect(() => assertPositiveInt('abc')).toThrow();
  });

  it('validates material payloads and rejects invalid quantities or dimensions', () => {
    const valid = validateMaterialPayload({
      name: 'SunTek PPF',
      type: 'ppf',
      roll_width_mm: 1524,
      roll_length_mm: 15000,
      remaining_length_mm: 10000,
      quantity: 2,
    });
    expect(valid.name).toBe('SunTek PPF');
    expect(valid.quantity).toBe(2);

    expect(() =>
      validateMaterialPayload({
        name: 'Bad Roll',
        type: 'ppf',
        roll_width_mm: 1524,
        roll_length_mm: 1000,
        remaining_length_mm: 2000,
        quantity: 1,
      })
    ).toThrow();

    expect(() =>
      validateMaterialPayload({
        name: 'Negative Qty',
        type: 'tint',
        roll_width_mm: 1000,
        roll_length_mm: 1000,
        quantity: -5,
      })
    ).toThrow();
  });

  it('exposes only whitelisted IPC channel constants', () => {
    const values = Object.values(IPC_CHANNELS);
    expect(values).not.toContain('shell:exec');
    expect(values).not.toContain('fs:read-arbitrary');
    expect(Object.isFrozen(IPC_CHANNELS)).toBe(true);
  });

  it('validates prepared cutting job payloads and rejects malformed inputs', () => {
    const valid = validatePreparedJobPayload({
      project_id: 2,
      name: '  Hood PPF Job  ',
      format_version: 1,
      parameters_json: '{"bladeOffsetMm":0.25}',
      job_json: '{"formatVersion":1}',
      total_cut_length_mm: 2400,
      total_travel_mm: 320,
      estimated_time_sec: 18.5,
      warning_count: 0,
      error_count: 0,
    });
    expect(valid.name).toBe('Hood PPF Job');
    expect(valid.project_id).toBe(2);

    expect(() => validatePreparedJobPayload(null)).toThrow();
    expect(() =>
      validatePreparedJobPayload({
        name: '   ',
        parameters_json: '{}',
        job_json: '{}',
      })
    ).toThrow();
    expect(() =>
      validatePreparedJobPayload({
        name: 'Bad Length',
        parameters_json: '{}',
        job_json: '{}',
        total_cut_length_mm: -10,
      })
    ).toThrow();
  });

  it('validates nesting job and consume-material payloads', () => {
    const valid = validateNestingJobPayload({
      name: '  Sedan Tint Nest  ',
      format_version: 1,
      material_id: 3,
      used_length_mm: 2100,
      utilization_percent: 68.4,
      placed_count: 5,
      unplaced_count: 0,
      job_json: '{"formatVersion":1}',
    });
    expect(valid.name).toBe('Sedan Tint Nest');
    expect(valid.material_id).toBe(3);

    expect(() => validateNestingJobPayload({ name: '', job_json: '{}' })).toThrow();
    expect(() =>
      validateNestingJobPayload({ name: 'Bad Util', utilization_percent: 150, job_json: '{}' })
    ).toThrow();

    expect(
      validateConsumeMaterialPayload({ nestingJobId: 1, materialId: 3, lengthMm: 1200 })
    ).toEqual({ nestingJobId: 1, materialId: 3, lengthMm: 1200 });
    expect(() =>
      validateConsumeMaterialPayload({ nestingJobId: 1, materialId: 3, lengthMm: -5 })
    ).toThrow();
  });
});
