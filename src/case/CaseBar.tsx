import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { latestDifferential } from '@/core/case';
import type { Case } from '@/core/types';
import { useRun } from '@/state/runs';
import { Text } from '@/ui/kit';
import { space, themed, usePalette } from '@/ui/theme';

import { Likelihood } from './Differential';

const useStyles = themed((p) => ({
  bar: { backgroundColor: p.sheet, borderTopWidth: 1, borderTopColor: p.ruleStrong, paddingHorizontal: space.l, paddingTop: space.m },
  inner: { flexDirection: 'row', alignItems: 'center', gap: space.m, width: '100%', maxWidth: 688, alignSelf: 'center', minHeight: 44 },
}));

/** Always within thumb reach: where the diagnosis stands now, one tap from the full report. */
export function CaseBar({ c, onOpen }: { c: Case; onOpen: () => void }) {
  const s = useStyles();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const run = useRun(c.id, 'report');
  const latest = latestDifferential(c)?.output.differential ?? [];
  const lead = latest[0];
  const others = latest.length - 1;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Open the case so far" onPress={onOpen} style={[s.bar, { paddingBottom: insets.bottom + space.m }]}>
      <View style={s.inner}>
        {lead ? <Likelihood value={lead.likelihood} /> : null}
        <View style={{ flex: 1 }}>
          <Text variant="strong" numberOfLines={1}>{lead ? lead.diagnosis : 'No working diagnosis yet'}</Text>
          <Text variant="small" numberOfLines={1}>
            {run?.status === 'running' ? 'Preparing the report…' : lead ? (others > 0 ? `and ${others} other${others === 1 ? '' : 's'} under consideration` : 'No others under consideration') : `${c.entries.length} entries recorded`}
          </Text>
        </View>
        <Text variant="strong" color={p.scrub}>Case so far</Text>
      </View>
    </Pressable>
  );
}
