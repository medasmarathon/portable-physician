import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';

import { entriesSince, reportAsText } from '@/core/case';
import { entryText } from '@/core/context';
import type { Case } from '@/core/types';
import { cancelRun, useRun } from '@/state/runs';
import { Evidence, Separates } from '@/ui/Evidence';
import { Banner, Button, flush, Row, Sheet, Text, Working } from '@/ui/kit';
import { ACTION_NAME, capOf, space, usePalette } from '@/ui/theme';

import { DiagnosisLine } from './Differential';
import { askAi, goToAction, useConnection } from './useCase';

/** The report to date: what we know, what each on-screen item would tell apart, and what to do next. */
export function Report({ c, onNavigate }: { c: Case; onNavigate?: () => void }) {
  const p = usePalette();
  const run = useRun(c.id, 'report');
  const connection = useConnection();
  const [copied, setCopied] = useState(false);
  const report = c.report;
  const added = report ? entriesSince(c, report) : 0;

  const copy = async () => {
    await Clipboard.setStringAsync(reportAsText(c));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <View style={{ gap: space.l }}>
      {run?.status === 'running' ? (
        <Sheet as="pencil"><Working label={run.progress} onCancel={() => cancelRun(c.id, 'report')} /></Sheet>
      ) : (
        <View style={{ gap: space.s }}>
          {run?.status === 'failed' ? (
            <Banner tone="alarm" title="The report could not be prepared"><Text variant="soft">{run.error}</Text></Banner>
          ) : null}
          {report && added > 0 ? (
            <Banner tone="amber" title="Out of date">
              <Text variant="soft">{`The record has changed ${added === 1 ? 'once' : `${added} times`} since this report.`}</Text>
            </Banner>
          ) : null}
          {!report || added > 0 ? (
            <Button label={connection === 'none' ? 'Connect your AI for a report' : report ? 'Update report' : 'Prepare report'} onPress={() => askAi(c.id, 'report')} />
          ) : (
            <Button label="Prepare again" kind="quiet" style={flush} onPress={() => askAi(c.id, 'report')} />
          )}
        </View>
      )}

      {report ? (
        <>
          {report.output.alerts.length ? (
            <Banner tone="alarm" title="Needs action now">
              {report.output.alerts.map((a) => <Text key={a}>{a}</Text>)}
            </Banner>
          ) : null}
          <Text>{report.output.summary}</Text>

          <Section title="What we know">
            {report.output.known.map((k) => (
              <View key={k.finding}>
                <Text variant="strong">{k.finding}</Text>
                <Text variant="soft">{k.meaning}</Text>
              </View>
            ))}
          </Section>

          <Section title="Where the diagnosis stands">
            {report.output.differential.map((d) => (
              <View key={d.diagnosis} style={{ gap: space.xs, paddingBottom: space.s }}>
                <DiagnosisLine item={d} />
                <Text variant="soft">{d.because}</Text>
                {d.supports.length ? <Text variant="soft"><Text variant="label">For: </Text>{d.supports.join('; ')}</Text> : null}
                {d.against.length ? <Text variant="soft"><Text variant="label">Against: </Text>{d.against.join('; ')}</Text> : null}
                {d.wouldConfirm ? <Text variant="soft"><Text variant="label">Would settle it: </Text>{d.wouldConfirm}</Text> : null}
                <Evidence refs={d.evidence} sources={report.sources} />
              </View>
            ))}
          </Section>

          {report.output.unknown.length ? (
            <Section title="What is still missing">
              {report.output.unknown.map((u) => <Text key={u}>{u}</Text>)}
            </Section>
          ) : null}

          {report.output.onScreen.length ? (
            <Section title="What each item on screen would tell us">
              {report.output.onScreen.map((o) => (
                <View key={o.item} style={{ gap: 2 }}>
                  <Text variant="strong">{o.item}</Text>
                  <Separates names={o.separates} color={p.scrub} />
                  <Text variant="soft">{o.meaning}</Text>
                </View>
              ))}
            </Section>
          ) : null}

          {report.output.actions.length ? (
            <View style={{ gap: space.m }}>
              <Text variant="heading">Suggested actions</Text>
              {report.output.actions.map((a) => {
                const { cap } = capOf(p, a.action);
                return (
                  <Sheet as="pencil" key={`${a.action}-${a.what}`}>
                    <Text variant="label" color={cap}>{ACTION_NAME[a.action]}</Text>
                    <Text variant="strong">{a.what}</Text>
                    <Separates names={a.separates} color={cap} />
                    <Text variant="soft">{a.why}</Text>
                    <Evidence refs={a.evidence} sources={report.sources} />
                    {c.status === 'open' ? (
                      <Button
                        small
                        kind="secondary"
                        style={{ alignSelf: 'flex-start' }}
                        label={`Go to ${ACTION_NAME[a.action].toLowerCase()}`}
                        onPress={() => {
                          goToAction(c.id, a.action, true);
                          onNavigate?.();
                        }}
                      />
                    ) : null}
                  </Sheet>
                );
              })}
            </View>
          ) : null}
          {report.withheld.length ? (
            <Text variant="small">{`Held back because no source could be confirmed: ${report.withheld.join('; ')}.`}</Text>
          ) : null}

          <Row>
            <Button small kind="secondary" label={copied ? 'Copied' : 'Copy report as text'} onPress={copy} />
          </Row>
          <Text variant="small">Draft from {report.via}. Review it before relying on it or sharing it.</Text>
        </>
      ) : (
        <Section title="Recorded so far">
          <Text>{c.complaint}</Text>
          {c.entries.map((e) => <Text key={e.id} variant="soft">{entryText(e)}</Text>)}
        </Section>
      )}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Sheet style={{ gap: space.m }}>
      <Text variant="heading">{title}</Text>
      {children}
    </Sheet>
  );
}
