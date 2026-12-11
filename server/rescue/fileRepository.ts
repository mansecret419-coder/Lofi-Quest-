import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { RescueStorageMetadata } from '../../src/types/rescue.ts';
import type { RescueStorageRepository } from './repository.ts';
import {
  createStorageError,
  type PlayerServerRecord,
  type RescueEventSchedule,
  type WalletChallengeRecord,
} from './types.ts';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{3,96}$/;
const SUI_ADDR_RE = /^0x[a-f0-9]{64}$/;
const STALE_LOCK_MS = 10_000;
const LOCK_RETRY_DELAY_MS = 15;
const LOCK_MAX_WAIT_MS = 4_000;

/**
 * Temporary Phase 2 file-backed repository.
 *
 * WARNING:
 * - Intended strictly for local development and Phase 2 testing.
 * - NOT durable on ephemeral cloud hosting containers where local disks reset on deploy/restart.
 * - Does NOT provide complete anti-cheat protection against modified clients or host-level access.
 */
export class FileRescueStorageRepository implements RescueStorageRepository {
  private readonly baseDir: string;
  private readonly playersDir: string;
  private readonly walletsDir: string;
  private readonly challengesDir: string;
  private readonly eventsDir: string;
  private readonly locksDir: string;
  private readonly inMemoryQueues = new Map<string, Promise<unknown>>();
  private initialized = false;

  constructor(dataDir?: string) {
    const configured = dataDir?.trim() || process.env.RESCUE_DATA_DIR?.trim();
    const defaultBase =
      process.env.NODE_ENV === 'production'
        ? path.join(os.tmpdir(), 'lofi-quest-data')
        : path.resolve(process.cwd(), '.lofi-quest-data');
    this.baseDir = configured ? path.resolve(configured) : defaultBase;
    this.playersDir = path.join(this.baseDir, 'players');
    this.walletsDir = path.join(this.baseDir, 'wallets');
    this.challengesDir = path.join(this.baseDir, 'challenges');
    this.eventsDir = path.join(this.baseDir, 'events');
    this.locksDir = path.join(this.baseDir, 'locks');
  }

  getStorageMetadata(): RescueStorageMetadata {
    return {
      engine: 'file-dev-only',
      durableOnEphemeralHost: false,
      warning:
        'Temporary Express file-backed storage (development only). Not durable on ephemeral cloud hosting and not complete anti-cheat.',
    };
  }

  private async ensureDirs(): Promise<void> {
    if (this.initialized) return;
    await fs.mkdir(this.playersDir, { recursive: true });
    await fs.mkdir(this.walletsDir, { recursive: true });
    await fs.mkdir(this.challengesDir, { recursive: true });
    await fs.mkdir(this.eventsDir, { recursive: true });
    await fs.mkdir(this.locksDir, { recursive: true });
    this.initialized = true;
  }

  private resolveSafePath(dir: string, id: string, ext = '.json'): string {
    if (!SAFE_ID_RE.test(id)) {
      throw createStorageError('Invalid storage identifier.', 400, 'INVALID_ID');
    }
    const target = path.resolve(dir, `${id}${ext}`);
    if (!target.startsWith(dir + path.sep)) {
      throw createStorageError('Path traversal rejected.', 400, 'PATH_TRAVERSAL');
    }
    return target;
  }

  private resolveWalletPath(walletAddress: string): string {
    const normalized = walletAddress.trim().toLowerCase();
    if (!SUI_ADDR_RE.test(normalized)) {
      throw createStorageError('Invalid Sui wallet address.', 400, 'INVALID_WALLET');
    }
    const target = path.resolve(this.walletsDir, `${normalized}.json`);
    if (!target.startsWith(this.walletsDir + path.sep)) {
      throw createStorageError('Path traversal rejected.', 400, 'PATH_TRAVERSAL');
    }
    return target;
  }

  private async withKeyLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
    await this.ensureDirs();
    const safeLockKey = lockKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
    const prev = this.inMemoryQueues.get(safeLockKey) || Promise.resolve();

    let releaseQueue!: () => void;
    const queueSlot = new Promise<void>((resolve) => {
      releaseQueue = resolve;
    });
    const chained = prev.then(() => queueSlot, () => queueSlot);
    this.inMemoryQueues.set(safeLockKey, chained);

    try {
      await prev;
      return await this.withAdvisoryLockFile(safeLockKey, fn);
    } finally {
      releaseQueue();
      if (this.inMemoryQueues.get(safeLockKey) === chained) {
        this.inMemoryQueues.delete(safeLockKey);
      }
    }
  }

  private async withAdvisoryLockFile<T>(safeLockKey: string, fn: () => Promise<T>): Promise<T> {
    const lockPath = this.resolveSafePath(this.locksDir, safeLockKey, '.lock');
    const deadline = Date.now() + LOCK_MAX_WAIT_MS;
    let lockFd: fs.FileHandle | null = null;

    while (!lockFd) {
      try {
        lockFd = await fs.open(lockPath, 'wx');
        await lockFd.writeFile(`${process.pid}:${Date.now()}`, 'utf8');
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EEXIST') throw err;

        // Clean up stale advisory lock left behind by a crashed process
        try {
          const stat = await fs.stat(lockPath);
          if (Date.now() - stat.mtimeMs > STALE_LOCK_MS) {
            await fs.unlink(lockPath).catch(() => {});
            continue;
          }
        } catch {
          // Lock vanished in race; retry immediately
          continue;
        }

        if (Date.now() >= deadline) {
          throw createStorageError('Storage busy; please retry.', 503, 'LOCK_TIMEOUT');
        }
        await new Promise((r) => setTimeout(r, LOCK_RETRY_DELAY_MS));
      }
    }

    try {
      return await fn();
    } finally {
      try {
        await lockFd.close();
      } catch {
        // Ignore close error
      }
      await fs.unlink(lockPath).catch(() => {});
    }
  }

  private async readJsonIfExists<T>(filePath: string): Promise<T | null> {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  private async writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
    const dir = path.dirname(filePath);
    const tmpName = `.${path.basename(filePath)}.tmp.${process.pid}.${crypto.randomBytes(6).toString('hex')}`;
    const tmpPath = path.resolve(dir, tmpName);
    if (!tmpPath.startsWith(dir + path.sep)) {
      throw createStorageError('Path traversal rejected.', 400, 'PATH_TRAVERSAL');
    }

    const payload = JSON.stringify(data, null, 2);
    const handle = await fs.open(tmpPath, 'w', 0o600);
    try {
      await handle.writeFile(payload, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.rename(tmpPath, filePath);
  }

  async getEventSchedule(eventId: string): Promise<RescueEventSchedule | null> {
    await this.ensureDirs();
    const target = this.resolveSafePath(this.eventsDir, eventId);
    return this.readJsonIfExists<RescueEventSchedule>(target);
  }

  async saveEventSchedule(schedule: RescueEventSchedule): Promise<RescueEventSchedule> {
    return this.withKeyLock(`event_${schedule.eventId}`, async () => {
      const target = this.resolveSafePath(this.eventsDir, schedule.eventId);
      const existing = await this.readJsonIfExists<RescueEventSchedule>(target);
      if (existing) return existing;
      await this.writeJsonAtomic(target, schedule);
      return schedule;
    });
  }

  async getPlayerRecord(playerId: string): Promise<PlayerServerRecord | null> {
    await this.ensureDirs();
    const target = this.resolveSafePath(this.playersDir, playerId);
    return this.readJsonIfExists<PlayerServerRecord>(target);
  }

  async createPlayerRecord(record: PlayerServerRecord): Promise<PlayerServerRecord> {
    return this.withKeyLock(`player_${record.playerId}`, async () => {
      const target = this.resolveSafePath(this.playersDir, record.playerId);
      const existing = await this.readJsonIfExists<PlayerServerRecord>(target);
      if (existing) return existing;
      await this.writeJsonAtomic(target, record);
      return record;
    });
  }

  async mutatePlayerAtomic<T>(
    playerId: string,
    mutator: (current: PlayerServerRecord) => Promise<{ next: PlayerServerRecord; result: T }> | { next: PlayerServerRecord; result: T }
  ): Promise<T> {
    return this.withKeyLock(`player_${playerId}`, async () => {
      const target = this.resolveSafePath(this.playersDir, playerId);
      const current = await this.readJsonIfExists<PlayerServerRecord>(target);
      if (!current) {
        throw createStorageError('Player session record not found.', 404, 'PLAYER_NOT_FOUND');
      }
      const { next, result } = await mutator(current);
      await this.writeJsonAtomic(target, next);
      return result;
    });
  }

  async getWalletPlayerId(walletAddress: string): Promise<string | null> {
    await this.ensureDirs();
    const target = this.resolveWalletPath(walletAddress);
    const data = await this.readJsonIfExists<{ playerId: string }>(target);
    return data?.playerId || null;
  }

  async bindWalletToPlayer(walletAddress: string, playerId: string): Promise<void> {
    const normalized = walletAddress.trim().toLowerCase();
    return this.withKeyLock(`wallet_${normalized.slice(2, 34)}`, async () => {
      const target = this.resolveWalletPath(normalized);
      await this.writeJsonAtomic(target, {
        walletAddress: normalized,
        playerId,
        boundAt: new Date().toISOString(),
      });
    });
  }

  async saveWalletChallenge(challenge: WalletChallengeRecord): Promise<void> {
    return this.withKeyLock(`challenge_${challenge.challengeId}`, async () => {
      const target = this.resolveSafePath(this.challengesDir, challenge.challengeId);
      await this.writeJsonAtomic(target, challenge);
    });
  }

  async consumeWalletChallenge(challengeId: string): Promise<WalletChallengeRecord | null> {
    return this.withKeyLock(`challenge_${challengeId}`, async () => {
      const target = this.resolveSafePath(this.challengesDir, challengeId);
      const data = await this.readJsonIfExists<WalletChallengeRecord>(target);
      if (!data) return null;
      await fs.unlink(target).catch(() => {});
      return data;
    });
  }
}
