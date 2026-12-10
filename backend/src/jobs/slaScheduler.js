import { env } from '../config/env.js';
import { automationsService } from '../modules/automations/automations.service.js';

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;

export function startSlaScheduler(intervalMs = DEFAULT_INTERVAL_MS) {
  if ((process.env.NODE_ENV || env.NODE_ENV) === 'test') {
    return null;
  }

  const timer = setInterval(async () => {
    try {
      await automationsService.runSlaCheck(null);
    } catch (err) {
      console.error('[sla-scheduler] error:', err?.message || err);
    }
  }, intervalMs);

  timer.unref?.();
  return timer;
}
