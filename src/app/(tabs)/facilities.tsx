import { router } from 'expo-router';

import { useStore } from '@/state/store';
import { Button, Text } from '@/ui/kit';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

export default function FacilitiesScreen() {
  const facilities = useStore((s) => s.facilities);
  const all = Object.values(facilities).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen top>
      <Text variant="title">Facilities</Text>
      <Button label="Add a facility" onPress={() => router.push({ pathname: '/facility/[id]', params: { id: 'new' } })} />
      {all.map((f) => (
        <ListRow
          key={f.id}
          title={f.name}
          detail={`${f.kind ? `${f.kind} · ` : ''}${f.medicines.length} ${f.medicines.length === 1 ? 'medicine' : 'medicines'} · ${f.tests.length} tests and procedures`}
          onPress={() => router.push({ pathname: '/facility/[id]', params: { id: f.id } })}
        />
      ))}
      {!all.length ? <Text variant="soft">Add each clinic or hospital you work in, with the medicines and tests it has.</Text> : null}
    </Screen>
  );
}
