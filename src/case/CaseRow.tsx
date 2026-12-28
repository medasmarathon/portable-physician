import { router } from 'expo-router';

import { latestDifferential, pendingTests } from '@/core/case';
import type { Case } from '@/core/types';
import { useStore } from '@/state/store';
import { Text } from '@/ui/kit';
import { ListRow } from '@/ui/ListRow';
import { usePalette } from '@/ui/theme';

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function CaseRow({ c, showPatient = true }: { c: Case; showPatient?: boolean }) {
  const p = usePalette();
  const patient = useStore((s) => s.patients[c.patientId]);
  const facility = useStore((s) => s.facilities[c.facilityId]);
  const waiting = pendingTests(c).length;
  const lead = c.status === 'open' ? latestDifferential(c)?.output.differential[0]?.diagnosis : c.conclusion;
  return (
    <ListRow
      title={showPatient ? (patient?.name ?? 'Unknown patient') : c.complaint}
      detail={[showPatient ? c.complaint : '', lead, `${facility?.name ?? 'Unknown facility'}, ${day(c.updatedAt)}`].filter(Boolean).join('\n')}
      aside={waiting && c.status === 'open' ? <Text variant="label" color={p.lavender}>{`${waiting} result${waiting === 1 ? '' : 's'} due`}</Text> : null}
      onPress={() => router.push({ pathname: '/case/[id]', params: { id: c.id } })}
    />
  );
}
