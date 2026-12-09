import { describe, it, expect } from 'vitest';
import {
  addBusinessMinutes,
  diffBusinessMinutes,
  computeTicketSlaState,
} from '../src/modules/sla/slaCalculator.js';

const CALENDAR = {
  timezone: 'UTC',
  workDays: [1, 2, 3, 4, 5],
  startTime: '09:00',
  endTime: '18:00',
};

describe('slaCalculator', () => {
  it('adds minutes within the same business day', () => {
    const start = new Date('2026-12-07T10:00:00.000Z'); // Monday
    const due = addBusinessMinutes(start, 90, CALENDAR, new Set(), true);
    expect(due.toISOString()).toBe('2026-12-07T11:30:00.000Z');
  });

  it('rolls over end-of-day and skips weekends', () => {
    const fridayLate = new Date('2026-12-11T17:30:00.000Z'); // Friday 17:30
    const due = addBusinessMinutes(fridayLate, 60, CALENDAR, new Set(), true);
    // 30m on Friday + 30m on Monday morning
    expect(due.toISOString()).toBe('2026-12-14T09:30:00.000Z');
  });

  it('skips configured holidays', () => {
    const mondayLate = new Date('2026-12-07T17:30:00.000Z'); // Monday
    const holidays = new Set(['2026-12-08']); // Tuesday holiday
    const due = addBusinessMinutes(mondayLate, 60, CALENDAR, holidays, true);
    expect(due.toISOString()).toBe('2026-12-09T09:30:00.000Z');
  });

  it('adds calendar minutes directly when useBusinessHours is false', () => {
    const fridayLate = new Date('2026-12-11T23:00:00.000Z');
    const due = addBusinessMinutes(fridayLate, 120, CALENDAR, new Set(), false);
    expect(due.toISOString()).toBe('2026-12-12T01:00:00.000Z');
  });

  it('computes diffBusinessMinutes across overnight boundary', () => {
    const from = new Date('2026-12-07T17:00:00.000Z'); // Mon 17:00
    const to = new Date('2026-12-08T10:00:00.000Z'); // Tue 10:00
    expect(diffBusinessMinutes(from, to, CALENDAR, new Set(), true)).toBe(120);
  });

  it('computes ON_TRACK, AT_RISK, BREACHED, PAUSED, and MET states accurately', () => {
    const createdAt = new Date('2026-12-07T09:00:00.000Z');
    const firstResponseDueAt = new Date('2026-12-07T10:00:00.000Z'); // 60m
    const resolutionDueAt = new Date('2026-12-07T14:00:00.000Z'); // 300m

    // At 09:50 (50/60m = 83% >= 80%) -> AT_RISK on first response
    const atRisk = computeTicketSlaState(
      {
        status: 'OPEN',
        createdAt,
        firstResponseAt: null,
        firstResponseDueAt,
        resolutionDueAt,
        resolvedAt: null,
        slaPausedAt: null,
        slaPausedMinutes: 0,
      },
      new Date('2026-12-07T09:50:00.000Z'),
      CALENDAR,
      new Set(),
      { warningThresholdPct: 80, useBusinessHours: true }
    );
    expect(atRisk.firstResponseStatus).toBe('AT_RISK');
    expect(atRisk.overallStatus).toBe('AT_RISK');
    expect(atRisk.firstResponseRemainingMinutes).toBe(10);

    // At 10:30 with no response -> BREACHED
    const breached = computeTicketSlaState(
      {
        status: 'IN_PROGRESS',
        createdAt,
        firstResponseAt: null,
        firstResponseDueAt,
        resolutionDueAt,
        resolvedAt: null,
        slaPausedAt: null,
        slaPausedMinutes: 0,
      },
      new Date('2026-12-07T10:30:00.000Z'),
      CALENDAR,
      new Set(),
      { warningThresholdPct: 80, useBusinessHours: true }
    );
    expect(breached.firstResponseStatus).toBe('BREACHED');
    expect(breached.overallStatus).toBe('BREACHED');
    expect(breached.firstResponseRemainingMinutes).toBe(-30);

    // WAITING_USER -> PAUSED
    const paused = computeTicketSlaState(
      {
        status: 'WAITING_USER',
        createdAt,
        firstResponseAt: new Date('2026-12-07T09:20:00.000Z'),
        firstResponseDueAt,
        resolutionDueAt,
        resolvedAt: null,
        slaPausedAt: new Date('2026-12-07T10:00:00.000Z'),
        slaPausedMinutes: 0,
      },
      new Date('2026-12-07T15:00:00.000Z'),
      CALENDAR,
      new Set(),
      { warningThresholdPct: 80, useBusinessHours: true }
    );
    expect(paused.isPaused).toBe(true);
    expect(paused.firstResponseStatus).toBe('MET');
    expect(paused.resolutionStatus).toBe('PAUSED');
    expect(paused.overallStatus).toBe('PAUSED');

    // RESOLVED within time -> MET
    const met = computeTicketSlaState(
      {
        status: 'RESOLVED',
        createdAt,
        firstResponseAt: new Date('2026-12-07T09:20:00.000Z'),
        firstResponseDueAt,
        resolutionDueAt,
        resolvedAt: new Date('2026-12-07T13:00:00.000Z'),
        slaPausedAt: null,
        slaPausedMinutes: 0,
      },
      new Date('2026-12-07T16:00:00.000Z'),
      CALENDAR,
      new Set(),
      { warningThresholdPct: 80, useBusinessHours: true }
    );
    expect(met.overallStatus).toBe('MET');
  });
});
