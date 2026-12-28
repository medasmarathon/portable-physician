import { expect, test, type Page } from '@playwright/test';

import { toEventStream, toolUse } from '../fake-claude';
import { article, checkAnswer, GUIDELINE_TITLE } from '../fixtures';
import { answerFor, type Body } from '../scripted-answers';

/** The real app and the real Claude SDK, with the two outside services replaced. */

async function mockServices(page: Page) {
  const requests: Body[] = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://api.anthropic.com/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (request.url().includes('/v1/models/')) return route.fulfill({ json: { type: 'model', id: 'claude-opus-5-6' }, headers: cors });
    const body = request.postDataJSON() as Body;
    requests.push(body);
    const submit = body.tools.find((t) => t.name.startsWith('submit_'))!.name;
    const searched = JSON.stringify(body.messages).includes('tool_result');
    return route.fulfill({
      headers: { ...cors, 'content-type': 'text/event-stream' },
      body: toEventStream({
        stop_reason: 'tool_use',
        content: [searched ? toolUse('t2', submit, answerFor(submit, body)) : toolUse('t1', 'search_pubmed', { query: 'community-acquired pneumonia adult', filter: 'guideline' })],
      }),
    });
  });
  await page.route('https://eutils.ncbi.nlm.nih.gov/**', (route) =>
    route.fulfill(
      route.request().url().includes('esearch')
        ? { json: { esearchresult: { idlist: ['31573350'] } }, headers: cors }
        : { body: article('31573350', GUIDELINE_TITLE, ['Practice Guideline']), headers: { ...cors, 'content-type': 'text/xml' } },
    ),
  );
  return requests;
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true }).filter({ visible: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: false });

const storedCaseStatuses = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        indexedDB.open('portable-physician').onsuccess = (opened) => {
          const db = (opened.target as IDBOpenDBRequest).result;
          db.transaction('cases').objectStore('cases').getAll().onsuccess = (read) => {
            db.close();
            resolve((read.target as IDBRequest<{ status: string }[]>).result.map((c) => c.status));
          };
        };
      }),
  );

async function setUpFacility(page: Page) {
  await page.goto('/');
  await button(page, 'I understand').click();
  await button(page, 'Add a facility').click();
  await field(page, 'Facility name').fill('Hillside Clinic');
  await button(page, 'Continue to medicines and tests').click();
  await field(page, 'Add medicines').fill('Doxycycline tablet 100 mg\nAmoxicillin capsule 250 mg, 500 mg\nAmlodipine pill 5mg, pill 10mg');
  await expect(page.getByText('5 mg  ·  10 mg')).toBeVisible();
  await shot(page, '01-facility');
  await button(page, 'Add 3 items').click();
  await field(page, 'Add tests and procedures').fill('Full blood count\nChest X-ray\nECG');
  await button(page, 'Add 3 items').click();
  await button(page, 'Done').click();
}

async function startCase(page: Page) {
  await page.getByRole('tab', { name: 'Cases' }).click();
  await button(page, 'Start a case').click();
  await field(page, 'Name or record number').fill('Jane Example');
  await field(page, 'Age (years)').fill('46');
  await field(page, 'Weight (kg)').fill('62');
  await button(page, 'Female').click();
  await field(page, 'Allergies').fill('Penicillin (rash)');
  await field(page, 'Why are they here?').fill('Jane Example has had fever and a productive cough for 3 days');
  await button(page, 'Start case').click();
}

test('full routine with Claude connected', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = await mockServices(page);
  await setUpFacility(page);

  await page.getByRole('tab', { name: 'Settings' }).click();
  await button(page, 'Claude, directly').click();
  await field(page, 'API key').fill('sk-ant-test-1234');
  await button(page, 'Connect').click();
  await expect(page.getByText('Connected with the key ending in 1234.')).toBeVisible();
  await shot(page, '02-settings');

  await startCase(page);

  // Patient check: only checks, each saying what it tells apart and why.
  await expect(page.getByText('Respiratory rate', { exact: true })).toBeVisible();
  await expect(page.getByText('Tells apart: Community-acquired pneumonia  ↔  Acute bronchitis').first()).toBeVisible();
  await shot(page, '03-check');
  await button(page, /^\+ Evidence: Guideline, 2019/).first().click();
  await expect(page.getByText('Read by the AI for this suggestion')).toBeVisible();
  await page.getByLabel('Answer: Respiratory rate').fill('26/min');
  await button(page, 'Record answer').click();
  await button(page, 'Left base').click();
  await button(page, 'Suggest the next checks').click();

  // Once a test tells more than another question, the app says so and moves on.
  await expect(page.getByText('Suggested next: tests & procedures')).toBeVisible();
  await button(page, 'Go to tests & procedures').click();
  await expect(page.getByText('Do now · Available here')).toBeVisible();
  await expect(page.getByText('Needs action now').first()).toBeVisible();
  await shot(page, '04-tests');

  // The report covers what is on screen.
  if (info.project.name === 'phone') await button(page, 'Open the case so far').click();
  await button(page, 'Prepare report').click();
  await expect(page.getByText('What we know')).toBeVisible();
  await expect(page.getByText('What each item on screen would tell us')).toBeVisible();
  await shot(page, '05-report');
  const reportRequest = requests.findLast((r) => r.tools.some((t) => t.name === 'submit_report'))!;
  expect(String(reportRequest.messages[0]!.content)).toMatch(/<on_screen>\nCurrent action: Test or procedure\n- Chest X-ray/);
  if (info.project.name === 'phone') await page.goBack();

  await button(page, 'Record as ordered').click();
  await page.getByLabel('Result: Chest X-ray').fill('Left lower lobe consolidation');
  await button(page, 'Record result').click();
  await button(page, 'Go to medicines').click();
  await expect(page.getByText('Doxycycline 100 mg')).toBeVisible();
  await button(page, 'Review and record').click();
  await shot(page, '06-medicine');
  await button(page, 'Record medicine').click();
  await page.getByLabel('Response: Doxycycline').fill('Afebrile at 48 hours');
  await button(page, 'Record response').click();
  await shot(page, '07-record');

  // An allergy conflict is caught on the device, whatever the AI says.
  await button(page, 'Amoxicillin capsule').click();
  await expect(page.getByText('Allergy on record')).toBeVisible();
  await button(page, 'Cancel').click();

  // Nothing identifying was sent.
  expect(JSON.stringify(requests)).not.toMatch(/Jane|Hillside/);

  await button(page, 'Conclude case').last().click();
  await field(page, 'Diagnosis, plan and follow-up').fill('Pneumonia, doxycycline 5 days');
  await button(page, 'Conclude case').click();
  await expect(page.getByText('Case concluded')).toBeVisible();

  await expect.poll(() => storedCaseStatuses(page)).toEqual(['closed']);

  // Records survive a restart, and the patient can come back for a new case.
  await page.goto('/');
  await button(page, 'Concluded').click();
  await expect(page.getByText('Jane Example', { exact: true })).toBeVisible();
  await button(page, 'Start a case').click();
  await button(page, /^Jane Example 46 y/).click();
  await field(page, 'Why are they here?').fill('Follow-up');
  await expect(button(page, 'Start case')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('copy and paste with any AI app', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockServices(page);
  await setUpFacility(page);
  await page.getByRole('tab', { name: 'Settings' }).click();
  await button(page, 'Any AI app, by copy and paste').click();
  await startCase(page);
  await button(page, 'Suggest what to check').click();
  await button(page, 'Copy question').click();
  const question = await page.evaluate(() => navigator.clipboard.readText());
  expect(question).toContain('PATIENT CHECK');
  expect(question).not.toMatch(/Jane|Hillside/);
  await shot(page, '08-handoff');

  await page.getByLabel('Reply from your AI app').fill('I cannot help');
  await button(page, 'Check and use reply').click();
  await expect(page.getByText('This reply could not be used')).toBeVisible();
  await page.getByLabel('Reply from your AI app').fill('```json\n' + JSON.stringify(checkAnswer) + '\n```');
  await button(page, 'Check and use reply').click();
  await expect(page.getByText('Respiratory rate', { exact: true })).toBeVisible();
  await button(page, /^\+ Evidence/).first().click();
  await expect(page.getByText('Article confirmed in PubMed')).toBeVisible();
});
