import { View } from 'react-native';

import { entriesSince, pendingResponses, pendingTests } from '@/core/case';
import type { ActionKind, CheckItem, MedicineItem, TestItem } from '@/core/schemas';
import type { Case, Facility, Patient } from '@/core/types';
import { cancelRun, useRun } from '@/state/runs';
import { Banner, Button, flush, Row, Sheet, Text, Working } from '@/ui/kit';
import { ACTION_NAME, capOf, space, usePalette } from '@/ui/theme';

import { OwnEntry } from './OwnEntry';
import { Awaiting } from './Record';
import { CheckSuggestionItem, MedicineSuggestionItem, TestSuggestionItem } from './SuggestionItems';
import { askAi, goToAction, useConnection } from './useCase';

const ASK: Record<ActionKind, string> = {
  check: 'Suggest what to check',
  test: 'Suggest tests and procedures',
  medicine: 'Suggest medicines',
};

export function ActionPanel({ c, patient, facility, onClose }: { c: Case; patient: Patient; facility: Facility; onClose: () => void }) {
  const action = c.activeAction;
  return (
    <View style={{ gap: space.l }}>
      {action === 'test' ? <Awaiting c={c} entries={pendingTests(c)} /> : null}
      {action === 'medicine' ? <Awaiting c={c} entries={pendingResponses(c)} /> : null}
      <Suggestion key={action} c={c} patient={patient} facility={facility} onClose={onClose} />
      <OwnEntry key={`own-${action}`} c={c} action={action} patient={patient} facility={facility} />
    </View>
  );
}

function Suggestion({ c, patient, facility, onClose }: { c: Case; patient: Patient; facility: Facility; onClose: () => void }) {
  const p = usePalette();
  const action = c.activeAction;
  const { cap } = capOf(p, action);
  const run = useRun(c.id, action);
  const connection = useConnection();
  const suggestion = c.suggestions[action];

  if (run?.status === 'running') {
    return (
      <Sheet as="pencil">
        <Working label={run.progress} onCancel={() => cancelRun(c.id, action)} />
        <Text variant="small">You can keep recording findings while this runs.</Text>
      </Sheet>
    );
  }

  const failure = run?.status === 'failed' ? (
    <Banner tone="alarm" title="No suggestion this time">
      <Text variant="soft">{run.error}</Text>
    </Banner>
  ) : null;

  if (connection === 'none') {
    return (
      <Sheet as="pencil">
        <Text variant="heading">Connect your AI to get suggestions</Text>
        <Text variant="soft">You can record the case without it.</Text>
        <Button label="Connect in Settings" kind="secondary" style={{ alignSelf: 'flex-start' }} onPress={() => askAi(c.id, action)} />
      </Sheet>
    );
  }

  if (!suggestion) {
    return (
      <View style={{ gap: space.m }}>
        {failure}
        <Button label={ASK[action]} color={cap} onPress={() => askAi(c.id, action)} />
      </View>
    );
  }

  const { output, sources, at, withheld } = suggestion;
  const added = entriesSince(c, suggestion);
  const { next } = output;
  const elsewhere = next.action !== action ? next.action : null;

  return (
    <View style={{ gap: space.m }}>
      {failure}
      {output.items.length ? (
        <Text variant="heading">{action === 'check' ? 'Suggested checks' : action === 'test' ? 'Suggested tests and procedures' : 'Suggested medicines'}</Text>
      ) : null}
      {added > 0 ? (
        <Text variant="small">{`Based on the record before the last ${added === 1 ? 'change' : `${added} changes`}.`}</Text>
      ) : null}
      {output.items.map((item, index) => {
        const key = `${at}-${index}`;
        if (action === 'check') return <CheckSuggestionItem key={key} c={c} item={item as CheckItem} sources={sources} since={at} />;
        if (action === 'test') return <TestSuggestionItem key={key} c={c} item={item as TestItem} sources={sources} since={at} />;
        return <MedicineSuggestionItem key={key} c={c} item={item as MedicineItem} sources={sources} since={at} patient={patient} facility={facility} />;
      })}
      {withheld.length ? (
        <Text variant="small">{`Held back because no source could be confirmed: ${withheld.join('; ')}.`}</Text>
      ) : null}

      {elsewhere ? (
        <Sheet as="pencil">
          <Text variant="heading">
            {elsewhere === 'close' ? 'Suggested next: conclude the case' : `Suggested next: ${ACTION_NAME[elsewhere].toLowerCase()}`}
          </Text>
          <Text variant="soft">{next.reason}</Text>
          <Row>
            {elsewhere === 'close' ? (
              <Button label="Conclude case" onPress={onClose} />
            ) : (
              <Button label={`Go to ${ACTION_NAME[elsewhere].toLowerCase()}`} color={capOf(p, elsewhere).cap} onPress={() => goToAction(c.id, elsewhere, true)} />
            )}
          </Row>
        </Sheet>
      ) : null}

      {added > 0 || !output.items.length ? (
        <Button
          label={action === 'check' ? 'Suggest the next checks' : 'Update suggestions'}
          kind={elsewhere ? 'secondary' : 'primary'}
          color={cap}
          onPress={() => askAi(c.id, action)}
        />
      ) : (
        <Button label="Ask again" kind="quiet" color={cap} style={flush} onPress={() => askAi(c.id, action)} />
      )}
    </View>
  );
}
