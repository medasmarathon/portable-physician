import { changeSettings } from '@/state/store';

import { Button, Sheet, Text } from './kit';
import { Screen } from './Screen';

/** Shown once: what the app does with patient data, and where responsibility sits. */
export function Welcome() {
  return (
    <Screen top>
      <Text variant="title">Portable Physician</Text>
      <Text>Work through a case step by step, with suggestions that show their evidence and fit what your facility has.</Text>
      <Sheet>
        <Text variant="heading">Before you start</Text>
        <Text variant="strong">For licensed clinicians</Text>
        <Text variant="soft">Suggestions can be wrong or incomplete. You make every diagnosis and prescription. This app is not a certified medical device and not for emergencies where a delay matters.</Text>
        <Text variant="strong">Records stay on this device</Text>
        <Text variant="soft">There is no account and no server copy. If you lose the device or remove the app, the records are gone.</Text>
        <Text variant="strong">What the AI receives</Text>
        <Text variant="soft">When you ask for a suggestion, the case goes to the AI service you connect: age, sex, weight, history and findings, but not the patient’s name. Medical search terms go to PubMed. Follow your facility’s rules on sharing patient data, and leave identifying details out of notes.</Text>
      </Sheet>
      <Button label="I understand" onPress={() => changeSettings({ noticeAccepted: true })} />
    </Screen>
  );
}
