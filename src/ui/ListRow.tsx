import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from './kit';
import { radius, space, themed } from './theme';

const useStyles = themed((p) => ({
  row: {
    backgroundColor: p.sheet, borderColor: p.rule, borderWidth: 1, borderRadius: radius.sheet, padding: space.l, minHeight: 60,
    flexDirection: 'row', alignItems: 'center', gap: space.m,
  },
}));

export function ListRow({ title, detail, aside, onPress }: { title: string; detail?: string; aside?: ReactNode; onPress: () => void }) {
  const s = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="strong">{title}</Text>
        {detail ? <Text variant="soft" numberOfLines={2}>{detail}</Text> : null}
      </View>
      {aside}
    </Pressable>
  );
}
