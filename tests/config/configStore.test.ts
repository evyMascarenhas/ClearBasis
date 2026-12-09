import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ServerConfigStore } from '../../server/config/configStore.ts';
import {
  generateEnvFileContent,
  maskSecret,
} from '../../shared/domain/config.ts';
import {
  buildAiRequestHeaders,
  resolveEffectiveFirebaseConfig,
  resolveEffectiveGoogleMapsKey,
} from '../../src/config/runtimeConfig.ts';

function makeTempConfigPath(name: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearbasis-cfg-'));
  return path.join(dir, name);
}

describe('Configuration architecture (ServerConfigStore + runtimeConfig)', () => {
  it('masks secrets safely without leaking plaintext', () => {
    assert.equal(maskSecret(''), null);
    assert.equal(maskSecret('short'), '••••••••');
    assert.equal(maskSecret('sk-proj-1234567890abcdef'), 'sk-p••••cdef');
  });

  it('resolves env defaults, overrides with persisted file, and encrypts at rest with SESSION_SECRET', () => {
    const filePath = makeTempConfigPath('config.json');
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      GEMINI_API_KEY: 'AIzaSyEnvGeminiKey1234',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
    };

    const store = new ServerConfigStore({ filePath, env, port: 3000 });
    assert.equal(store.getActiveAiProvider(), 'gemini');
    assert.equal(store.getAiApiKey('gemini').source, 'env');

    // Update active provider to Anthropic with a persisted key
    const updatedStatus = store.update({
      aiProvider: 'anthropic',
      aiApiKeys: { anthropic: 'sk-ant-api03-supersecret-9999' },
      aiModels: { anthropic: 'claude-sonnet-4-20250514' },
      ynabClientId: 'ynab-client-123456',
      ynabClientSecret: 'ynab-secret-abcdef',
      appUrl: 'https://my-clearbasis.example.com/extra/path',
    });

    assert.equal(updatedStatus.ai.activeProvider, 'anthropic');
    assert.equal(updatedStatus.ai.providers.anthropic.configured, true);
    assert.equal(updatedStatus.ai.providers.anthropic.source, 'file');
    assert.equal(updatedStatus.ai.providers.anthropic.maskedKey, 'sk-a••••9999');
    assert.equal(updatedStatus.ynab.configured, true);
    assert.equal(updatedStatus.ynab.maskedClientId, 'ynab••••3456');
    assert.equal(updatedStatus.app.appUrl, 'https://my-clearbasis.example.com');

    // Verify encrypted envelope on disk does NOT contain plaintext keys
    const diskRaw = fs.readFileSync(filePath, 'utf8');
    assert.ok(diskRaw.includes('clearbasis_enc_v1'));
    assert.equal(diskRaw.includes('sk-ant-api03-supersecret-9999'), false);
    assert.equal(diskRaw.includes('ynab-secret-abcdef'), false);

    // Reloading a fresh store instance decrypts transparently
    const reloaded = new ServerConfigStore({ filePath, env, port: 3000 });
    assert.equal(reloaded.getActiveAiProvider(), 'anthropic');
    assert.equal(reloaded.getAiApiKey('anthropic').value, 'sk-ant-api03-supersecret-9999');
    assert.equal(reloaded.getYnabCredentials().clientSecret, 'ynab-secret-abcdef');

    fs.rmSync(path.dirname(filePath), { recursive: true, force: true });
  });

  it('disables server config persistence in production unless CONFIG_ADMIN_SECRET is verified', () => {
    const filePath = makeTempConfigPath('prod.json');

    const prodNoSecret = new ServerConfigStore({
      filePath,
      env: { NODE_ENV: 'production' },
    });
    assert.equal(prodNoSecret.canPersistServerConfig(), false);
    assert.equal(prodNoSecret.verifyAdminSecret('anything'), false);

    const prodWithSecret = new ServerConfigStore({
      filePath,
      env: { NODE_ENV: 'production', CONFIG_ADMIN_SECRET: 'super-strong-admin-token-1234' },
    });
    assert.equal(prodWithSecret.canPersistServerConfig(), true);
    assert.equal(prodWithSecret.requiresAdminSecret(), true);
    assert.equal(prodWithSecret.verifyAdminSecret('wrong'), false);
    assert.equal(prodWithSecret.verifyAdminSecret('super-strong-admin-token-1234'), true);

    fs.rmSync(path.dirname(filePath), { recursive: true, force: true });
  });

  it('resolves client Firebase/Maps precedence and builds BYOK headers without touching localStorage', () => {
    const defaultFb = {
      projectId: 'default-proj',
      apiKey: 'def-key',
      authDomain: 'default.firebaseapp.com',
      appId: '1:1:web:1',
    };
    const envFb = {
      projectId: 'env-proj',
      apiKey: 'env-key',
      authDomain: 'env.firebaseapp.com',
      appId: '1:2:web:2',
    };
    const overrideFb = {
      projectId: 'user-proj',
      apiKey: 'user-key',
      authDomain: 'user.firebaseapp.com',
      appId: '1:3:web:3',
    };

    assert.equal(
      resolveEffectiveFirebaseConfig({ firebase: overrideFb }, envFb, defaultFb).source,
      'override'
    );
    assert.equal(resolveEffectiveFirebaseConfig({}, envFb, defaultFb).source, 'env');
    assert.equal(resolveEffectiveFirebaseConfig({}, {}, defaultFb).source, 'default');
    assert.equal(resolveEffectiveFirebaseConfig({}, {}, null).source, 'none');

    assert.deepEqual(
      resolveEffectiveGoogleMapsKey({ googleMapsApiKey: 'user-maps' }, 'env-maps'),
      { apiKey: 'user-maps', source: 'override' }
    );
    assert.deepEqual(resolveEffectiveGoogleMapsKey({}, 'env-maps'), {
      apiKey: 'env-maps',
      source: 'env',
    });

    const headers = buildAiRequestHeaders(
      { provider: 'openai', apiKey: 'sk-byok-123', model: 'gpt-4.1' },
      { preferredAiProvider: 'gemini' }
    );
    assert.deepEqual(headers, {
      'X-AI-Provider': 'openai',
      'X-AI-Api-Key': 'sk-byok-123',
      'X-AI-Model': 'gpt-4.1',
    });

    const envFile = generateEnvFileContent({
      aiProvider: 'openai',
      aiModel: 'gpt-4.1-mini',
      aiKeys: { openai: 'sk-test' },
      appUrl: 'https://clearbasis.local',
      firebase: overrideFb,
    });
    assert.ok(envFile.includes('AI_PROVIDER="openai"'));
    assert.ok(envFile.includes('OPENAI_API_KEY="sk-test"'));
    assert.ok(envFile.includes('VITE_FIREBASE_PROJECT_ID="user-proj"'));
  });
});
