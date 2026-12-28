import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Share } from 'react-native';

import { useCase } from '@/case/useCase';
import { buildHandoff } from '@/core/engine/handoff';
import { actionKindSchema, type Task } from '@/core/schemas';
import { cancelRun, clearRun, runWithPastedReply, useRun } from '@/state/runs';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Banner, Button, Row, Sheet, Text, Working } from '@/ui/kit';
import { Screen } from '@/ui/Screen';

const asTask = (value: string): Task => {
  const parsed = actionKindSchema.safeParse(value);
  return parsed.success ? parsed.data : 'report';
};

/** Uses the physician's own AI app: copy the question out, paste the answer back. */
export default function HandoffScreen() {
  const params = useLocalSearchParams<{ id: string; task: string }>();
  const task = asTask(params.task);
  const found = useCase(params.id);
  const run = useRun(params.id, task);
  const [copied, setCopied] = useState(false);
  const [reply, setReply] = useState('');
  const { c, patient, facility } = found ?? {};
  const prompt = useMemo(() => (c && patient && facility ? buildHandoff(task, c, patient, facility) : ''), [c, patient, facility, task]);
  if (!found) return <Screen><Text>This case is not on this device.</Text></Screen>;

  const submit = async () => {
    if (await runWithPastedReply(params.id, task, reply)) router.back();
  };

  return (
    <Screen>
      <Sheet>
        <Text variant="heading">1. Ask your AI app</Text>
        <Text variant="soft">Paste this into Claude, ChatGPT or another assistant with web search turned on. It contains the case without the patient’s name.</Text>
        <Row>
          <Button
            label={copied ? 'Copied' : 'Copy question'}
            onPress={async () => {
              await Clipboard.setStringAsync(prompt);
              setCopied(true);
            }}
          />
          {Platform.OS !== 'web' ? <Button label="Share to app" kind="secondary" onPress={() => void Share.share({ message: prompt })} /> : null}
        </Row>
      </Sheet>
      <Sheet>
        <Text variant="heading">2. Paste the whole reply</Text>
        <ClinicalInput
          accessibilityLabel="Reply from your AI app"
          value={reply}
          onChangeText={(text) => {
            setReply(text);
            if (run?.status === 'failed') clearRun(params.id, task);
          }}
          multiline
          autoCorrect={false}
          autoCapitalize="none"
          hint="Every cited article is looked up in PubMed before anything is shown."
        />
        {run?.status === 'failed' ? <Banner tone="alarm" title="This reply could not be used"><Text variant="soft">{run.error}</Text></Banner> : null}
        {run?.status === 'running' ? (
          <Working label={run.progress} onCancel={() => cancelRun(params.id, task)} />
        ) : (
          <Row>
            <Button label="Check and use reply" disabled={!reply.trim()} onPress={submit} />
            <Button label="Paste" kind="secondary" onPress={async () => setReply(await Clipboard.getStringAsync())} />
          </Row>
        )}
      </Sheet>
    </Screen>
  );
}
