import { useState } from 'react';
import { View } from 'react-native';

import { removeEntry, setOutcome } from '@/core/case';
import type { Case, Entry, MedicineEntry, TestEntry } from '@/core/types';
import { updateCase } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Button, confirm, Row, Sheet, Text } from '@/ui/kit';
import { ACTION_NAME, capOf, space, usePalette } from '@/ui/theme';

const time = (at: number) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const orderText = (e: MedicineEntry) => [e.dose, e.route, e.frequency, e.duration].filter(Boolean).join(', ');

/** Results and responses still to be entered for the current action. */
export function Awaiting({ c, entries }: { c: Case; entries: (TestEntry | MedicineEntry)[] }) {
  if (!entries.length) return null;
  return (
    <View style={{ gap: space.m }}>
      <Text variant="heading">{entries[0]!.kind === 'test' ? 'Waiting for results' : 'Waiting for response'}</Text>
      {entries.map((e) => (
        <AwaitingItem key={e.id} c={c} entry={e} />
      ))}
    </View>
  );
}

function AwaitingItem({ c, entry }: { c: Case; entry: TestEntry | MedicineEntry }) {
  const p = usePalette();
  const { cap } = capOf(p, entry.kind);
  const [text, setText] = useState('');
  return (
    <Sheet>
      <Text variant="strong">{entry.kind === 'test' ? entry.name : `${entry.name} ${entry.strength}`}</Text>
      <Text variant="small">{`${entry.kind === 'medicine' ? `${orderText(entry)} · ` : ''}${time(entry.at)}`}</Text>
      <ClinicalInput
        value={text}
        onChangeText={setText}
        multiline
        accessibilityLabel={entry.kind === 'test' ? `Result: ${entry.name}` : `Response: ${entry.name}`}
        placeholder={entry.kind === 'test' ? 'Result, with units' : 'How the patient responded'}
      />
      <Button
        small
        color={cap}
        label={entry.kind === 'test' ? 'Record result' : 'Record response'}
        disabled={!text.trim()}
        style={{ alignSelf: 'flex-start' }}
        onPress={() => updateCase(c.id, (x) => setOutcome(x, entry.id, text.trim(), Date.now()))}
      />
    </Sheet>
  );
}

const outcomeOf = (e: Entry) => (e.kind === 'check' ? e.answer : e.kind === 'test' ? e.result : e.response);

function RecordRow({ c, entry }: { c: Case; entry: Entry }) {
  const [draft, setDraft] = useState<string | null>(null);
  const title = entry.kind === 'check' ? entry.question : entry.kind === 'test' ? entry.name : `${entry.name} ${entry.strength}`.trim();
  const outcome = outcomeOf(entry);
  if (draft !== null) {
    const save = () => {
      updateCase(c.id, (x) => setOutcome(x, entry.id, draft.trim(), Date.now()));
      setDraft(null);
    };
    return (
      <View style={{ gap: space.s }}>
        {title ? <Text variant="label">{title}</Text> : null}
        <ClinicalInput value={draft} onChangeText={setDraft} multiline accessibilityLabel="Edit entry" />
        <Row>
          <Button small label="Save" disabled={entry.kind === 'check' && !draft.trim()} onPress={save} />
          <Button small kind="quiet" label="Cancel" onPress={() => setDraft(null)} />
          <Button
            small
            kind="quiet"
            label="Delete entry"
            onPress={() => confirm('Delete this entry?', 'It will be removed from the case record.', 'Delete', () => updateCase(c.id, (x) => removeEntry(x, entry.id, Date.now())))}
          />
        </Row>
      </View>
    );
  }
  return (
    <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <View style={{ flex: 1 }}>
        {title ? <Text variant={outcome && entry.kind === 'check' ? 'soft' : 'strong'}>{title}</Text> : null}
        {entry.kind === 'medicine' ? <Text variant="soft">{orderText(entry)}</Text> : null}
        <Text variant={outcome ? 'body' : 'small'}>{outcome || (entry.kind === 'test' ? 'Result pending' : 'Response not recorded')}</Text>
        <Text variant="small">{time(entry.at)}</Text>
      </View>
      {c.status === 'open' ? <Button small kind="quiet" label="Edit" onPress={() => setDraft(outcome)} /> : null}
    </Row>
  );
}

/** The record in order, grouped into the actions the case went through. */
export function CaseRecord({ c }: { c: Case }) {
  const p = usePalette();
  const groups: Entry[][] = [];
  for (const entry of c.entries) {
    const last = groups.at(-1);
    if (last && last[0]!.kind === entry.kind) last.push(entry);
    else groups.push([entry]);
  }
  return (
    <View style={{ gap: space.m }}>
      <Text variant="heading">Case record</Text>
      <Sheet>
        <Text variant="label">Presenting complaint</Text>
        <Text>{c.complaint}</Text>
      </Sheet>
      {groups.map((group, index) => (
        <Sheet key={group[0]!.id} style={{ borderLeftWidth: 4, borderLeftColor: capOf(p, group[0]!.kind).cap, gap: space.m }}>
          <Text variant="label" color={capOf(p, group[0]!.kind).cap}>{`${index + 1}. ${ACTION_NAME[group[0]!.kind]}`}</Text>
          {group.map((entry) => (
            <RecordRow key={entry.id} c={c} entry={entry} />
          ))}
        </Sheet>
      ))}
    </View>
  );
}
