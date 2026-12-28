import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { CaseRow } from '@/case/CaseRow';
import { EMPTY_PATIENT, fromDraft, PatientForm, toDraft, validAge } from '@/patient/PatientForm';
import { deletePatient, newId, save, updateCase, useStore } from '@/state/store';
import { Button, confirm, Row, Text } from '@/ui/kit';
import { Screen } from '@/ui/Screen';

export default function PatientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = useStore((s) => s.patients[id]);
  const allCases = useStore((s) => s.cases);
  const [draft, setDraft] = useState(() => (patient ? toDraft(patient) : EMPTY_PATIENT));
  const cases = Object.values(allCases).filter((c) => c.patientId === id).sort((a, b) => b.updatedAt - a.updatedAt);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/patients'));

  const store = () => {
    const now = new Date();
    save('patients', fromDraft(draft, patient?.id ?? newId(), now));
    // Age, allergies and weight are part of what suggestions are based on.
    if (patient) {
      for (const c of cases) if (c.status === 'open') updateCase(c.id, (x) => ({ ...x, revision: x.revision + 1 }));
    }
    leave();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: patient ? patient.name : 'New patient' }} />
      <PatientForm draft={draft} onChange={setDraft} />
      <Row>
        <Button label="Save patient" disabled={!draft.name.trim() || !validAge(draft.age)} onPress={store} />
        {patient ? <Button label="Start a case" kind="secondary" onPress={() => router.push({ pathname: '/case/new', params: { patientId: patient.id } })} /> : null}
      </Row>
      {cases.length ? <Text variant="heading">Cases</Text> : null}
      {cases.map((c) => <CaseRow key={c.id} c={c} showPatient={false} />)}
      {patient ? (
        <Button
          kind="quiet"
          label="Delete patient"
          style={{ alignSelf: 'flex-start' }}
          onPress={() =>
            confirm('Delete this patient?', `This also deletes ${cases.length === 1 ? 'their case' : `their ${cases.length} cases`}. It cannot be undone.`, 'Delete', () => {
              deletePatient(patient.id);
              router.dismissAll();
              router.replace('/patients');
            })
          }
        />
      ) : null}
    </Screen>
  );
}
