import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyWorkspace } from '../data/seedData';
import {
  isTanglishText,
  parseConsiliumResponse,
  sendConsiliumMessage,
  type ConsiliumContext,
} from '../services/ai/ConsiliumService';

describe('Consilium language detection & response parsing', () => {
  describe('isTanglishText', () => {
    it('detects Tanglish phrases accurately', () => {
      expect(isTanglishText('nalaki morning 7 mani ku padikanum')).toBe(true);
      expect(isTanglishText('assignment mudikanum')).toBe(true);
      expect(isTanglishText('innaiku evening gym poganum')).toBe(true);
      expect(isTanglishText('notes ready pannanum')).toBe(true);
      expect(isTanglishText('7pm ku call pannu')).toBe(true);
      expect(isTanglishText('konjam rest edukanum')).toBe(true);
    });

    it('does not flag standard or misspelled English as Tanglish', () => {
      expect(isTanglishText('Finish my DBMS lab record tommorow mrng at 9am')).toBe(false);
      expect(isTanglishText('I has a meeting at 3pm today')).toBe(false);
      expect(isTanglishText('Call Anna at 5pm')).toBe(false);
      expect(isTanglishText('Buy garlic naan and curry')).toBe(false);
      expect(isTanglishText('Explain Big-O time complexity with examples')).toBe(false);
    });
  });

  describe('parseConsiliumResponse', () => {
    it('parses raw JSON with English grammar corrections and actions', () => {
      const raw = JSON.stringify({
        reply: 'Got it! I cleaned up the spelling and added your task.',
        grammarCorrections: [
          {
            original: 'tommorow mrng',
            corrected: 'tomorrow morning',
            note: 'Spelling',
          },
        ],
        actions: [
          {
            type: 'create_task',
            summary: 'Create task: Finish DBMS lab record',
            payload: { title: 'Finish DBMS lab record', dueTime: '09:00' },
          },
        ],
      });

      const res = parseConsiliumResponse(
        raw,
        'Finish DBMS lab record tommorow mrng at 9am'
      );
      expect(res.reply).toBe('Got it! I cleaned up the spelling and added your task.');
      expect(res.grammarCorrections).toEqual([
        {
          original: 'tommorow mrng',
          corrected: 'tomorrow morning',
          note: 'Spelling',
          reason: 'Spelling',
        },
      ]);
      expect(res.actions).toHaveLength(1);
      expect(res.actions[0].type).toBe('create_task');
    });

    it('parses markdown-fenced JSON and embedded JSON objects', () => {
      const fenced = '```json\n{"reply":"All set!","actions":[],"grammarCorrections":[]}\n```';
      expect(parseConsiliumResponse(fenced)).toEqual({
        reply: 'All set!',
        actions: [],
        grammarCorrections: [],
      });

      const embedded =
        'Sure, here is the structured output:\n{"reply":"Updated it.","actions":[],"grammarCorrections":[]}\nHope that helps!';
      expect(parseConsiliumResponse(embedded)).toEqual({
        reply: 'Updated it.',
        actions: [],
        grammarCorrections: [],
      });
    });

    it('falls back safely to pure prose when Gemini returns non-JSON text', () => {
      const prose =
        'Big-O notation describes the upper bound of an algorithm’s runtime growth.';
      expect(parseConsiliumResponse(prose, 'Explain Big-O notation')).toEqual({
        reply: prose,
        actions: [],
        grammarCorrections: [],
      });
    });

    it('strips false-positive grammar corrections on Tanglish inputs unless translation is explicitly requested', () => {
      const modelOutputWithFalsePositive = JSON.stringify({
        reply: 'Added your study reminder for tomorrow at 7:00 AM!',
        grammarCorrections: [
          {
            original: 'nalaki morning 7 mani ku padikanum',
            corrected: 'Study tomorrow morning at 7:00 AM',
            note: 'Grammar',
          },
          {
            original: 'padikanum',
            corrected: 'need to study',
            note: 'Spelling',
          },
        ],
        actions: [
          {
            type: 'create_task',
            summary: 'Create task: Nalaki morning 7 mani ku padikanum',
            payload: { title: 'Nalaki morning 7 mani ku padikanum', dueTime: '07:00' },
          },
        ],
      });

      const preserved = parseConsiliumResponse(
        modelOutputWithFalsePositive,
        'nalaki morning 7 mani ku padikanum'
      );
      expect(preserved.grammarCorrections).toEqual([]);
      expect(preserved.actions).toHaveLength(1);

      const translated = parseConsiliumResponse(
        modelOutputWithFalsePositive,
        'nalaki morning 7 mani ku padikanum, translate this to English'
      );
      expect(translated.grammarCorrections).toHaveLength(2);
    });
  });

  describe('sendConsiliumMessage model fallback & language preservation', () => {
    const emptyWorkspace = createEmptyWorkspace();
    const baseContext: ConsiliumContext = {
      tasks: emptyWorkspace.tasks,
      projects: emptyWorkspace.projects,
      preferences: emptyWorkspace.preferences,
      googleEvents: [],
      todayKey: '2026-04-01',
    };

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    it('uses gemini-3.8-flash by default without duplicate models/ and returns English grammar corrections', async () => {
      vi.stubEnv('VITE_GEMINI_API_KEY', 'test-gemini-key');
      const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        reply: 'Added your task with corrected spelling.',
                        grammarCorrections: [
                          {
                            original: 'asignmnt',
                            corrected: 'assignment',
                            note: 'Spelling',
                          },
                        ],
                        actions: [
                          {
                            type: 'create_task',
                            summary: 'Create task: Finish assignment',
                            payload: { title: 'Finish assignment' },
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const res = await sendConsiliumMessage(
        'Finish my asignmnt today',
        [],
        baseContext
      );

      expect(res.modelUsed).toBe('gemini-3.8-flash');
      expect(res.grammarCorrections).toEqual([
        { original: 'asignmnt', corrected: 'assignment', note: 'Spelling', reason: 'Spelling' },
      ]);
      expect(res.actions).toHaveLength(1);
      const calledUrl = String(fetchSpy.mock.calls[0]?.[0]);
      expect(calledUrl).toContain('/v1beta/models/gemini-3.8-flash:generateContent');
      expect(calledUrl).not.toContain('models/models/');
    });

    it('falls back through gemini-3.8-flash -> gemini-3.6-flash -> gemini-3.5-flash-lite and preserves Tanglish input', async () => {
      vi.stubEnv('VITE_GEMINI_API_KEY', 'test-gemini-key');
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValueOnce(new Response('Model unavailable', { status: 404 }))
        .mockResolvedValueOnce(new Response('Rate limited', { status: 429 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          reply: 'Seri! Tomorrow 7:00 AM ku study reminder add panniten.',
                          grammarCorrections: [
                            {
                              original: 'padikanum',
                              corrected: 'need to study',
                              note: 'Translation',
                            },
                          ],
                          actions: [
                            {
                              type: 'create_task',
                              summary: 'Create task: Nalaki morning 7 mani ku padikanum',
                              payload: {
                                title: 'Nalaki morning 7 mani ku padikanum',
                                dueTime: '07:00',
                              },
                            },
                          ],
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );

      const res = await sendConsiliumMessage(
        'nalaki morning 7 mani ku padikanum',
        [],
        baseContext
      );

      expect(fetchSpy).toHaveBeenCalledTimes(3);
      expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/v1beta/models/gemini-3.8-flash:generateContent');
      expect(String(fetchSpy.mock.calls[1]?.[0])).toContain('/v1beta/models/gemini-3.6-flash:generateContent');
      expect(String(fetchSpy.mock.calls[2]?.[0])).toContain('/v1beta/models/gemini-3.5-flash-lite:generateContent');
      expect(res.modelUsed).toBe('gemini-3.5-flash-lite');
      expect(res.grammarCorrections).toEqual([]);
      expect(res.actions).toHaveLength(1);
      expect(res.actions[0].payload.title).toBe('Nalaki morning 7 mani ku padikanum');
    });
  });
});
