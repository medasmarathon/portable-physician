import { router } from 'expo-router';
import { useState } from 'react';

import { CaseRow } from '@/case/CaseRow';
import { useStore } from '@/state/store';
import { Button, Chip, Row, Sheet, Text } from '@/ui/kit';
import { Screen } from '@/ui/Screen';

export default function CasesScreen() {
  const cases = useStore((s) => s.cases);
  const hasFacility = useStore((s) => Object.keys(s.facilities).length > 0);
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const shown = Object.values(cases).filter((c) => c.status === status).sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <Screen top>
      <Text variant="title">Cases</Text>
      {hasFacility ? (
        <Button label="Start a case" onPress={() => router.push('/case/new')} />
      ) : (
        <Sheet>
          <Text variant="heading">Set up your facility first</Text>
          <Text variant="soft">List the medicines and tests you have, so suggestions fit what you can actually do.</Text>
          <Button label="Add a facility" onPress={() => router.push({ pathname: '/facility/[id]', params: { id: 'new' } })} />
        </Sheet>
      )}
      <Row>
        <Chip label="Open" selected={status === 'open'} onPress={() => setStatus('open')} />
        <Chip label="Concluded" selected={status === 'closed'} onPress={() => setStatus('closed')} />
      </Row>
      {shown.length ? shown.map((c) => <CaseRow key={c.id} c={c} />) : (
        <Text variant="soft">{status === 'open' ? 'No open cases.' : 'No concluded cases.'}</Text>
      )}
    </Screen>
  );
}
