/**
 * Stands in for Claude while the iPhone app is tested: `npx tsx tests/ios/claude-server.mjs`.
 * The app searches the real PubMed. GET /seen says what the app has sent so far.
 */
import { createServer } from 'node:http';

import { toEventStream, toolUse } from '../fake-claude.ts';
import { answerFor } from '../scripted-answers.ts';

const PORT = 8787;
const seen = { answered: [], identifying: false, searchFoundGuideline: false };

const json = (res, value) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));

createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    if (req.url === '/seen') return json(res, seen);
    if (req.url.includes('/v1/models/')) return json(res, { type: 'model', id: 'claude-opus-5-6' });
    const body = JSON.parse(raw);
    const history = JSON.stringify(body.messages);
    const searched = history.includes('tool_result');
    const submit = body.tools.find((t) => t.name.startsWith('submit_')).name;
    seen.identifying ||= /Jane|Hillside/.test(raw);
    if (searched) {
      seen.answered.push(submit);
      seen.searchFoundGuideline ||= history.includes('PMID:31573350');
    }
    const block = searched ? toolUse('t2', submit, answerFor(submit, body)) : toolUse('t1', 'search_pubmed', { query: '31573350[uid]', filter: 'any' });
    res.writeHead(200, { 'content-type': 'text/event-stream' }).end(toEventStream({ stop_reason: 'tool_use', content: [block] }));
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Listening on ${PORT}`));
