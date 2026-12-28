import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { ClaudeEngine } from '../../src/core/engine/claude';
import { acceptHandoff, buildHandoff, extractJson } from '../../src/core/engine/handoff';
import { PubMed } from '../../src/core/evidence';
import type { Task } from '../../src/core/schemas';
import { toEventStream, toolUse, type FakeMessage } from '../fake-claude';
import { article, checkAnswer, facility, GUIDELINE_TITLE, makeCase, medicineAnswer, patient } from '../fixtures';

const pubmed = () =>
  new PubMed(async (url) => {
    if (url.includes('esearch')) return new Response(JSON.stringify({ esearchresult: { idlist: ['31573350'] } }));
    return new Response(article('31573350', GUIDELINE_TITLE, ['Practice Guideline']));
  }, 0);

function setup(replies: (FakeMessage | number)[]) {
  const requests: { headers: Headers; body: Record<string, any> }[] = [];
  const client = new Anthropic({
    apiKey: 'test',
    maxRetries: 0,
    fetch: async (_url, init) => {
      requests.push({ headers: new Headers(init?.headers as HeadersInit), body: JSON.parse(String(init?.body)) });
      const reply = replies.shift();
      if (reply === undefined) throw new Error('unexpected request');
      if (typeof reply === 'number') {
        return new Response(JSON.stringify({ type: 'error', error: { type: 'x', message: 'nope' } }), { status: reply, headers: { 'content-type': 'application/json' } });
      }
      return new Response(toEventStream(reply), { headers: { 'content-type': 'text/event-stream' } });
    },
  });
  const engine = new ClaudeEngine(client, pubmed(), { model: 'claude-opus-5-6', webSearch: true });
  const run = <T extends Task>(task: T) =>
    engine.run({ task, case: makeCase(), patient, facility, signal: new AbortController().signal, onProgress: () => {} });
  return { run, requests };
}

const search: FakeMessage = { stop_reason: 'tool_use', content: [toolUse('t1', 'search_pubmed', { query: 'pneumonia adult', filter: 'guideline' })] };

describe('Claude engine', () => {
  it('searches, then returns a sourced answer', async () => {
    const { run, requests } = setup([search, { stop_reason: 'tool_use', content: [toolUse('t2', 'submit_check', checkAnswer)] }]);
    const review = await run('check');
    expect(review.output.items).toHaveLength(2);
    expect(review.sources[0]!.ref).toBe('PMID:31573350');

    const first = requests[0]!;
    expect(first.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(first.body).toMatchObject({ model: 'claude-opus-5-6', fallbacks: 'default', stream: true });
    expect(first.body.tool_choice).toBeUndefined();
    expect(JSON.stringify(first.body)).not.toContain('Jane');
    expect(requests[1]!.body.messages.at(-1).content[0].content).toContain('ref: PMID:31573350');
    // The conversation is only ever appended to.
    expect(requests[1]!.body.messages[0]).toEqual(first.body.messages[0]);
  });

  it('refuses an answer given from memory until it cites something retrieved', async () => {
    const fromMemory = { stop_reason: 'tool_use', content: [toolUse('t0', 'submit_medicine', medicineAnswer)] };
    const { run, requests } = setup([fromMemory, search, { stop_reason: 'tool_use', content: [toolUse('t2', 'submit_medicine', medicineAnswer)] }]);
    const review = await run('medicine');
    const correction = requests[1]!.body.messages.at(-1).content[0];
    expect(correction.is_error).toBe(true);
    expect(correction.content).toContain('was not retrieved');
    expect(review.output.items).toHaveLength(1);
  });

  it('withholds unsourced items when the AI never finds evidence', async () => {
    const memory = () => ({ stop_reason: 'tool_use', content: [toolUse('t0', 'submit_medicine', medicineAnswer)] });
    const review = await setup([memory(), memory(), memory()]).run('medicine');
    expect(review.output.items).toHaveLength(0);
    expect(review.withheld).toEqual(['Doxycycline']);
  });

  it('accepts trusted web results and not others', async () => {
    const web = (url: string): FakeMessage => ({
      stop_reason: 'pause_turn',
      content: [
        { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } },
        { type: 'web_search_tool_result', tool_use_id: 's1', content: [{ type: 'web_search_result', url, title: 'Pneumonia in adults guideline', encrypted_content: 'x', page_age: 'May 2, 2024' }] },
      ],
    });
    const cite = (ref: string) => ({
      stop_reason: 'tool_use',
      content: [toolUse('t2', 'submit_check', { ...checkAnswer, items: [{ ...checkAnswer.items[0]!, evidence: [{ ref, title: 'Pneumonia in adults guideline', supports: 's' }] }] })],
    });
    const good = 'https://www.nice.org.uk/guidance/ng138';
    expect((await setup([web(good), cite(good)]).run('check')).sources[0]).toMatchObject({ publisher: 'nice.org.uk', year: '2024' });
    const bad = 'https://myhealthblog.example/pneumonia';
    expect((await setup([web(bad), cite(bad), cite(bad), cite(bad)]).run('check')).output.items).toHaveLength(0);
  });

  it('asks again when the AI answers in text', async () => {
    const { run, requests } = setup([
      search,
      { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Check the respiratory rate.' }] },
      { stop_reason: 'tool_use', content: [toolUse('t2', 'submit_check', checkAnswer)] },
    ]);
    await run('check');
    expect(requests[2]!.body.messages.at(-1).content).toContain('submit_check');
  });

  it('explains failures in plain words', async () => {
    await expect(setup([401]).run('check')).rejects.toThrow('API key was not accepted');
    await expect(setup([429]).run('check')).rejects.toThrow('rate limit');
    await expect(setup([{ stop_reason: 'refusal', content: [] }]).run('check')).rejects.toThrow('declined');
  });
});

describe('handoff', () => {
  const signal = new AbortController().signal;

  it('builds a prompt without identifiers', () => {
    const prompt = buildHandoff('check', makeCase(), patient, facility);
    expect(prompt).toContain('PATIENT CHECK');
    expect(prompt).toContain('"additionalProperties":false');
    expect(prompt).not.toMatch(/Jane|Hillside/);
  });

  it('confirms cited articles in PubMed', async () => {
    const reply = `Here you go:\n\`\`\`json\n${JSON.stringify(checkAnswer)}\n\`\`\``;
    const review = await acceptHandoff('check', reply, makeCase(), facility, pubmed(), signal);
    expect(review.sources[0]!.status).toBe('confirmed');
    expect(review.output.items).toHaveLength(2);
  });

  it('rejects a real article number under an invented title', async () => {
    const faked = structuredClone(checkAnswer);
    faked.items[0]!.evidence = [{ ...faked.items[0]!.evidence[0]!, title: 'Bedside tachypnoea thresholds in primary care' }];
    const review = await acceptHandoff('check', JSON.stringify(faked), makeCase(), facility, pubmed(), signal);
    expect(review.withheld).toEqual(['Respiratory rate']);
  });

  it('reports a reply for the wrong action', async () => {
    await expect(acceptHandoff('test', JSON.stringify(checkAnswer), makeCase(), facility, pubmed(), signal)).rejects.toThrow('expected format');
    expect(() => extractJson('sorry, no')).toThrow('No answer was found');
  });
});
