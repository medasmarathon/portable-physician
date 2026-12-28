import { Linking, Pressable, View } from 'react-native';

import type { EvidenceRef } from '@/core/schemas';
import type { Source } from '@/core/types';

import { Disclosure, Text } from './kit';
import { space, usePalette } from './theme';

const KIND: Record<Source['kind'], string> = {
  guideline: 'Guideline', review: 'Systematic review', trial: 'Clinical trial', article: 'Journal article', web: 'Guideline website',
};
const STATUS: Record<Source['status'], string> = {
  retrieved: 'Read by the AI for this suggestion',
  confirmed: 'Article confirmed in PubMed',
  unchecked: 'Link not opened by this app. Check it before relying on it',
};

export function Evidence({ refs, sources }: { refs: EvidenceRef[]; sources: Source[] }) {
  const p = usePalette();
  const items = refs.flatMap((r) => {
    const source = sources.find((s) => s.ref === r.ref);
    return source ? [{ source, supports: r.supports }] : [];
  });
  if (!items.length) return null;
  const lead = items[0]!.source;
  const label = items.length === 1 ? `${KIND[lead.kind]}${lead.year ? `, ${lead.year}` : ''}` : `${items.length} sources`;
  return (
    <Disclosure label={`Evidence: ${label}`}>
      {items.map(({ source, supports }) => (
        <View key={source.ref} style={{ gap: 2, paddingBottom: space.s }}>
          <Text variant="soft">{supports}</Text>
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(source.url)} style={{ minHeight: 40, justifyContent: 'center' }}>
            <Text variant="label" color={p.scrub} style={{ textDecorationLine: 'underline' }}>{source.title}</Text>
          </Pressable>
          <Text variant="small">{[KIND[source.kind], source.publisher, source.year].filter(Boolean).join(' · ')}</Text>
          <Text variant="small" color={source.status === 'unchecked' ? p.amber : undefined}>{STATUS[source.status]}</Text>
        </View>
      ))}
    </Disclosure>
  );
}

/** The diagnoses an item tells apart: shown on every question and test. */
export function Separates({ names, color }: { names: string[]; color: string }) {
  if (!names.length) return null;
  return (
    <Text variant="label" color={color}>
      {names.length === 1 ? `Bears on: ${names[0]}` : `Tells apart: ${names.join('  ↔  ')}`}
    </Text>
  );
}
