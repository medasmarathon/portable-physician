import { useState } from 'react';
import { Linking, Platform } from 'react-native';

import { MODELS } from '@/core/engine/claude';
import { createClient } from '@/state/runs';
import { changeApiKey, changeSettings, useStore } from '@/state/store';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Banner, Button, Chip, Row, Sheet, Text, Working } from '@/ui/kit';
import { Screen } from '@/ui/Screen';

const CONSOLE_KEYS = 'https://platform.claude.com/settings/keys';
const PLAN_CREDITS = 'https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers';

export default function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const encrypted = useStore((s) => s.encrypted);
  return (
    <Screen top>
      <Text variant="title">Settings</Text>
      <Sheet>
        <Text variant="heading">Your AI</Text>
        <Text variant="soft">Suggestions use your own AI account. This app has no server and takes no payment.</Text>
        <Row>
          <Chip label="Claude, directly" selected={settings.connection === 'api'} onPress={() => changeSettings({ connection: 'api' })} />
          <Chip label="Any AI app, by copy and paste" selected={settings.connection === 'handoff'} onPress={() => changeSettings({ connection: 'handoff' })} />
        </Row>
      </Sheet>
      {settings.connection === 'api' ? <ClaudeSettings /> : null}
      {settings.connection === 'handoff' ? (
        <Sheet>
          <Text variant="heading">Copy and paste</Text>
          <Text variant="soft">Works with any subscription: Claude, ChatGPT, Gemini and others. Each time you ask for a suggestion, the app writes the question, you paste it into your AI app, and you paste the reply back here.</Text>
          <Text variant="soft">Turn on web search in that app. Replies without real sources are not used.</Text>
        </Sheet>
      ) : null}
      <Sheet>
        <Text variant="heading">Patient records</Text>
        <Text variant="soft">
          {encrypted
            ? 'Stored on this device only, encrypted.'
            : Platform.OS === 'web'
              ? 'The web version is for testing. Records are stored in this browser without encryption, so do not enter real patients.'
              : 'This development build stores records without encryption. Do not enter real patients.'}
        </Text>
      </Sheet>
    </Screen>
  );
}

function ClaudeSettings() {
  const settings = useStore((s) => s.settings);
  const apiKey = useStore((s) => s.apiKey);
  const [draft, setDraft] = useState('');
  const [state, setState] = useState<{ status: 'idle' | 'checking' | 'saved' | 'failed'; message: string }>({ status: 'idle', message: '' });

  const connect = async () => {
    setState({ status: 'checking', message: '' });
    const key = draft.trim();
    try {
      await createClient(key).models.retrieve(settings.model);
      await changeApiKey(key);
      setDraft('');
      setState({ status: 'saved', message: '' });
    } catch (error) {
      const status = (error as { status?: number }).status;
      setState({
        status: 'failed',
        message:
          status === 401
            ? 'Claude did not accept this key. Copy it again from the Console.'
            : status === 403 || status === 404
              ? 'This key cannot use the selected model. Choose another model or key.'
              : 'Claude could not be reached, so the key was not saved. Check the network and try again.',
      });
    }
  };

  return (
    <Sheet>
      <Text variant="heading">Claude API key</Text>
      {apiKey ? (
        <>
          <Text>{`Connected with the key ending in ${apiKey.slice(-4)}.`}</Text>
          <Button small kind="secondary" label="Remove key" style={{ alignSelf: 'flex-start' }} onPress={() => void changeApiKey('')} />
        </>
      ) : (
        <>
          <Text variant="soft">Create a key in the Claude Console and paste it here. Usage is billed to that account.</Text>
          <Text variant="soft">Claude Max, Ultra and Team plans include monthly API credit you can link to it. Claude Pro and Free do not, so use copy and paste with those.</Text>
          <Row>
            <Button small kind="secondary" label="Open Claude Console" onPress={() => void Linking.openURL(CONSOLE_KEYS)} />
            <Button small kind="quiet" label="About plan credit" onPress={() => void Linking.openURL(PLAN_CREDITS)} />
          </Row>
          <ClinicalInput
            label="API key"
            value={draft}
            onChangeText={setDraft}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="sk-ant-…"
            hint={Platform.OS === 'web' ? 'Kept until you close this tab.' : 'Kept in this device’s secure storage.'}
          />
          {state.status === 'checking' ? <Working label="Checking the key" /> : <Button label="Connect" disabled={!draft.trim()} style={{ alignSelf: 'flex-start' }} onPress={connect} />}
          {state.status === 'failed' ? <Banner tone="alarm" title="Not connected"><Text variant="soft">{state.message}</Text></Banner> : null}
        </>
      )}
      <Text variant="label">Model</Text>
      <Row>
        {MODELS.map((m) => <Chip key={m.id} label={`${m.label}: ${m.note.toLowerCase()}`} selected={settings.model === m.id} onPress={() => changeSettings({ model: m.id })} />)}
      </Row>
      <Text variant="label">Search guideline websites as well as PubMed</Text>
      <Row>
        <Chip label="On" selected={settings.webSearch} onPress={() => changeSettings({ webSearch: true })} />
        <Chip label="Off" selected={!settings.webSearch} onPress={() => changeSettings({ webSearch: false })} />
      </Row>
      <Text variant="small">Web searches are billed by Anthropic on top of normal use. PubMed is free.</Text>
    </Sheet>
  );
}
