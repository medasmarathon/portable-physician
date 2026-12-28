import Anthropic from '@anthropic-ai/sdk';

import { caseText, facilityText, knownSources } from '../context';
import {
  EvidenceUnavailableError,
  isTrustedHost,
  SEARCH_FILTERS,
  SourceRegistry,
  webSource,
  type PubMed,
  type SearchFilter,
} from '../evidence';
import { apiSystemPrompt, submitToolName, taskPrompt } from '../prompts';
import { jsonSchemaFor, outputSchemas, type Task, type TaskOutput } from '../schemas';
import type { Case, Facility, Patient } from '../types';
import { reviewOutput, type Review } from '../validate';

type Beta = Anthropic.Beta.Messages.BetaMessageParam;
type Block = Anthropic.Beta.Messages.BetaContentBlock;

export const MODELS = [
  { id: 'claude-opus-5-6', label: 'Claude Opus 5.6', note: 'Strongest reasoning' },
  { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6', note: 'About half the cost' },
] as const;
export type ModelId = (typeof MODELS)[number]['id'];

export type EngineRequest<T extends Task> = {
  task: T;
  case: Case;
  patient: Patient;
  facility: Facility;
  signal: AbortSignal;
  onProgress: (message: string) => void;
};

/** An error whose message is written for the physician. */
export class EngineError extends Error {}

const MAX_TURNS = 14;
const MAX_CORRECTIONS = 2;
const MAX_RESENDS = 2;

const searchTool: Anthropic.Beta.Messages.BetaTool = {
  name: 'search_pubmed',
  description:
    'Search PubMed and read abstracts. Returns up to 6 articles with the ref to cite, title, journal, year, publication type and abstract. Retracted articles are removed. Use concise clinical terms or MeSH, e.g. "community-acquired pneumonia AND adult AND outpatient antibiotic". Never include patient identifiers. If a filter returns nothing, broaden the terms or use "any".',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      filter: { type: 'string', enum: [...SEARCH_FILTERS], description: 'Publication type to look for.' },
    },
    required: ['query', 'filter'],
    additionalProperties: false,
  },
};

export class ClaudeEngine {
  constructor(
    private readonly client: Anthropic,
    private readonly pubmed: PubMed,
    private readonly options: { model: ModelId; webSearch: boolean },
  ) {}

  async run<T extends Task>(request: EngineRequest<T>): Promise<Review<T>> {
    try {
      return await this.loop(request);
    } catch (error) {
      if (request.signal.aborted) throw error;
      throw explain(error);
    }
  }

  private async loop<T extends Task>({ task, case: c, patient, facility, signal, onProgress }: EngineRequest<T>): Promise<Review<T>> {
    const known = knownSources(c);
    const registry = new SourceRegistry(known);
    const submitName = submitToolName(task);
    const messages: Beta[] = [
      {
        role: 'user',
        content: `${taskPrompt(task)}\n\n${caseText(c, patient, { includeScreen: task === 'report', knownSources: known })}\n\nWhen ready, call ${submitName}.`,
      },
    ];

    let corrections = 0;
    let resends = 0;
    let best: Review<T> | null = null;

    for (let turn = 0; turn < MAX_TURNS; turn++) {
      onProgress(turn === 0 ? 'Reading the case' : 'Weighing the evidence');
      const message = await this.send(task, facility, messages, signal, onProgress);

      if (message.stop_reason === 'refusal') {
        throw new EngineError('The AI declined this request. Rephrase the case notes, or continue without a suggestion.');
      }
      if (message.stop_reason === 'schema_enforcement_failed') {
        if (resends++ < MAX_RESENDS) continue;
        throw new EngineError('The AI could not produce a usable answer. Try again.');
      }
      if (message.stop_reason === 'max_tokens' || message.stop_reason === 'model_context_window_exceeded') {
        throw new EngineError('The answer was too long and got cut off. Try again.');
      }

      collectWebSources(message.content, registry);
      messages.push({ role: 'assistant', content: message.content });

      if (message.stop_reason === 'pause_turn') continue;
      if (message.stop_reason !== 'tool_use') {
        if (resends++ >= MAX_RESENDS) throw new EngineError('The AI ended without giving a suggestion. Try again.');
        messages.push({ role: 'user', content: `Call ${submitName} now with your answer.` });
        continue;
      }

      const calls = message.content.filter((b) => b.type === 'tool_use');
      const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      const searches = calls.filter((b) => b.name === searchTool.name);
      const submissions = calls.filter((b) => b.name === submitName);

      results.push(...(await Promise.all(searches.map((b) => this.search(b, registry, signal, onProgress)))));

      for (const call of submissions) {
        onProgress('Checking the sources');
        const parsed = outputSchemas[task].safeParse(call.input);
        const problems: string[] = [];
        if (parsed.success) {
          const review = reviewOutput(task, parsed.data as TaskOutput[T], facility, registry);
          best = review;
          if (!review.problems.length || corrections >= MAX_CORRECTIONS) return review;
          problems.push(...review.problems);
        } else {
          problems.push(...parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
          if (corrections >= MAX_CORRECTIONS) throw new EngineError('The AI could not produce a usable answer. Try again.');
        }
        corrections++;
        results.push({
          type: 'tool_result',
          tool_use_id: call.id,
          is_error: true,
          content: `Not accepted. Fix these points, searching again if needed, then resubmit the complete answer:\n${problems.map((p) => `- ${p}`).join('\n')}`,
        });
      }

      for (const call of calls) {
        if (results.some((r) => r.tool_use_id === call.id)) continue;
        results.push({ type: 'tool_result', tool_use_id: call.id, is_error: true, content: `Unknown tool. Use ${submitName} to answer.` });
      }
      messages.push({ role: 'user', content: results });
    }

    if (best) return best;
    throw new EngineError('The AI took too many steps without an answer. Try again.');
  }

  private async send(
    task: Task,
    facility: Facility,
    messages: Beta[],
    signal: AbortSignal,
    onProgress: (message: string) => void,
  ): Promise<Anthropic.Beta.Messages.BetaMessage> {
    const { model, webSearch } = this.options;
    const stream = this.client.beta.messages.stream(
      {
        model,
        max_tokens: 32000,
        betas: ['server-side-fallback-2026-07-01'],
        // If a safety classifier wrongly declines a clinical request, the API retries it on another model.
        fallbacks: 'default',
        output_config: { effort: task === 'check' ? 'medium' : 'high' },
        system: [
          { type: 'text', text: apiSystemPrompt(webSearch) },
          { type: 'text', text: facilityText(facility), cache_control: { type: 'ephemeral' } },
        ],
        cache_control: { type: 'ephemeral' },
        tools: [
          searchTool,
          ...(webSearch
            ? [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: 4, allowed_callers: ['direct' as const] }]
            : []),
          {
            name: submitToolName(task),
            description: 'Give the physician your final answer. Call once, after retrieving the evidence you cite.',
            strict: true,
            input_schema: jsonSchemaFor(task),
          },
        ],
        messages,
      },
      { signal },
    );
    stream.on('streamEvent', (event) => {
      if (event.type !== 'content_block_start') return;
      const block = event.content_block;
      if (block.type === 'server_tool_use') onProgress('Searching guidelines');
      if (block.type === 'tool_use' && block.name === submitToolName(task)) onProgress('Writing the suggestion');
    });
    return stream.finalMessage();
  }

  private async search(
    call: Anthropic.Beta.Messages.BetaToolUseBlock,
    registry: SourceRegistry,
    signal: AbortSignal,
    onProgress: (message: string) => void,
  ): Promise<Anthropic.Beta.Messages.BetaToolResultBlockParam> {
    const input = call.input as { query?: unknown; filter?: unknown };
    const fail = (content: string) => ({ type: 'tool_result' as const, tool_use_id: call.id, is_error: true, content });
    if (typeof input.query !== 'string' || !input.query.trim()) return fail('query is required.');
    const filter = SEARCH_FILTERS.includes(input.filter as SearchFilter) ? (input.filter as SearchFilter) : 'any';
    onProgress(`Searching PubMed: ${input.query}`);
    try {
      const found = await this.pubmed.search(input.query, filter, signal);
      found.forEach((s) => registry.add(s));
      const content = found.length
        ? found.map((s) => `ref: ${s.ref}\ntitle: ${s.title}\n${s.publisher} ${s.year} | ${s.kind}\n${s.abstract || '(no abstract)'}`).join('\n\n')
        : 'No articles found. Broaden the terms or change the filter.';
      return { type: 'tool_result', tool_use_id: call.id, content };
    } catch (error) {
      if (signal.aborted || !(error instanceof EvidenceUnavailableError)) throw error;
      return fail(`${error.message} Use other retrieved sources, or try once more.`);
    }
  }
}

function collectWebSources(content: Block[], registry: SourceRegistry) {
  for (const block of content) {
    if (block.type !== 'web_search_tool_result' || !Array.isArray(block.content)) continue;
    for (const result of block.content) {
      if (isTrustedHost(result.url)) registry.add(webSource(result.url, result.title, result.page_age?.match(/\b\d{4}\b/)?.[0]));
    }
  }
}

function explain(error: unknown): Error {
  if (error instanceof EngineError) return error;
  if (error instanceof EvidenceUnavailableError) return new EngineError(`${error.message} Suggestions need evidence, so none was made.`);
  if (error instanceof Anthropic.AuthenticationError) return new EngineError('Your Claude API key was not accepted. Check it in Settings.');
  if (error instanceof Anthropic.PermissionDeniedError) return new EngineError('This API key does not have access to the selected model. Choose another in Settings.');
  if (error instanceof Anthropic.RateLimitError) return new EngineError('Your Claude account is at its rate limit. Wait a minute and try again.');
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) {
    return new EngineError('Your Claude API credit has run out. Add credit in the Claude Console, or use your AI app instead.');
  }
  if (error instanceof Anthropic.BadRequestError && /web search/i.test(error.message)) {
    return new EngineError('Web search is turned off for your Claude organisation. Turn off guideline web search in Settings, or enable it in the Claude Console.');
  }
  if (error instanceof Anthropic.APIConnectionError) return new EngineError('No connection to Claude. Check the network and try again.');
  if (error instanceof Anthropic.APIError) return new EngineError(`Claude could not answer (${error.status ?? 'connection lost'}). Try again.`);
  return new EngineError(`Something went wrong: ${error instanceof Error ? error.message : String(error)}`);
}
