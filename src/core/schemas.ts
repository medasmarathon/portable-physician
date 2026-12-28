import { z } from 'zod';

/**
 * Shapes the AI must return. Every field is required and nothing uses min/max
 * keywords: strict tool schemas do not support them. Rules that a JSON schema
 * cannot express (each item cites a retrieved source, the strength is one we
 * stock, ...) are enforced in validate.ts.
 */

export const actionKindSchema = z.enum(['check', 'test', 'medicine']);
export type ActionKind = z.infer<typeof actionKindSchema>;

const evidenceRefSchema = z.object({
  ref: z.string().describe('"PMID:12345678" for a PubMed article, or the full URL of a guideline page.'),
  title: z.string().describe('Title of the source exactly as retrieved.'),
  supports: z.string().describe('One sentence: what this source says that supports this item.'),
});
export type EvidenceRef = z.infer<typeof evidenceRefSchema>;
const evidence = z.array(evidenceRefSchema);

const separates = z
  .array(z.string())
  .describe('The diagnoses this item helps tell apart, using the same names as in the differential.');

const differentialItemSchema = z.object({
  diagnosis: z.string(),
  likelihood: z.enum(['leading', 'possible', 'unlikely']),
  cantMiss: z.boolean().describe('True if missing it would be dangerous, even when unlikely.'),
  because: z.string().describe('Shortest honest justification from the recorded findings.'),
});
export type DifferentialItem = z.infer<typeof differentialItemSchema>;

const base = {
  alerts: z
    .array(z.string())
    .describe('Findings needing action right now (red flags, instability). Empty when there are none.'),
  differential: z.array(differentialItemSchema).describe('Most likely first.'),
  next: z
    .object({
      action: z.enum(['check', 'test', 'medicine', 'close']),
      reason: z.string(),
    })
    .describe('Which action will move the case forward most after this one.'),
};

const questionSchema = z.object({
  ask: z.string().describe('The question to ask, or the examination or measurement to perform.'),
  kind: z.enum(['question', 'exam', 'vital']),
  options: z.array(z.string()).describe('2-5 short likely answers to tap. Empty for free text or a number.'),
  why: z.string(),
  separates,
  evidence,
});
export type CheckItem = z.infer<typeof questionSchema>;

const testSchema = z.object({
  name: z.string(),
  facilityItemId: z.string().describe('Id from the facility test list, or "" when the facility cannot do it.'),
  category: z.enum(['lab', 'imaging', 'procedure']),
  priority: z.enum(['now', 'soon', 'if_needed']),
  why: z.string(),
  separates,
  ifPositive: z.string().describe('What an abnormal or positive result would mean here.'),
  ifNegative: z.string().describe('What a normal or negative result would mean here.'),
  evidence,
});
export type TestItem = z.infer<typeof testSchema>;

const medicineSchema = z.object({
  name: z.string(),
  facilityItemId: z.string().describe('Id from the facility medicine list, or "" when not stocked.'),
  strength: z.string().describe('Strength exactly as written in the facility list, or "" when not stocked.'),
  dose: z.string().describe('Amount per administration, including how many units, e.g. "500 mg (2 × 250 mg capsules)".'),
  route: z.string(),
  frequency: z.string(),
  duration: z.string(),
  treats: z.string(),
  why: z.string(),
  cautions: z.array(z.string()).describe('Contraindications, interactions and dose adjustments relevant to THIS patient.'),
  monitor: z.string().describe('What to watch for and when to reassess.'),
  evidence,
});
export type MedicineItem = z.infer<typeof medicineSchema>;

export const checkSuggestionSchema = z.object({ ...base, items: z.array(questionSchema) });
export const testSuggestionSchema = z.object({ ...base, items: z.array(testSchema) });
export const medicineSuggestionSchema = z.object({ ...base, items: z.array(medicineSchema) });

export const reportSchema = z.object({
  summary: z.string().describe('Two or three sentences a colleague could take over from.'),
  alerts: base.alerts,
  known: z.array(z.object({ finding: z.string(), meaning: z.string() })),
  unknown: z.array(z.string()).describe('Missing information that would change management.'),
  differential: z.array(
    differentialItemSchema.extend({
      supports: z.array(z.string()),
      against: z.array(z.string()),
      wouldConfirm: z.string(),
      evidence,
    }),
  ),
  onScreen: z
    .array(z.object({ item: z.string(), separates, meaning: z.string().describe('How each outcome would shift the differential.') }))
    .describe('One entry per item currently on the physician\'s screen. Empty when nothing is on screen.'),
  actions: z
    .array(z.object({ action: actionKindSchema, what: z.string(), why: z.string(), separates, evidence }))
    .describe('Suggested actions, most useful first.'),
});

export type CheckSuggestion = z.infer<typeof checkSuggestionSchema>;
export type TestSuggestion = z.infer<typeof testSuggestionSchema>;
export type MedicineSuggestion = z.infer<typeof medicineSuggestionSchema>;
export type CaseReport = z.infer<typeof reportSchema>;

export type Task = ActionKind | 'report';
export type TaskOutput = {
  check: CheckSuggestion;
  test: TestSuggestion;
  medicine: MedicineSuggestion;
  report: CaseReport;
};

export const outputSchemas = {
  check: checkSuggestionSchema,
  test: testSuggestionSchema,
  medicine: medicineSuggestionSchema,
  report: reportSchema,
} satisfies { [T in Task]: z.ZodType<TaskOutput[T]> };

export function jsonSchemaFor(task: Task): { type: 'object'; [key: string]: unknown } {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(outputSchemas[task]);
  return schema as { type: 'object' };
}
