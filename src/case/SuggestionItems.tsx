import { useState } from 'react';
import { View } from 'react-native';

import { addEntry } from '@/core/case';
import { findMedicine } from '@/core/formulary';
import type { CheckItem, MedicineItem, TestItem } from '@/core/schemas';
import type { Case, Entry, Facility, FindingEntry, Patient, Source, TestEntry } from '@/core/types';
import { newId, updateCase } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Evidence, Separates } from '@/ui/Evidence';
import { Button, Chip, Row, Sheet, Text } from '@/ui/kit';
import { space, usePalette } from '@/ui/theme';

import { AllergyWarning, OrderForm, type Order } from './OrderForm';

const PRIORITY: Record<TestItem['priority'], string> = { now: 'Do now', soon: 'Do soon', if_needed: 'If needed' };

const record = (caseId: string, entry: Parameters<typeof addEntry>[1]) =>
  updateCase(caseId, (c) => addEntry(c, entry, newId(), Date.now()));

const recordedSince = <K extends Entry['kind']>(c: Case, kind: K, since: number) =>
  c.entries.filter((e): e is Extract<Entry, { kind: K }> => e.kind === kind && e.at >= since);

export function CheckSuggestionItem({ c, item, sources, since }: { c: Case; item: CheckItem; sources: Source[]; since: number }) {
  const p = usePalette();
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(item.options.length === 0);
  const answered = recordedSince(c, 'check', since).findLast((e: FindingEntry) => e.question === item.ask);
  const save = (answer: string) => answer.trim() && record(c.id, { kind: 'check', question: item.ask, answer: answer.trim() });

  if (answered) {
    return (
      <Sheet>
        <Text variant="soft">{item.ask}</Text>
        <Text variant="strong">{answered.answer}</Text>
      </Sheet>
    );
  }
  return (
    <Sheet as="pencil">
      <Text variant="heading">{item.ask}</Text>
      <Separates names={item.separates} color={p.scrub} />
      <Text variant="soft">{item.why}</Text>
      {item.options.length ? (
        <Row>
          {item.options.map((o) => (
            <Chip key={o} label={o} onPress={() => save(o)} />
          ))}
          {!typing ? <Button small kind="quiet" label="Type an answer" onPress={() => setTyping(true)} /> : null}
        </Row>
      ) : null}
      {typing ? (
        <View style={{ gap: space.s }}>
          <ClinicalInput
            value={text}
            onChangeText={setText}
            placeholder={item.kind === 'vital' ? 'Measurement' : 'Answer or finding'}
            accessibilityLabel={`Answer: ${item.ask}`}
            returnKeyType="done"
            onSubmitEditing={() => save(text)}
          />
          <Button small kind="secondary" label="Record answer" disabled={!text.trim()} onPress={() => save(text)} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
      <Evidence refs={item.evidence} sources={sources} />
    </Sheet>
  );
}

export function TestSuggestionItem({ c, item, sources, since }: { c: Case; item: TestItem; sources: Source[]; since: number }) {
  const p = usePalette();
  const ordered = recordedSince(c, 'test', since).findLast((e: TestEntry) => e.name === item.name);
  if (ordered) {
    return (
      <Sheet>
        <Text variant="strong">{item.name}</Text>
        <Text variant="soft">{ordered.result || 'Recorded. Enter the result above when it arrives.'}</Text>
      </Sheet>
    );
  }
  return (
    <Sheet as="pencil">
      <Text variant="heading">{item.name}</Text>
      <Text variant="label" color={item.facilityItemId ? undefined : p.alarm}>
        {`${PRIORITY[item.priority]} · ${item.facilityItemId ? 'Available here' : 'Not available here, refer if needed'}`}
      </Text>
      <Separates names={item.separates} color={p.lavender} />
      <Text variant="soft">{item.why}</Text>
      <Text variant="soft"><Text variant="label">If abnormal: </Text>{item.ifPositive}</Text>
      <Text variant="soft"><Text variant="label">If normal: </Text>{item.ifNegative}</Text>
      <Evidence refs={item.evidence} sources={sources} />
      <Button
        label={item.category === 'procedure' ? 'Record as done' : 'Record as ordered'}
        color={p.lavender}
        style={{ alignSelf: 'flex-start' }}
        onPress={() => record(c.id, { kind: 'test', name: item.name, category: item.category, result: '', resultAt: null })}
      />
    </Sheet>
  );
}

export function MedicineSuggestionItem({
  c,
  item,
  sources,
  since,
  patient,
  facility,
}: {
  c: Case;
  item: MedicineItem;
  sources: Source[];
  since: number;
  patient: Patient;
  facility: Facility;
}) {
  const p = usePalette();
  const [ordering, setOrdering] = useState(false);
  const stocked = item.facilityItemId ? findMedicine(facility, item.facilityItemId) : undefined;
  const given = recordedSince(c, 'medicine', since).findLast((e) => e.name === item.name);

  if (given) {
    return (
      <Sheet>
        <Text variant="strong">{item.name}</Text>
        <Text variant="soft">{given.response || 'Recorded. Enter the response above at follow-up.'}</Text>
      </Sheet>
    );
  }
  if (ordering) {
    const { name, strength, dose, route, frequency, duration } = item;
    return (
      <Sheet>
        <Text variant="heading">Confirm the order</Text>
        <OrderForm
          initial={{ name, strength, dose, route, frequency, duration }}
          strengths={stocked?.strengths ?? []}
          patient={patient}
          onCancel={() => setOrdering(false)}
          onSave={(order: Order) => record(c.id, { kind: 'medicine', ...order, name: order.name === name ? name : order.name.trim(), response: '', responseAt: null })}
        />
      </Sheet>
    );
  }
  return (
    <Sheet as="pencil">
      <Text variant="heading">{[item.name, item.strength].filter(Boolean).join(' ')}</Text>
      <Text variant="strong">{[item.dose, item.route, item.frequency, item.duration].filter(Boolean).join(', ')}</Text>
      <Text variant="label" color={stocked ? undefined : p.alarm}>{stocked ? `In stock (${stocked.form || 'form not recorded'})` : 'Not in this facility’s stock'}</Text>
      <AllergyWarning patient={patient} medicine={item.name} />
      <Text variant="label" color={p.amber}>{`Treats: ${item.treats}`}</Text>
      <Text variant="soft">{item.why}</Text>
      {item.cautions.map((x) => (
        <Text key={x} variant="soft"><Text variant="label" color={p.alarm}>Caution: </Text>{x}</Text>
      ))}
      {item.monitor ? <Text variant="soft"><Text variant="label">Watch: </Text>{item.monitor}</Text> : null}
      <Evidence refs={item.evidence} sources={sources} />
      <Button label="Review and record" color={p.amber} style={{ alignSelf: 'flex-start' }} onPress={() => setOrdering(true)} />
    </Sheet>
  );
}
