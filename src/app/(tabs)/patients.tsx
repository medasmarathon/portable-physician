import { router } from 'expo-router';
import { useState } from 'react';

import { patientFacts } from '@/core/context';
import { useStore } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Button, Text } from '@/ui/kit';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

export default function PatientsScreen() {
  const patients = useStore((s) => s.patients);
  const [query, setQuery] = useState('');
  const all = Object.values(patients).sort((a, b) => a.name.localeCompare(b.name));
  const shown = all.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Screen top>
      <Text variant="title">Patients</Text>
      <Button label="Add a patient" onPress={() => router.push({ pathname: '/patient/[id]', params: { id: 'new' } })} />
      {all.length > 5 ? <ClinicalInput value={query} onChangeText={setQuery} placeholder="Find a patient" /> : null}
      {shown.map((p) => (
        <ListRow key={p.id} title={p.name} detail={patientFacts(p)} onPress={() => router.push({ pathname: '/patient/[id]', params: { id: p.id } })} />
      ))}
      {!shown.length ? <Text variant="soft">{all.length ? 'No patient matches.' : 'No patients yet.'}</Text> : null}
    </Screen>
  );
}
