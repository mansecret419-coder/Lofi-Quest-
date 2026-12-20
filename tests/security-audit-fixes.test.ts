import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import {
  assertSessionConfig,
  isHttpsRequest,
  readSessionToken,
  requireCsrfGuard,
} from '../server/rescue/auth';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository';
import { createRescueRouter } from '../server/rescue/routes';
import { RescueService } from '../server/rescue/rescueService';
import { recordExpeditionPickup, readExpeditionMeta } from '../src/services/rescue/frostpeakExpeditionEngine';

async function run() {
  console.log('=== SECURITY AUDIT REMEDIATION VERIFICATION SUITE ===');

  // 1. assertSessionConfig enforces >= 32 chars in production
  {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      process.env.SESSION_SECRET = 'short-weak-secret';
      assert.throws(
        () => assertSessionConfig(),
        /at least 32 characters/,
        'Production must reject configured SESSION_SECRET shorter than 32 characters'
      );
      process.env.SESSION_SECRET = 'a'.repeat(32);
      assert.doesNotThrow(() => assertSessionConfig());
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
    }
    console.log('  [PASS 1] Production SESSION_SECRET enforces >= 32 chars');
  }

  // 2. isHttpsRequest ignores spoofable origin/referer headers on plain HTTP
  {
    const fakeHttpReq = {
      secure: false,
      headers: {
        origin: 'https://evil.example',
        referer: 'https://evil.example/path',
      },
    } as unknown as express.Request;
    assert.equal(isHttpsRequest(fakeHttpReq), false);

    const fakeProxyHttpsReq = {
      secure: false,
      headers: {
        'x-forwarded-proto': 'https',
      },
    } as unknown as express.Request;
    assert.equal(isHttpsRequest(fakeProxyHttpsReq), true);
    console.log('  [PASS 2] isHttpsRequest ignores spoofable Origin/Referer headers');
  }

  // 3. HTTP-level security checks with live Express app
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lofi-sec-audit-'));
  const repo = new FileRescueStorageRepository(tmpDir);
  const service = new RescueService(repo);
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createRescueRouter(service, {
      leaderboardFilePath: path.join(tmpDir, 'leaderboard.json'),
    })
  );
  app.post('/api/sponsor', requireCsrfGuard, async (req, res) => {
    const token = readSessionToken(req);
    const verified = token
      ? await service.validateSessionToken(token.playerId, token.sessionVersion)
      : null;
    if (!verified || verified.player.authProvider === 'guest') {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    res.status(200).json({ ok: true });
  });

  const server = await new Promise<import('http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Boot Guest session
    const guestRes = await fetch(`${baseUrl}/api/session/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LofiQuest' },
      body: JSON.stringify({ name: 'AuditGuest' }),
    });
    assert.equal(guestRes.status, 201);
    const guestData = await guestRes.json();
    const guestToken: string = guestData.sessionToken;
    assert.ok(guestToken);

    // 3a. Guest cannot call PUT /api/rescue/state (401)
    const guestStateRes = await fetch(`${baseUrl}/api/rescue/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({ completedAreas: ['blocked_mountain_pass'] }),
    });
    assert.equal(guestStateRes.status, 401);

    // 3b. Guest cannot call POST /api/sponsor (401) and missing CSRF header is blocked (403)
    const sponsorNoCsrf = await fetch(`${baseUrl}/api/sponsor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(sponsorNoCsrf.status, 403);

    const sponsorGuest = await fetch(`${baseUrl}/api/sponsor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(sponsorGuest.status, 401);
    console.log('  [PASS 3] Guest blocked from /api/rescue/state (401) and /api/sponsor (401/403)');

    // Upgrade to authenticated Sui Wallet
    const kp = new Ed25519Keypair();
    const walletAddress = kp.getPublicKey().toSuiAddress();
    const chalRes = await fetch(`${baseUrl}/api/session/wallet/challenge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({ address: walletAddress }),
    });
    assert.equal(chalRes.status, 200);
    const chal = await chalRes.json();
    const signed = await kp.signPersonalMessage(new TextEncoder().encode(chal.message));

    const bindRes = await fetch(`${baseUrl}/api/session/wallet/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({
        address: walletAddress,
        challengeId: chal.challengeId,
        signature: signed.signature,
      }),
    });
    assert.equal(bindRes.status, 200);
    const bindData = await bindRes.json();
    const walletToken: string = bindData.sessionToken;
    assert.ok(walletToken);

    // 4. Authenticated player without paid rescue entry cannot mutate /api/rescue/state (403)
    const unpaidStateRes = await fetch(`${baseUrl}/api/rescue/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({ completedAreas: ['blocked_mountain_pass'] }),
    });
    assert.equal(unpaidStateRes.status, 403);

    // Authenticated player CAN access /api/sponsor when CSRF header is present
    const sponsorAuthed = await fetch(`${baseUrl}/api/sponsor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(sponsorAuthed.status, 200);
    console.log('  [PASS 4] Unpaid authenticated user blocked from /api/rescue/state (403); authed sponsor allowed');

    // Grant 250 Coins via storage repo & pay Rescue entry
    const rec = await repo.mutatePlayerAtomic(bindData.player.playerId, (cur) => {
      const next = { ...cur, coins: 250 };
      return { next, result: next };
    });

    const enterRes = await fetch(`${baseUrl}/api/rescue/enter`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({ idempotencyKey: 'sec-enter-1' }),
    });
    assert.equal(enterRes.status, 200);

    // 5. Paid player cannot spoof completedAreas without solving required obstacles (400)
    const spoofCompleteRes = await fetch(`${baseUrl}/api/rescue/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({
        completedAreas: ['blocked_mountain_pass'],
        unlockedAreas: ['blocked_mountain_pass', 'first_discovery'],
      }),
    });
    assert.equal(spoofCompleteRes.status, 400);

    // Paid player cannot skip ahead to locked area (400)
    const skipUnlockRes = await fetch(`${baseUrl}/api/rescue/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({
        unlockedAreas: ['blocked_mountain_pass', 'final_escape'],
      }),
    });
    assert.equal(skipUnlockRes.status, 400);

    // Paid player CAN record legitimate pickup IDs
    const validPickupRes = await fetch(`${baseUrl}/api/rescue/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({
        puzzleStates: {
          _expedition: {
            resolvedSnares: [],
            collectedPickups: ['blocked_mountain_pass_coin_0'],
          },
        },
      }),
    });
    assert.equal(validPickupRes.status, 200);
    console.log('  [PASS 5] Server rejects spoofed completedAreas & area skips (400) while allowing valid state');

    // 6. Disconnect-to-guest revokes the old wallet Bearer token immediately
    const disconnectRes = await fetch(`${baseUrl}/api/session/disconnect-to-guest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({ name: 'FreshGuest' }),
    });
    assert.equal(disconnectRes.status, 201);

    // Replaying the old walletToken must now fail with 401
    const replayRes = await fetch(`${baseUrl}/api/rescue/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(replayRes.status, 401);

    const replaySponsor = await fetch(`${baseUrl}/api/sponsor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LofiQuest',
        Authorization: `Bearer ${walletToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(replaySponsor.status, 401);
    console.log('  [PASS 6] Disconnect-to-guest revokes prior Bearer session token immediately');

    // 7. recordExpeditionPickup deduplicates collected pickups cleanly
    const after1 = recordExpeditionPickup(rec.rescue, 'blocked_mountain_pass_coin_0');
    const after2 = recordExpeditionPickup(after1, 'blocked_mountain_pass_coin_0');
    const after3 = recordExpeditionPickup(after2, 'blocked_mountain_pass_shard_0');
    assert.deepEqual(readExpeditionMeta(after3).collectedPickups, [
      'blocked_mountain_pass_coin_0',
      'blocked_mountain_pass_shard_0',
    ]);
    console.log('  [PASS 7] recordExpeditionPickup records and deduplicates pickup IDs');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('=== ALL SECURITY AUDIT REMEDIATION TESTS PASSED ===');
}

run().catch((err) => {
  console.error('SECURITY AUDIT TEST FAILED:', err);
  process.exit(1);
});
