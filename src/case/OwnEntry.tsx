import { useState } from 'react';

import { addEntry } from '@/core/case';
import { parseTestLine } from '@/core/formulary';
import type { ActionKind } from '@/core/schemas';
import type { Case, Facility, Patient } from '@/core/types';
import { newId, updateCase } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Button, Chip, Row, Sheet, Text } from '@/ui/kit';
import { capOf, usePalette } from '@/ui/theme';

import { EMPTY_ORDER, OrderForm, type Order } from './OrderForm';

const MAX_MATCHES = 8;

const matching = <T extends { name: string }>(items: T[], query: string) => {
  const q = query.trim().toLowerCase();
  return (q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items).slice(0, MAX_MATCHES);
};

/** What the physician adds without a suggestion. */
export function OwnEntry({ c, action, patient, facility }: { c: Case; action: ActionKind; patient: Patient; facility: Facility }) {
  const p = usePalette();
  const { cap } = capOf(p, action);
  const [text, setText] = useState('');
  const [order, setOrder] = useState<{ initial: Order; strengths: string[] } | null>(null);
  const add = (entry: Parameters<typeof addEntry>[1]) => {
    updateCase(c.id, (x) => addEntry(x, entry, newId(), Date.now()));
    setText('');
    setOrder(null);
  };
  const addTest = (name: string, category = parseTestLine(name)?.category ?? 'lab') =>
    add({ kind: 'test', name: name.trim(), category, result: '', resultAt: null });

  if (action === 'check') {
    return (
      <Sheet>
        <ClinicalInput
          label="Add a finding"
          value={text}
          onChangeText={setText}
          multiline
          placeholder="BP 100/60, HR 112, looks unwell"
          hint="Leave out names and other details that identify the patient."
        />
        <Button small label="Record finding" color={cap} disabled={!text.trim()} style={{ alignSelf: 'flex-start' }} onPress={() => add({ kind: 'check', question: '', answer: text.trim() })} />
      </Sheet>
    );
  }

  if (action === 'test') {
    return (
      <Sheet>
        <ClinicalInput label="Add a test or procedure" value={text} onChangeText={setText} placeholder="Search this facility, or type a name" />
        <Row>
          {matching(facility.tests, text).map((t) => (
            <Chip key={t.id} label={t.name} color={cap} onPress={() => addTest(t.name, t.category)} />
          ))}
        </Row>
        {text.trim() && !facility.tests.some((t) => t.name.toLowerCase() === text.trim().toLowerCase()) ? (
          <Button small kind="secondary" label={`Record “${text.trim()}”`} style={{ alignSelf: 'flex-start' }} onPress={() => addTest(text)} />
        ) : null}
      </Sheet>
    );
  }

  if (order) {
    return (
      <Sheet>
        <Text variant="heading">New medicine</Text>
        <OrderForm {...order} patient={patient} onCancel={() => setOrder(null)} onSave={(o) => add({ kind: 'medicine', ...o, response: '', responseAt: null })} />
      </Sheet>
    );
  }
  return (
    <Sheet>
      <ClinicalInput label="Add a medicine" value={text} onChangeText={setText} placeholder="Search this facility, or type a name" />
      <Row>
        {matching(facility.medicines, text).map((m) => (
          <Chip
            key={m.id}
            label={`${m.name} ${m.form}`.trim()}
            color={cap}
            onPress={() => setOrder({ initial: { ...EMPTY_ORDER, name: m.name, strength: m.strengths.length === 1 ? m.strengths[0]! : '' }, strengths: m.strengths })}
          />
        ))}
      </Row>
      {text.trim() ? (
        <Button small kind="secondary" label={`Order “${text.trim()}”`} style={{ alignSelf: 'flex-start' }} onPress={() => setOrder({ initial: { ...EMPTY_ORDER, name: text.trim() }, strengths: [] })} />
      ) : null}
    </Sheet>
  );
}
