import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeRunScore,
  createDefaultProfile,
  generatePermanentPlayerId,
  getOrCreateGuestId,
  isValidPlayerIdFormat,
  mergeGuestAndCloudProfile,
  sanitizePlayerUsername,
} from '../src/services/storage/gameSave';

test('generatePermanentPlayerId creates valid unique LQ-XXXXXXXX IDs', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const id = generatePermanentPlayerId();
    assert.equal(isValidPlayerIdFormat(id), true, `Invalid format: ${id}`);
    assert.equal(seen.has(id), false, `Duplicate ID generated: ${id}`);
    seen.add(id);
  }
});

test('isValidPlayerIdFormat rejects malformed IDs', () => {
  assert.equal(isValidPlayerIdFormat('LQ-ABCD1234'), true);
  assert.equal(isValidPlayerIdFormat('LQ-abcd1234'), false);
  assert.equal(isValidPlayerIdFormat('GUEST-ABCD1234'), false);
  assert.equal(isValidPlayerIdFormat('LQ-123'), false);
  assert.equal(isValidPlayerIdFormat(null), false);
});

test('sanitizePlayerUsername strips unsafe characters and enforces length', () => {
  assert.equal(sanitizePlayerUsername('  Lofi<script>! Hero_1  '), 'Lofiscript Hero_1');
  assert.equal(sanitizePlayerUsername('!!!', 'Fallback'), 'Fallback');
  assert.equal(sanitizePlayerUsername('A'.repeat(40)).length, 24);
});

test('getOrCreateGuestId returns GUEST-XXXXXXXX format', () => {
  const guestId = getOrCreateGuestId();
  assert.match(guestId, /^GUEST-[A-Z0-9]{8}$/);
});

test('mergeGuestAndCloudProfile preserves highest progress and merges inventories non-destructively', () => {
  const local = createDefaultProfile();
  local.name = 'SnowScout';
  local.level = 3;
  local.xp = 40;
  local.coins = 250;
  local.suiShardsCollected = 8;
  local.completedLevelIds = ['frostpeak-1'];
  local.unlockedCosmeticIds = ['classic-explorer', 'frost-scarf'];
  local.achievements = ['first_victory'];
  local.inventory = [
    ...local.inventory,
    {
      id: 'local-relic',
      name: 'Local Relic',
      category: 'relic',
      quantity: 2,
      description: 'Found in guest mode',
      source: 'local',
    },
  ];
  local.stats = {
    gamesPlayed: 4,
    wins: 3,
    losses: 1,
    bestScore: 720,
    totalCoinsEarned: 250,
    totalSuiShardsEarned: 8,
  };

  const merged = mergeGuestAndCloudProfile(local, {
    uid: 'firebase_uid_123',
    playerId: 'LQ-TEST1234',
    email: 'player@example.com',
    name: 'CloudName',
    level: 5,
    xp: 120,
    xpToNext: 240,
    coins: 180,
    suiShardsCollected: 12,
    completedLevelIds: ['frostpeak-1', 'frostpeak-2'],
    unlockedCosmeticIds: ['classic-explorer', 'aurora-cloak'],
    achievements: ['frostpeak_cleared'],
    zkLoginAddress: '0x' + 'a'.repeat(64),
    inventory: [
      {
        id: 'local-relic',
        name: 'Local Relic',
        category: 'relic',
        quantity: 1,
        description: 'Cloud copy',
        source: 'local',
      },
      {
        id: 'cloud-badge',
        name: 'Cloud Badge',
        category: 'badge',
        quantity: 1,
        description: 'Cloud reward',
        source: 'server',
      },
    ],
    stats: {
      gamesPlayed: 6,
      wins: 5,
      losses: 1,
      bestScore: 950,
      totalCoinsEarned: 400,
      totalSuiShardsEarned: 12,
    },
    syncVersion: 7,
  });

  // Auth & identity come from cloud account
  assert.equal(merged.uid, 'firebase_uid_123');
  assert.equal(merged.playerId, 'LQ-TEST1234');
  assert.equal(merged.authProvider, 'google');
  assert.equal(merged.name, 'SnowScout');
  assert.equal(merged.zkLoginAddress, '0x' + 'a'.repeat(64));

  // Highest progression wins
  assert.equal(merged.level, 5);
  assert.equal(merged.xp, 120);
  assert.equal(merged.coins, 250);
  assert.equal(merged.suiShardsCollected, 12);
  assert.equal(merged.syncVersion, 7);

  // Union of levels, cosmetics, achievements, and inventory
  assert.deepEqual(new Set(merged.completedLevelIds), new Set(['frostpeak-1', 'frostpeak-2']));
  assert.deepEqual(
    new Set(merged.unlockedCosmeticIds),
    new Set(['classic-explorer', 'frost-scarf', 'aurora-cloak'])
  );
  assert.deepEqual(
    new Set(merged.achievements),
    new Set(['first_victory', 'frostpeak_cleared'])
  );
  assert.equal(merged.inventory.find((i) => i.id === 'local-relic')?.quantity, 2);
  assert.equal(merged.inventory.find((i) => i.id === 'cloud-badge')?.quantity, 1);
  assert.equal(merged.stats?.bestScore, 950);
  assert.equal(merged.stats?.wins, 5);
});

test('computeRunScore calculates bounded non-negative score', () => {
  const winScore = computeRunScore({
    levelId: 'frostpeak-1',
    mode: 'story',
    levelName: 'Trailhead',
    won: true,
    coinsEarned: 50,
    suiShardsEarned: 2,
    xpEarned: 60,
    objectiveCount: 3,
    objectiveTotal: 3,
    durationSec: 45,
    heartsRemaining: 3,
  });
  assert.ok(winScore > 800 && winScore <= 10_000_000);
});
