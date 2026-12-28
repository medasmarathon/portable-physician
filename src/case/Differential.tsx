import { View } from 'react-native';

import type { DifferentialItem } from '@/core/schemas';
import { Text } from '@/ui/kit';
import { space, themed, usePalette } from '@/ui/theme';

const RANK: Record<DifferentialItem['likelihood'], { level: number; label: string }> = {
  leading: { level: 3, label: 'Leading' },
  possible: { level: 2, label: 'Possible' },
  unlikely: { level: 1, label: 'Unlikely' },
};

const useStyles = themed((p) => ({
  marks: { flexDirection: 'row', gap: 3 },
  mark: { width: 7, height: 14, borderRadius: 1, borderWidth: 1, borderColor: p.scrub },
  filled: { backgroundColor: p.scrub },
}));

/** Three steps, in words and marks. Deliberately no percentages: the AI has no calibrated probability to give. */
export function Likelihood({ value }: { value: DifferentialItem['likelihood'] }) {
  const s = useStyles();
  return (
    <View style={s.marks} accessible accessibilityLabel={RANK[value].label}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={[s.mark, n <= RANK[value].level && s.filled]} />
      ))}
    </View>
  );
}

export function DiagnosisLine({ item }: { item: Pick<DifferentialItem, 'diagnosis' | 'likelihood' | 'cantMiss'> }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Likelihood value={item.likelihood} />
      <Text variant="strong" style={{ flexShrink: 1 }}>{item.diagnosis}</Text>
      {item.cantMiss ? <Text variant="label" color={p.alarm} style={{ flexShrink: 0 }}>Can’t miss</Text> : null}
    </View>
  );
}
