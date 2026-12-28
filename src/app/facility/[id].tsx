import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { medicineLine, mergeMedicines, mergeTests, parseMedicines, parseTests } from '@/core/formulary';
import type { Facility } from '@/core/types';
import { STARTER_MEDICINES, STARTER_TESTS } from '@/facility/starter';
import { deleteFacility, facilityInUse, newId, newItemId, save, useStore } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Button, Chip, confirm, Row, Sheet, Text } from '@/ui/kit';
import { Screen } from '@/ui/Screen';
import { space, usePalette } from '@/ui/theme';

const KINDS = ['Clinic', 'Hospital', 'Health post', 'Home visits'];

export default function FacilityScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const [id] = useState(() => (params.id === 'new' ? newId() : params.id));
  const facility = useStore((s) => s.facilities[id]);
  return facility ? <EditFacility key={id} facility={facility} /> : <CreateFacility id={id} missing={params.id !== 'new'} />;
}

function CreateFacility({ id, missing }: { id: string; missing: boolean }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('Clinic');
  if (missing) return <Screen><Text>This facility is not on this device.</Text></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'New facility' }} />
      <ClinicalInput label="Facility name" value={name} onChangeText={setName} autoCapitalize="words" autoFocus />
      <KindPicker value={kind} onChange={setKind} />
      <Button
        label="Continue to medicines and tests"
        disabled={!name.trim()}
        onPress={() => save('facilities', { id, name: name.trim(), kind, medicines: [], tests: [], updatedAt: Date.now() })}
      />
    </Screen>
  );
}

function KindPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Row>
      {KINDS.map((k) => <Chip key={k} label={k} selected={value === k} onPress={() => onChange(k)} />)}
    </Row>
  );
}

function EditFacility({ facility }: { facility: Facility }) {
  const p = usePalette();
  const change = (update: Partial<Facility>) => {
    // Read the latest version: several quick taps must not undo each other.
    const latest = useStore.getState().facilities[facility.id] ?? facility;
    save('facilities', { ...latest, ...update, updatedAt: Date.now() });
  };
  const inUse = facilityInUse(facility.id);

  return (
    <Screen>
      <Stack.Screen options={{ title: facility.name || 'Facility' }} />
      <ClinicalInput label="Facility name" value={facility.name} onChangeText={(name) => change({ name })} />
      <KindPicker value={facility.kind} onChange={(kind) => change({ kind })} />

      <ItemEditor
        title="Medicines"
        color={p.amber}
        placeholder={'Amlodipine tablet 5 mg, 10 mg\nAmoxicillin capsule 250 mg, 500 mg'}
        hint="One medicine per line, with every strength you stock."
        starter={STARTER_MEDICINES}
        preview={(text) => parseMedicines(text).map((m) => ({ main: `${m.name}${m.form ? `, ${m.form}` : ''}`, detail: m.strengths.join('  ·  ') || 'No strength found' }))}
        onAdd={(text) => change({ medicines: mergeMedicines(facility.medicines, parseMedicines(text), () => newItemId('m')) })}
        items={facility.medicines.map((m) => ({ id: m.id, main: `${m.name}${m.form ? `, ${m.form}` : ''}`, detail: m.strengths.join('  ·  '), line: medicineLine(m) }))}
        onEdit={(id, line) => {
          const next = parseMedicines(line)[0];
          if (next) change({ medicines: facility.medicines.map((m) => (m.id === id ? { ...next, id } : m)) });
        }}
        onRemove={(id) => change({ medicines: facility.medicines.filter((m) => m.id !== id) })}
      />
      <ItemEditor
        title="Tests and procedures"
        color={p.lavender}
        placeholder={'Full blood count\nChest X-ray\nECG'}
        hint="One test or procedure per line."
        starter={STARTER_TESTS}
        preview={(text) => parseTests(text).map((t) => ({ main: t.name, detail: t.category }))}
        onAdd={(text) => change({ tests: mergeTests(facility.tests, parseTests(text), () => newItemId('t')) })}
        items={facility.tests.map((t) => ({ id: t.id, main: t.name, detail: t.category, line: t.name }))}
        onEdit={(id, line) => {
          const next = parseTests(line)[0];
          if (next) change({ tests: facility.tests.map((t) => (t.id === id ? { ...next, id } : t)) });
        }}
        onRemove={(id) => change({ tests: facility.tests.filter((t) => t.id !== id) })}
      />

      <Row>
        <Button label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/facilities'))} />
        {inUse ? null : (
          <Button
            kind="quiet"
            label="Delete facility"
            onPress={() =>
              confirm('Delete this facility?', 'Its medicine and test lists will be removed.', 'Delete', () => {
                deleteFacility(facility.id);
                router.replace('/facilities');
              })
            }
          />
        )}
      </Row>
      {inUse ? <Text variant="small">This facility has cases, so it cannot be deleted.</Text> : null}
    </Screen>
  );
}

type Shown = { main: string; detail: string };

function ItemEditor({
  title,
  color,
  placeholder,
  hint,
  starter,
  preview,
  onAdd,
  items,
  onEdit,
  onRemove,
}: {
  title: string;
  color: string;
  placeholder: string;
  hint: string;
  starter: string;
  preview: (text: string) => Shown[];
  onAdd: (text: string) => void;
  items: (Shown & { id: string; line: string })[];
  onEdit: (id: string, line: string) => void;
  onRemove: (id: string) => void;
}) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<{ id: string; line: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const parsed = preview(text);
  return (
    <Sheet style={{ gap: space.m }}>
      <Text variant="heading">{`${title} (${items.length})`}</Text>
      <ClinicalInput value={text} onChangeText={setText} multiline placeholder={placeholder} hint={hint} accessibilityLabel={`Add ${title.toLowerCase()}`} autoCorrect={false} />
      {parsed.length ? (
        <Sheet as="pencil">
          <Text variant="label">Check how this will be saved</Text>
          {parsed.map((item, i) => <Line key={i} item={item} />)}
        </Sheet>
      ) : null}
      <Row>
        {parsed.length ? (
          <Button
            label={parsed.length === 1 ? 'Add 1 item' : `Add ${parsed.length} items`}
            color={color}
            onPress={() => {
              onAdd(text);
              setText('');
            }}
          />
        ) : null}
        {!text && !items.length ? <Button kind="secondary" label="Start from a common list" onPress={() => setText(starter)} /> : null}
      </Row>
      {items.map((item) =>
        editing?.id === item.id ? (
          <View key={item.id} style={{ gap: space.s }}>
            <ClinicalInput value={editing.line} onChangeText={(line) => setEditing({ id: item.id, line })} accessibilityLabel={`Edit ${item.main}`} autoCorrect={false} />
            {preview(editing.line).slice(0, 1).map((shown, i) => <Text key={i} variant="small">{`Saves as: ${shown.main}. ${shown.detail}`}</Text>)}
            <Row>
              <Button
                small
                color={color}
                label="Save"
                disabled={!preview(editing.line).length}
                onPress={() => {
                  onEdit(item.id, editing.line);
                  setEditing(null);
                }}
              />
              <Button small kind="quiet" color={color} label="Remove" onPress={() => { onRemove(item.id); setEditing(null); }} />
              <Button small kind="quiet" color={color} label="Cancel" onPress={() => setEditing(null)} />
            </Row>
          </View>
        ) : (
          <Row key={item.id} style={{ flexWrap: 'nowrap', justifyContent: 'space-between' }}>
            <Line item={item} />
            <Button small kind="quiet" color={color} label="Edit" onPress={() => setEditing({ id: item.id, line: item.line })} />
          </Row>
        ),
      )}
      {items.length ? (
        <Button
          small
          kind="quiet"
          label={copied ? 'Copied' : 'Copy list'}
          style={{ alignSelf: 'flex-start' }}
          onPress={async () => {
            await Clipboard.setStringAsync(items.map((i) => i.line).join('\n'));
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          }}
        />
      ) : null}
    </Sheet>
  );
}

function Line({ item }: { item: Shown }) {
  return (
    <View style={{ flexShrink: 1, flexGrow: 1 }}>
      <Text>{item.main}</Text>
      {item.detail ? <Text variant="small">{item.detail}</Text> : null}
    </View>
  );
}
