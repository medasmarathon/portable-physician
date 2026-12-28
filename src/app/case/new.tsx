import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { askAi, useConnection } from '@/case/useCase';
import { createCase } from '@/core/case';
import { patientFacts } from '@/core/context';
import { EMPTY_PATIENT, fromDraft, PatientForm, validAge } from '@/patient/PatientForm';
import { changeSettings, newId, save, useStore } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Button, Chip, flush, Row, Sheet, Text } from '@/ui/kit';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { space } from '@/ui/theme';

export default function NewCaseScreen() {
  const params = useLocalSearchParams<{ patientId?: string }>();
  const patients = useStore((s) => s.patients);
  const facilities = useStore((s) => s.facilities);
  const lastFacilityId = useStore((s) => s.settings.lastFacilityId);
  const connection = useConnection();

  const facilityList = Object.values(facilities).sort((a, b) => a.name.localeCompare(b.name));
  const patientList = Object.values(patients).sort((a, b) => b.updatedAt - a.updatedAt);
  const [facilityId, setFacilityId] = useState(facilities[lastFacilityId] ? lastFacilityId : (facilityList[0]?.id ?? ''));
  const [patientId, setPatientId] = useState(params.patientId ?? '');
  const [adding, setAdding] = useState(!patientList.length);
  const [draft, setDraft] = useState(EMPTY_PATIENT);
  const [query, setQuery] = useState('');
  const [complaint, setComplaint] = useState('');

  const selected = patients[patientId];
  const matches = patientList.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6);
  const patientReady = adding ? draft.name.trim() && validAge(draft.age) : selected;
  const ready = facilityId && patientReady && complaint.trim();

  const start = () => {
    const now = new Date();
    let id = patientId;
    if (adding) {
      id = newId();
      save('patients', fromDraft(draft, id, now));
    }
    const c = createCase({ id: newId(), patientId: id, facilityId, complaint: complaint.trim(), now: now.getTime() });
    save('cases', c);
    changeSettings({ lastFacilityId: facilityId });
    router.replace({ pathname: '/case/[id]', params: { id: c.id } });
    if (connection === 'claude') askAi(c.id, 'check');
  };

  return (
    <Screen>
      <Sheet>
        <Text variant="heading">Facility</Text>
        {facilityList.length ? (
          <Row>
            {facilityList.map((f) => <Chip key={f.id} label={f.name} selected={f.id === facilityId} onPress={() => setFacilityId(f.id)} />)}
          </Row>
        ) : (
          <Button label="Add a facility" kind="secondary" onPress={() => router.push({ pathname: '/facility/[id]', params: { id: 'new' } })} />
        )}
      </Sheet>

      <Sheet style={{ gap: space.m }}>
        <Text variant="heading">Patient</Text>
        {adding ? (
          <>
            <PatientForm draft={draft} onChange={setDraft} />
            {patientList.length ? <Button small kind="quiet" label="Choose an existing patient" style={flush} onPress={() => setAdding(false)} /> : null}
          </>
        ) : selected ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flexShrink: 1 }}>
              <Text variant="strong">{selected.name}</Text>
              <Text variant="soft">{patientFacts(selected)}</Text>
            </View>
            <Button small kind="quiet" label="Change" onPress={() => setPatientId('')} />
          </Row>
        ) : (
          <>
            <ClinicalInput value={query} onChangeText={setQuery} placeholder="Find a patient" />
            {matches.map((p) => <ListRow key={p.id} title={p.name} detail={patientFacts(p)} onPress={() => setPatientId(p.id)} />)}
            {!matches.length ? <Text variant="soft">No patient matches.</Text> : null}
            <Button small kind="secondary" label="Add a new patient" style={{ alignSelf: 'flex-start' }} onPress={() => setAdding(true)} />
          </>
        )}
      </Sheet>

      <Sheet>
        <ClinicalInput
          label="Why are they here?"
          value={complaint}
          onChangeText={setComplaint}
          multiline
          placeholder="Productive cough and fever for 3 days, worse when lying down"
          hint="Write it as you would in the notes. Leave out identifying details."
        />
      </Sheet>
      <Button label="Start case" disabled={!ready} onPress={start} />
    </Screen>
  );
}
