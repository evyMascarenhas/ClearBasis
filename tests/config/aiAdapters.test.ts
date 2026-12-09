import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { Request } from 'express';
import { AnthropicAdapter } from '../../server/ai/anthropicAdapter.ts';
import { GeminiAdapter } from '../../server/ai/geminiAdapter.ts';
import { OpenAiAdapter } from '../../server/ai/openaiAdapter.ts';
import {
  formatAiProviderError,
  resolveAiProviderForRequest,
} from '../../server/ai/providerFactory.ts';
import { AiProviderError } from '../../server/ai/types.ts';
import { ServerConfigStore } from '../../server/config/configStore.ts';

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Pluggable Multi-Provider AI Adapters & Factory', () => {
  describe('OpenAiAdapter', () => {
    it('sends Responses API web_search_preview request and extracts url_citation sources', async () => {
      let capturedUrl = '';
      let capturedAuth = '';
      let capturedBody: Record<string, unknown> = {};

      const adapter = new OpenAiAdapter({
        apiKey: 'sk-test-openai',
        model: 'gpt-4.1-mini',
        fetchImpl: async (url, init) => {
          capturedUrl = String(url);
          capturedAuth = (init?.headers as Record<string, string>).Authorization;
          capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return mockJsonResponse(200, {
            output: [
              {
                type: 'message',
                content: [
                  {
                    type: 'output_text',
                    text: '{"estimatedMedian": 650000}',
                    annotations: [
                      {
                        type: 'url_citation',
                        title: 'Centris Listing',
                        url: 'https://www.centris.ca/en/listing/123',
                      },
                    ],
                  },
                ],
              },
            ],
          });
        },
      });

      const result = await adapter.searchMarketComps({
        systemInstruction: 'Return JSON',
        userPrompt: 'Find comps in Quebec',
      });

      assert.equal(capturedUrl, 'https://api.openai.com/v1/responses');
      assert.equal(capturedAuth, 'Bearer sk-test-openai');
      assert.equal(capturedBody.model, 'gpt-4.1-mini');
      assert.equal(result.provider, 'openai');
      assert.equal(result.usedWebSearch, true);
      assert.equal(result.rawText, '{"estimatedMedian": 650000}');
      assert.equal(result.sources.length, 1);
      assert.equal(result.sources[0].uri, 'https://www.centris.ca/en/listing/123');
    });

    it('encodes PDFs as input_file and images as input_image for multimodal extraction', async () => {
      let sentContent: Array<Record<string, unknown>> = [];

      const adapter = new OpenAiAdapter({
        apiKey: 'sk-test-openai',
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as {
            input: Array<{ content: Array<Record<string, unknown>> }>;
          };
          sentContent = body.input[0].content;
          return mockJsonResponse(200, { output_text: '{"summary":"ok","extractedFields":[]}' });
        },
      });

      const res = await adapter.extractDocuments({
        promptText: 'Extract fields',
        parts: [
          {
            kind: 'binary',
            fileName: 'tax.pdf',
            mimeType: 'application/pdf',
            base64Data: 'JVBERi0=',
          },
          {
            kind: 'binary',
            fileName: 'receipt.png',
            mimeType: 'image/png',
            base64Data: 'iVBORw==',
          },
        ],
      });

      assert.ok(sentContent.some((c) => c.type === 'input_file' && c.filename === 'tax.pdf'));
      assert.ok(sentContent.some((c) => c.type === 'input_image'));
      assert.equal(res.provider, 'openai');
      assert.ok(res.rawText.includes('"summary":"ok"'));
    });

    it('maps HTTP 401 and 429 into typed AiProviderError codes', async () => {
      const badKey = new OpenAiAdapter({
        apiKey: 'sk-bad',
        fetchImpl: async () => mockJsonResponse(401, { error: { message: 'Invalid API key' } }),
      });
      await assert.rejects(
        () => badKey.testConnection(),
        (err: unknown) => err instanceof AiProviderError && err.code === 'AUTH_INVALID'
      );

      const rateLimited = new OpenAiAdapter({
        apiKey: 'sk-limit',
        fetchImpl: async () => mockJsonResponse(429, { error: { message: 'Rate limit' } }),
      });
      await assert.rejects(
        () => rateLimited.testConnection(),
        (err: unknown) => err instanceof AiProviderError && err.code === 'RATE_LIMITED'
      );
    });
  });

  describe('AnthropicAdapter', () => {
    it('sends Claude Messages API with web_search_20250305 and extracts citations', async () => {
      let capturedHeaders: Record<string, string> = {};

      const adapter = new AnthropicAdapter({
        apiKey: 'sk-ant-test',
        model: 'claude-sonnet-4-20250514',
        fetchImpl: async (_url, init) => {
          capturedHeaders = init?.headers as Record<string, string>;
          return mockJsonResponse(200, {
            content: [
              {
                type: 'web_search_tool_result',
                content: [{ title: 'Realtor.ca', url: 'https://www.realtor.ca/real-estate/1' }],
              },
              {
                type: 'text',
                text: '{"estimatedMedian": 700000}',
              },
            ],
          });
        },
      });

      const res = await adapter.searchMarketComps({
        systemInstruction: 'Return JSON',
        userPrompt: 'Find comps in Montreal',
      });

      assert.equal(capturedHeaders['x-api-key'], 'sk-ant-test');
      assert.equal(capturedHeaders['anthropic-version'], '2023-06-01');
      assert.equal(res.provider, 'anthropic');
      assert.equal(res.sources.length, 1);
      assert.equal(res.sources[0].uri, 'https://www.realtor.ca/real-estate/1');
    });

    it('encodes PDFs as native document blocks and maps HTTP 529 to UNAVAILABLE', async () => {
      let sentContent: Array<Record<string, unknown>> = [];

      const adapter = new AnthropicAdapter({
        apiKey: 'sk-ant-test',
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as {
            messages: Array<{ content: Array<Record<string, unknown>> }>;
          };
          sentContent = body.messages[0].content;
          return mockJsonResponse(200, {
            content: [{ type: 'text', text: '{"summary":"claude ok"}' }],
          });
        },
      });

      const res = await adapter.extractDocuments({
        promptText: 'Extract fields',
        parts: [
          {
            kind: 'binary',
            fileName: 'notary.pdf',
            mimeType: 'application/pdf',
            base64Data: 'JVBERi0=',
          },
        ],
      });

      assert.ok(sentContent.some((c) => c.type === 'document'));
      assert.equal(res.rawText, '{"summary":"claude ok"}');

      const overloaded = new AnthropicAdapter({
        apiKey: 'sk-ant-test',
        fetchImpl: async () => mockJsonResponse(529, { error: { message: 'Overloaded' } }),
      });
      await assert.rejects(
        () => overloaded.testConnection(),
        (err: unknown) => err instanceof AiProviderError && err.code === 'UNAVAILABLE'
      );
    });
  });

  describe('resolveAiProviderForRequest & formatAiProviderError', () => {
    it('prioritizes per-request BYOK headers over server config defaults', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearbasis-ai-'));
      const store = new ServerConfigStore({
        filePath: path.join(dir, 'cfg.json'),
        env: { GEMINI_API_KEY: 'AIzaServerGemini' },
      });

      const serverResolved = resolveAiProviderForRequest(
        { headers: {} } as unknown as Request,
        store
      );
      assert.equal(serverResolved.id, 'gemini');

      const byokResolved = resolveAiProviderForRequest(
        {
          headers: {
            'x-ai-provider': 'anthropic',
            'x-ai-api-key': 'sk-ant-byok',
            'x-ai-model': 'claude-3-5-haiku-latest',
          },
        } as unknown as Request,
        store
      );
      assert.equal(byokResolved.id, 'anthropic');
      assert.equal(byokResolved.model, 'claude-3-5-haiku-latest');

      const missingErr = formatAiProviderError(
        new AiProviderError('openai', 'MISSING_KEY', 503, 'missing'),
        true,
        'market'
      );
      assert.equal(missingErr.status, 503);
      assert.ok(missingErr.error.includes('OpenAI (ChatGPT)'));

      fs.rmSync(dir, { recursive: true, force: true });
    });
  });

  describe('GeminiAdapter', () => {
    it('upgrades retired gemini-2.5-flash to gemini-4-hydrogen and falls back to gemini-3.5-flash-lite on 404/429', async () => {
      const attemptedModels: string[] = [];
      const adapter = new GeminiAdapter({
        apiKey: 'AIzaTestKey',
        model: 'gemini-2.5-flash',
        loadSdk: async () =>
          ({
            GoogleGenAI: class {
              models = {
                generateContent: async (params: { model: string }) => {
                  attemptedModels.push(params.model);
                  if (params.model === 'gemini-4-hydrogen') {
                    throw new Error('429 RESOURCE_EXHAUSTED');
                  }
                  return { text: '{"summary":"ok","extractedFields":[]}' };
                },
              };
            },
          }) as unknown as typeof import('@google/genai'),
      });

      assert.equal(adapter.model, 'gemini-4-hydrogen');
      const result = await adapter.extractDocuments({
        promptText: 'Extract fields',
        parts: [{ kind: 'text', fileName: 'tax.txt', mimeType: 'text/plain', text: 'Tax $2,800' }],
      });

      assert.deepEqual(attemptedModels, ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
      assert.equal(result.model, 'gemini-3.5-flash-lite');
      assert.ok(result.rawText.includes('"summary":"ok"'));
    });
  });
});
