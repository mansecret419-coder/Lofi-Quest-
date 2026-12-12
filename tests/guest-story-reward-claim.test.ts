import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository';
import { RescueService } from '../server/rescue/rescueService';
import { createRescueRouter } from '../server/rescue/routes';
import { RESCUE_ENTRY_COST_COINS } from '../src/types/rescue';

async function startTestApiServer(tempDir: string) {
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  const repo = new FileRescueStorageRepository(tempDir);
  const service = new RescueService(repo);
  app.use(
    '/api',
    createRescueRouter(service, {
      leaderboardFilePath: path.join(tempDir, 'leaderboard.json'),
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    repo,
    service,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

class TestClient {
  private cookieHeader = '';
  private bearerToken = '';

  constructor(private readonly baseUrl: string) {}

  async request<T = any>(
    method: string,
    urlPath: string,
    body?: unknown,
    opts: { skipAuth?: boolean; skipCsrf?: boolean; extraHeaders?: Record<string, string> } = {}
  ): Promise<{ status: number; data: T; setCookie: string | null }> {
    const headers: Record<string, string> = {
      ...(!opts.skipCsrf ? { 'X-Requested-With': 'LofiQuest' } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(!opts.skipAuth && this.cookieHeader ? { Cookie: this.cookieHeader } : {}),
      ...(!opts.skipAuth && this.bearerToken ? { Authorization: `Bearer ${this.bearerToken}` } : {}),
      ...(opts.extraHeaders || {}),
    };

    const res = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      if (pair) this.cookieHeader = pair;
    }

    const data = (await res.json()) as any;
    if (data?.authenticated && typeof data?.sessionToken === 'string') {
      this.bearerToken = data.sessionToken;
    }
    return { status: res.status, data: data as T, setCookie };
  }

  getCookie(): string {
    return this.cookieHeader;
  }

  clearMemoryTokenOnly() {
    // Simulates browser page reload where JS memory clears and only HttpOnly cookie remains
    this.bearerToken = '';
  }
}

async function signInWithWallet(client: TestClient, keypair: Ed25519Keypair) {
  const address = keypair.getPublicKey().toSuiAddress();
  const ch = await client.request('POST', '/api/session/wallet/challenge', { address });
  assert.equal(ch.status, 200);
  const signed = await keypair.signPersonalMessage(new TextEncoder().encode(ch.data.message));
  return client.request('POST', '/api/session/wallet/verify', {
    challengeId: ch.data.challengeId,
    address,
    signature: signed.signature,
  });
}

async function backdateActiveStoryRun(
  repo: FileRescueStorageRepository,
  playerId: string,
  shiftMs: number,
  overrideExpiresAtMs?: number
) {
  await repo.mutatePlayerAtomic(playerId, (cur) => {
    assert.ok(cur.activeStoryRun, 'Expected activeStoryRun to exist');
    const next = {
      ...cur,
      activeStoryRun: {
        ...cur.activeStoryRun,
        startedAtMs: cur.activeStoryRun.startedAtMs - shiftMs,
        ...(typeof overrideExpiresAtMs === 'number' ? { expiresAtMs: overrideExpiresAtMs } : {}),
      },
    };
    return { next, result: next };
  });
}

async function startAndCompleteTrackedRun(
  client: TestClient,
  repo: FileRescueStorageRepository,
  playerId: string,
  params: {
    idempotencyKey: string;
    levelId: string;
    mode: 'story' | 'rescue';
    won: boolean;
    stageCoins: number;
    suiShardsEarned: number;
    durationSec: number;
    elapsedShiftMs?: number;
  }
) {
  const started = await client.request('POST', '/api/economy/story-start', {
    levelId: params.levelId,
    mode: params.mode,
  });
  assert.equal(started.status, 201);
  assert.match(started.data.runId, /^srun_/);

  await backdateActiveStoryRun(repo, playerId, params.elapsedShiftMs ?? params.durationSec * 1000);

  return client.request('POST', '/api/economy/story-complete', {
    idempotencyKey: params.idempotencyKey,
    storyRunId: started.data.runId,
    levelId: params.levelId,
    mode: params.mode,
    won: params.won,
    stageCoins: params.stageCoins,
    suiShardsEarned: params.suiShardsEarned,
    durationSec: params.durationSec,
  });
}

async function runTests() {
  console.log('=== GUEST STORY MODE REWARD CLAIM & SECURITY REMEDIATION SUITE ===');
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-guest-claim-'));
  const srv = await startTestApiServer(tempDir);

  try {
    // 1. Guest session created with 0 Coins, 0 XP, 0 pending rewards
    const guest = new TestClient(srv.baseUrl);
    const boot = await guest.request('POST', '/api/session/guest', {});
    assert.equal(boot.status, 201);
    assert.equal(boot.data.authenticated, true);
    assert.equal(boot.data.player.authProvider, 'guest');
    assert.equal(boot.data.player.coins, 0);
    assert.match(guest.getCookie(), /^lofi_session=/);
    const guestPlayerId = boot.data.player.playerId as string;
    console.log('  [PASS 1] Guest session boots cleanly with HttpOnly cookie + Bearer token');

    // 2. Guest completes Stage 1-1 via tracked story-start/story-complete -> stored as pending
    const c1 = await startAndCompleteTrackedRun(guest, srv.repo, guestPlayerId, {
      idempotencyKey: 'quest_1_1_key',
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 40,
      suiShardsEarned: 1,
      durationSec: 19,
    });
    assert.equal(c1.status, 200);
    assert.equal(c1.data.status, 'pending_auth');
    assert.equal(c1.data.coinsGranted, 0);
    assert.equal(c1.data.xpGranted, 0);
    assert.equal(c1.data.player.coins, 0);
    assert.equal(c1.data.player.xp, 0);
    assert.equal(c1.data.pendingReward.coinsPending, 150 + 40);
    assert.equal(c1.data.pendingRewards.length, 1);
    assert.ok(c1.data.storyRunId);
    assert.ok(c1.data.player.unlockedLevelIds.includes('frostpeak-2'));
    console.log('  [PASS 2] Guest quest 1-1 records pending reward on server without crediting Coins/XP');

    // 3. Re-submitting same idempotencyKey never duplicates pending entry
    const c1Replay = await guest.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'quest_1_1_key',
      storyRunId: c1.data.storyRunId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 40,
      suiShardsEarned: 1,
      durationSec: 19,
    });
    assert.equal(c1Replay.status, 200);
    assert.equal(c1Replay.data.idempotentReplay, true);
    assert.equal(c1Replay.data.pendingRewards.length, 1);
    console.log('  [PASS 3] Duplicate completion idempotency key does not duplicate pending reward');

    // 4. Guest cannot claim pending rewards while still Guest
    const blockedClaim = await guest.request('POST', '/api/economy/claim-pending-rewards', {
      idempotencyKey: 'guest_attempt_claim',
    });
    assert.equal(blockedClaim.status, 401);
    assert.equal(blockedClaim.data.code, 'AUTH_REQUIRED');
    console.log('  [PASS 4] Unauthenticated Guest cannot call claim-pending-rewards');

    // 5. Guest cannot enter Rescue Mode before authentication
    const blockedRescue = await guest.request('POST', '/api/rescue/enter', {
      idempotencyKey: 'guest_rescue_attempt',
    });
    assert.equal(blockedRescue.status, 401);
    assert.equal(blockedRescue.data.code, 'AUTH_REQUIRED');
    console.log('  [PASS 5] Guest is blocked from purchasing Rescue Mode entry before authentication');

    // 6. Guest continues without claiming, refreshes page, and completes Stage 1-2
    guest.clearMemoryTokenOnly();
    const afterRefresh = await guest.request('GET', '/api/session/me');
    assert.equal(afterRefresh.status, 200);
    assert.equal(afterRefresh.data.authenticated, true);
    assert.equal(afterRefresh.data.player.pendingStoryRewards.length, 1);
    assert.equal(afterRefresh.data.player.coins, 0);

    const c2 = await startAndCompleteTrackedRun(guest, srv.repo, guestPlayerId, {
      idempotencyKey: 'quest_1_2_key',
      levelId: 'frostpeak-2',
      mode: 'story',
      won: true,
      stageCoins: 50,
      suiShardsEarned: 1,
      durationSec: 26,
    });
    assert.equal(c2.status, 200);
    assert.equal(c2.data.status, 'pending_auth');
    assert.equal(c2.data.pendingRewards.length, 2);
    const expectedTotalPendingCoins = c1.data.pendingReward.coinsPending + c2.data.pendingReward.coinsPending;
    const expectedTotalPendingXp = c1.data.pendingReward.xpPending + c2.data.pendingReward.xpPending;
    assert.equal(c2.data.totalPendingCoins, expectedTotalPendingCoins);
    assert.equal(c2.data.totalPendingXp, expectedTotalPendingXp);
    console.log('  [PASS 6] Refresh & multi-quest accumulation preserve all pending rewards across 1-1 & 1-2');

    // 7. Existing Wallet conflict triggers safe confirmation prompt
    const existingWalletKey = new Ed25519Keypair();
    const separateClient = new TestClient(srv.baseUrl);
    await separateClient.request('POST', '/api/session/guest', {});
    const existingVerify = await signInWithWallet(separateClient, existingWalletKey);
    assert.equal(existingVerify.status, 200);
    assert.equal(existingVerify.data.player.authProvider, 'wallet');

    const conflictAttempt = await signInWithWallet(guest, existingWalletKey);
    assert.equal(conflictAttempt.status, 200);
    assert.equal(conflictAttempt.data.requiresSwitchConfirmation, true);
    assert.equal(conflictAttempt.data.guestSummary.pendingQuests, 2);
    assert.equal(conflictAttempt.data.guestSummary.pendingCoins, expectedTotalPendingCoins);
    const stillGuest = await guest.request('GET', '/api/session/me');
    assert.equal(stillGuest.data.player.authProvider, 'guest');
    assert.equal(stillGuest.data.player.pendingStoryRewards.length, 2);
    console.log('  [PASS 7] Existing wallet account triggers safe conflict prompt instead of discarding pending rewards');

    // 8. Guest upgrades non-destructively to a NEW Sui Wallet -> pending rewards stay recoverable on reload/Lobby even if initial claim fails
    const newWalletKey = new Ed25519Keypair();
    const upgraded = await signInWithWallet(guest, newWalletKey);
    assert.equal(upgraded.status, 200);
    assert.equal(upgraded.data.authenticated, true);
    assert.equal(upgraded.data.upgradedGuest, true);
    assert.equal(upgraded.data.player.authProvider, 'wallet');
    assert.equal(upgraded.data.player.pendingStoryRewards.length, 2);

    // Simulate player refreshing Lobby BEFORE claim completes (post-upgrade recovery)
    guest.clearMemoryTokenOnly();
    const lobbyRecovery = await guest.request('GET', '/api/session/me');
    assert.equal(lobbyRecovery.status, 200);
    assert.equal(lobbyRecovery.data.player.authProvider, 'wallet');
    assert.equal(lobbyRecovery.data.player.pendingStoryRewards.length, 2);

    const claim1 = await guest.request('POST', '/api/economy/claim-pending-rewards', {
      idempotencyKey: 'claim_batch_1',
    });
    assert.equal(claim1.status, 200);
    assert.equal(claim1.data.ok, true);
    assert.equal(claim1.data.claimedCount, 2);
    assert.equal(claim1.data.coinsGranted, expectedTotalPendingCoins);
    assert.equal(claim1.data.xpGranted, expectedTotalPendingXp);
    assert.equal(claim1.data.player.coins, expectedTotalPendingCoins);
    assert.equal(claim1.data.player.claimedStoryRewards.length, 2);
    assert.equal(claim1.data.player.pendingStoryRewards.length, 0);
    console.log('  [PASS 8] New Sui Wallet upgrade preserves & recovers pending rewards cleanly until claimed');

    // 9. Repeated / retry claim requests NEVER duplicate Coins or XP
    const claimRetrySameKey = await guest.request('POST', '/api/economy/claim-pending-rewards', {
      idempotencyKey: 'claim_batch_1',
    });
    assert.equal(claimRetrySameKey.status, 200);
    assert.equal(claimRetrySameKey.data.idempotentReplay, true);
    assert.equal(claimRetrySameKey.data.player.coins, expectedTotalPendingCoins);

    const claimRetryNewKey = await guest.request('POST', '/api/economy/claim-pending-rewards', {
      idempotencyKey: 'claim_batch_2',
    });
    assert.equal(claimRetryNewKey.status, 200);
    assert.equal(claimRetryNewKey.data.claimedCount, 0);
    assert.equal(claimRetryNewKey.data.coinsGranted, 0);
    assert.equal(claimRetryNewKey.data.player.coins, expectedTotalPendingCoins);
    console.log('  [PASS 9] Repeated claim requests never duplicate Coins or XP');

    // 10. Authenticated player completing Story Stage 1-3 receives rewards immediately
    const c3 = await startAndCompleteTrackedRun(guest, srv.repo, guestPlayerId, {
      idempotencyKey: 'quest_1_3_key',
      levelId: 'frostpeak-3',
      mode: 'story',
      won: true,
      stageCoins: 25,
      suiShardsEarned: 1,
      durationSec: 22,
    });
    assert.equal(c3.status, 200);
    assert.equal(c3.data.status, 'claimed');
    assert.ok(c3.data.coinsGranted >= 150 + 25);
    assert.equal(c3.data.player.coins, expectedTotalPendingCoins + c3.data.coinsGranted);
    console.log('  [PASS 10] Authenticated wallet player still receives Story Mode rewards immediately');

    // 11. Authenticated player with >= 200 Coins CAN enter Rescue Mode
    const coinsBeforeRescue = c3.data.player.coins;
    assert.ok(coinsBeforeRescue >= RESCUE_ENTRY_COST_COINS);
    const rescueEnter = await guest.request('POST', '/api/rescue/enter', {
      idempotencyKey: 'wallet_rescue_enter_1',
    });
    assert.equal(rescueEnter.status, 200);
    assert.equal(rescueEnter.data.ok, true);
    assert.equal(rescueEnter.data.player.coins, coinsBeforeRescue - RESCUE_ENTRY_COST_COINS);
    assert.equal(rescueEnter.data.player.rescue.rescueAttempts, 3);
    console.log('  [PASS 11] Authenticated player enters Frostpeak Rescue Mode (-200 Coins, +3 Attempts)');

    // 12. Pending rewards > 100 are NEVER silently truncated, and cap >= 500 rejects explicitly without losing old items
    const highVolumeGuest = new TestClient(srv.baseUrl);
    const hvBoot = await highVolumeGuest.request('POST', '/api/session/guest', {});
    const hvPlayerId = hvBoot.data.player.playerId as string;

    // Accumulate 105 pending rewards directly & verify none discarded
    let expectedHvCoins = 0;
    for (let i = 0; i < 105; i++) {
      const r = await srv.service.recordPendingStoryReward(hvPlayerId, {
        idempotencyKey: `hv_key_${i}`,
        levelId: 'frostpeak-1',
        mode: 'story',
        won: true,
        stageCoins: 10,
        suiShardsEarned: 0,
        durationSec: 15,
      });
      expectedHvCoins += r.pendingReward!.coinsPending;
    }
    const hvSession = await highVolumeGuest.request('GET', '/api/session/me');
    assert.equal(hvSession.data.player.pendingStoryRewards.length, 105);
    assert.equal(hvSession.data.player.pendingStoryRewards[0].idempotencyKey, 'story:hv_key_0');
    assert.equal(hvSession.data.player.pendingStoryRewards[104].idempotencyKey, 'story:hv_key_104');

    // Upgrade & claim all 105 rewards cleanly
    const hvWallet = new Ed25519Keypair();
    const hvUpgraded = await signInWithWallet(highVolumeGuest, hvWallet);
    assert.equal(hvUpgraded.status, 200);
    const hvClaim = await highVolumeGuest.request('POST', '/api/economy/claim-pending-rewards', {
      idempotencyKey: 'hv_claim_all_105',
    });
    assert.equal(hvClaim.status, 200);
    assert.equal(hvClaim.data.claimedCount, 105);
    assert.equal(hvClaim.data.coinsGranted, expectedHvCoins);
    assert.equal(hvClaim.data.player.coins, expectedHvCoins);

    // Verify hard storage cap (500) returns explicit recoverable error without deleting old items, while replay succeeds
    const capGuest = new TestClient(srv.baseUrl);
    const capBoot = await capGuest.request('POST', '/api/session/guest', {});
    const capPlayerId = capBoot.data.player.playerId as string;
    await srv.repo.mutatePlayerAtomic(capPlayerId, (cur) => {
      const filled = Array.from({ length: 500 }, (_, i) => ({
        rewardId: `rew_cap_${i}`,
        idempotencyKey: `story:cap_key_${i}`,
        levelId: 'frostpeak-1',
        levelCode: '1-1',
        levelTitle: 'Frostpeak Trail',
        mode: 'story' as const,
        won: true,
        coinsPending: 160,
        xpPending: 52,
        suiShardsPending: 0,
        durationSec: 15,
        completedAt: new Date().toISOString(),
      }));
      const next = { ...cur, pendingStoryRewards: filled };
      return { next, result: next };
    });

    const capStart = await capGuest.request('POST', '/api/economy/story-start', {
      levelId: 'frostpeak-1',
      mode: 'story',
    });
    await backdateActiveStoryRun(srv.repo, capPlayerId, 20_000);
    const capRejected = await capGuest.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'cap_overflow_501',
      storyRunId: capStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 10,
      suiShardsEarned: 0,
      durationSec: 15,
    });
    assert.equal(capRejected.status, 409);
    assert.equal(capRejected.data.code, 'PENDING_REWARDS_LIMIT_REACHED');

    // Oldest pending reward #0 is still preserved and idempotent replay still works
    const capReplayFirst = await capGuest.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'cap_key_0',
      storyRunId: 'ignored_on_replay',
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 10,
      suiShardsEarned: 0,
      durationSec: 15,
    });
    assert.equal(capReplayFirst.status, 200);
    assert.equal(capReplayFirst.data.idempotentReplay, true);
    assert.equal(capReplayFirst.data.pendingRewards.length, 500);
    console.log('  [PASS 12] >100 pending rewards preserved with zero silent loss; cap rejects cleanly with 409');

    // 13. Wallet Challenge Session Binding
    const unauthClient = new TestClient(srv.baseUrl);
    const bindKey = new Ed25519Keypair();
    const bindAddress = bindKey.getPublicKey().toSuiAddress();
    const unauthCh = await unauthClient.request(
      'POST',
      '/api/session/wallet/challenge',
      { address: bindAddress },
      { skipAuth: true }
    );
    assert.equal(unauthCh.status, 401);

    const sessionA = new TestClient(srv.baseUrl);
    const bootA = await sessionA.request('POST', '/api/session/guest', {});
    const sessionAId = bootA.data.player.playerId as string;
    const chA = await sessionA.request('POST', '/api/session/wallet/challenge', { address: bindAddress });
    assert.equal(chA.status, 200);
    assert.ok(chA.data.message.includes(`Session: ${sessionAId}`));

    const sessionB = new TestClient(srv.baseUrl);
    await sessionB.request('POST', '/api/session/guest', {});
    const sigA = await bindKey.signPersonalMessage(new TextEncoder().encode(chA.data.message));
    const crossVerify = await sessionB.request('POST', '/api/session/wallet/verify', {
      challengeId: chA.data.challengeId,
      address: bindAddress,
      signature: sigA.signature,
    });
    assert.equal(crossVerify.status, 403);
    assert.equal(crossVerify.data.code, 'CHALLENGE_SESSION_MISMATCH');
    const bAfter = await sessionB.request('GET', '/api/session/me');
    assert.equal(bAfter.data.player.authProvider, 'guest');
    assert.equal(bAfter.data.player.walletAddress, null);
    console.log('  [PASS 13] Wallet challenges are bound to requesting session & reject cross-session replay (403)');

    // 14. Story Mode Run Lifecycle & Validation Hardening
    // 14a. Completion without storyRunId rejected
    const noRunId = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'no_run_id_key',
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 20,
      suiShardsEarned: 0,
      durationSec: 18,
    });
    assert.equal(noRunId.status, 400);
    assert.equal(noRunId.data.code, 'INVALID_STORY_RUN_ID');

    // 14b. Too-fast 0ms completion rejected
    const fastStart = await sessionA.request('POST', '/api/economy/story-start', {
      levelId: 'frostpeak-1',
      mode: 'story',
    });
    assert.equal(fastStart.status, 201);
    const fastWin = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'too_fast_win_key',
      storyRunId: fastStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 20,
      suiShardsEarned: 0,
      durationSec: 15,
    });
    assert.equal(fastWin.status, 400);
    assert.equal(fastWin.data.code, 'RUN_TIMING_INVALID');

    // 14c. Inflated stageCoins / suiShards rejected
    await backdateActiveStoryRun(srv.repo, sessionAId, 20_000);
    const bogusCoins = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'bogus_coins_key',
      storyRunId: fastStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 999,
      suiShardsEarned: 0,
      durationSec: 18,
    });
    assert.equal(bogusCoins.status, 400);
    assert.equal(bogusCoins.data.code, 'INVALID_REWARD_EVIDENCE');

    const bogusShards = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'bogus_shards_key',
      storyRunId: fastStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 20,
      suiShardsEarned: 5,
      durationSec: 18,
    });
    assert.equal(bogusShards.status, 400);
    assert.equal(bogusShards.data.code, 'INVALID_REWARD_EVIDENCE');

    // 14d. Legitimate completion succeeds, then replaying same storyRunId with NEW idempotencyKey fails
    const legitWin = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'legit_win_key_1',
      storyRunId: fastStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 100,
      suiShardsEarned: 1,
      durationSec: 18,
    });
    assert.equal(legitWin.status, 200);
    const replayRunNewKey = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'legit_win_key_replay_farm',
      storyRunId: fastStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 100,
      suiShardsEarned: 1,
      durationSec: 18,
    });
    assert.equal(replayRunNewKey.status, 409);
    assert.equal(replayRunNewKey.data.code, 'STORY_RUN_ALREADY_COMPLETED');

    // 14e. Expired storyRunId rejected
    const expStart = await sessionA.request('POST', '/api/economy/story-start', {
      levelId: 'frostpeak-1',
      mode: 'story',
    });
    await backdateActiveStoryRun(srv.repo, sessionAId, 20_000, Date.now() - 1_000);
    const expComplete = await sessionA.request('POST', '/api/economy/story-complete', {
      idempotencyKey: 'expired_run_key',
      storyRunId: expStart.data.runId,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 20,
      suiShardsEarned: 0,
      durationSec: 18,
    });
    assert.equal(expComplete.status, 400);
    assert.equal(expComplete.data.code, 'STORY_RUN_EXPIRED');
    console.log('  [PASS 14] Story run lifecycle blocks missing/too-fast/inflated/replayed/expired completions');

    // 15. Leaderboard Security & Authoritative Server Scoring
    // 15a. Unauthenticated rejected
    const lbUnauth = await unauthClient.request(
      'POST',
      '/api/leaderboard',
      { levelId: 'frostpeak-1', mode: 'story' },
      { skipAuth: true }
    );
    assert.equal(lbUnauth.status, 401);

    // 15b. Missing CSRF header rejected
    const lbNoCsrf = await sessionA.request(
      'POST',
      '/api/leaderboard',
      { levelId: 'frostpeak-1', mode: 'story', runId: fastStart.data.runId },
      { skipCsrf: true }
    );
    assert.equal(lbNoCsrf.status, 403);

    // 15c. Uncompleted/unverified level rejected
    const lbUncompleted = await sessionA.request('POST', '/api/leaderboard', {
      levelId: 'frostpeak-2',
      mode: 'story',
    });
    assert.equal(lbUncompleted.status, 403);
    assert.equal(lbUncompleted.data.code, 'LEADERBOARD_UNVERIFIED_RUN');

    // 15d. Client tampered playerName/coins/durationSec/authType/score are completely ignored
    const lbValid = await sessionA.request('POST', '/api/leaderboard', {
      levelId: 'frostpeak-1',
      mode: 'story',
      runId: fastStart.data.runId,
      playerName: 'HACKER_999',
      coins: 999999,
      durationSec: 1,
      objectiveCount: 99,
      authType: 'wallet',
      score: 99999999,
    });
    assert.equal(lbValid.status, 201);
    assert.equal(lbValid.data.entry.playerName, 'LofiExplorer');
    assert.equal(lbValid.data.entry.authType, 'guest');
    assert.equal(lbValid.data.entry.coins, 150 + 100);
    assert.ok(lbValid.data.entry.durationSec >= 18);
    assert.ok(lbValid.data.entry.score < 10_000);
    assert.equal(lbValid.data.entry.runId, undefined);

    // 15e. Duplicate submission for same runId rejected
    const lbDup = await sessionA.request('POST', '/api/leaderboard', {
      levelId: 'frostpeak-1',
      mode: 'story',
      runId: fastStart.data.runId,
    });
    assert.equal(lbDup.status, 409);
    assert.equal(lbDup.data.code, 'LEADERBOARD_DUPLICATE_RUN');

    // 15f. GET /api/leaderboard returns sanitized public entry
    const lbGet = await unauthClient.request('GET', '/api/leaderboard?mode=story', undefined, {
      skipAuth: true,
    });
    assert.equal(lbGet.status, 200);
    assert.equal(lbGet.data.entries.length, 1);
    assert.equal(lbGet.data.entries[0].coins, 250);
    assert.equal(lbGet.data.entries[0].runId, undefined);
    console.log('  [PASS 15] Leaderboard rejects unauth/CSRF/unverified/duplicate & enforces server-verified scores');

    console.log('=== ALL GUEST REWARD CLAIM & SECURITY REMEDIATION TESTS PASSED ===');
  } finally {
    await srv.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('Guest Story Reward Claim test failed:', err);
  process.exit(1);
});
