import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ActionPanel } from '@/case/ActionPanel';
import { CaseBar } from '@/case/CaseBar';
import { CaseRecord } from '@/case/Record';
import { Report } from '@/case/Report';
import { goToAction, useCase, waitingCount } from '@/case/useCase';
import { hasRecordedAllergies } from '@/core/allergies';
import { currentAlerts } from '@/core/case';
import { patientAge } from '@/core/context';
import { actionKindSchema } from '@/core/schemas';
import type { Case, Patient } from '@/core/types';
import { updateCase } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Banner, Button, flush, Row, Sheet, Text } from '@/ui/kit';
import { Screen } from '@/ui/Screen';
import { ACTION_NAME, capOf, radius, space, themed, usePalette, useWide } from '@/ui/theme';

const useStyles = themed((p) => ({
  split: { flex: 1, flexDirection: 'row', backgroundColor: p.paper },
  side: { flexGrow: 0, flexShrink: 0, flexBasis: 440, borderLeftWidth: 1, borderLeftColor: p.rule },
  sideContent: { padding: space.l, gap: space.l },
  tabs: { flexDirection: 'row', gap: space.xs },
  tab: {
    flex: 1, minHeight: 52, paddingHorizontal: space.xs, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.ruleStrong,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderBottomWidth: 4,
  },
}));

export default function CaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStyles();
  const wide = useWide();
  const found = useCase(id);
  const [closing, setClosing] = useState(false);

  if (!found) {
    return (
      <Screen>
        <Text variant="heading">This case is not on this device</Text>
        <Button label="Back to cases" kind="secondary" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  const { c, patient, facility } = found;
  const alerts = currentAlerts(c);
  const openReport = () => router.push({ pathname: '/case/[id]/report', params: { id } });

  const main = (
    <Screen footer={wide ? null : <CaseBar c={c} onOpen={openReport} />}>
      <PatientHeader patient={patient} facilityName={facility.name} />
      {alerts.length && c.status === 'open' ? (
        <Banner tone="alarm" title="Needs action now">
          {alerts.map((a) => <Text key={a}>{a}</Text>)}
        </Banner>
      ) : null}
      {c.status === 'closed' ? (
        <Sheet>
          <Text variant="heading">Case concluded</Text>
          <Text>{c.conclusion || 'No conclusion was written.'}</Text>
          <Button small kind="secondary" label="Reopen case" style={{ alignSelf: 'flex-start' }} onPress={() => updateCase(c.id, (x) => ({ ...x, status: 'open', updatedAt: Date.now() }))} />
        </Sheet>
      ) : closing ? (
        <Conclude c={c} onDone={() => setClosing(false)} />
      ) : (
        <>
          <ActionTabs c={c} />
          <ActionPanel c={c} patient={patient} facility={facility} onClose={() => setClosing(true)} />
        </>
      )}
      <CaseRecord c={c} />
      {c.status === 'open' && !closing ? (
        <Button label="Conclude case" kind="quiet" style={flush} onPress={() => setClosing(true)} />
      ) : null}
    </Screen>
  );

  return (
    <>
      <Stack.Screen options={{ title: patient.name }} />
      {wide ? (
        <View style={s.split}>
          <View style={{ flex: 1 }}>{main}</View>
          <ScrollView style={s.side} contentContainerStyle={s.sideContent}>
            <Text variant="title">Case so far</Text>
            <Report c={c} />
          </ScrollView>
        </View>
      ) : (
        main
      )}
    </>
  );
}

function PatientHeader({ patient, facilityName }: { patient: Patient; facilityName: string }) {
  const p = usePalette();
  const age = patientAge(patient);
  const facts = [
    age === null ? 'Age not recorded' : `${age} y`,
    patient.sex,
    patient.weightKg ? `${patient.weightKg} kg` : 'Weight not recorded',
    facilityName,
  ].filter(Boolean);
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
      <View style={{ flex: 1 }}>
        <Text variant="soft">{facts.join(' · ')}</Text>
        {hasRecordedAllergies(patient.allergies) ? (
          <Text variant="strong" color={p.alarm}>{`Allergies: ${patient.allergies}`}</Text>
        ) : (
          <Text variant="soft">{patient.allergies ? `Allergies: ${patient.allergies}` : 'Allergies not recorded'}</Text>
        )}
      </View>
      <Button small kind="quiet" label="Edit patient" onPress={() => router.push({ pathname: '/patient/[id]', params: { id: patient.id } })} />
    </Row>
  );
}

function ActionTabs({ c }: { c: Case }) {
  const s = useStyles();
  const p = usePalette();
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {actionKindSchema.options.map((action) => {
        const { cap, tint } = capOf(p, action);
        const active = c.activeAction === action;
        const waiting = waitingCount(c, action);
        return (
          <Pressable
            key={action}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => goToAction(c.id, action, false)}
            style={[s.tab, { borderBottomColor: cap }, active && { backgroundColor: tint, borderColor: cap }]}
          >
            <Text variant={active ? 'strong' : 'label'} color={active ? cap : undefined} style={{ textAlign: 'center', fontSize: 14, lineHeight: 18 }}>
              {ACTION_NAME[action]}
            </Text>
            {waiting ? <Text variant="small">{`${waiting} waiting`}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function Conclude({ c, onDone }: { c: Case; onDone: () => void }) {
  const [text, setText] = useState(c.conclusion);
  const pending = waitingCount(c, 'test');
  return (
    <Sheet>
      <Text variant="heading">Conclude the case</Text>
      {pending ? <Banner tone="amber" title={`${pending} result${pending === 1 ? ' is' : 's are'} still pending`} /> : null}
      <ClinicalInput label="Diagnosis, plan and follow-up" value={text} onChangeText={setText} multiline />
      <Row>
        <Button
          label="Conclude case"
          disabled={!text.trim()}
          onPress={() => {
            updateCase(c.id, (x) => ({ ...x, status: 'closed', conclusion: text.trim(), updatedAt: Date.now() }));
            onDone();
          }}
        />
        <Button label="Keep working" kind="quiet" onPress={onDone} />
      </Row>
    </Sheet>
  );
}
