/**
 * Where voice input plugs in. Every clinical text field is a <ClinicalInput>,
 * and ClinicalInput shows a microphone as soon as a provider is registered:
 *
 *   setDictationProvider(new ExpoSpeechDictation());
 *
 * No provider is registered yet, so no microphone is shown.
 */
export type DictationHandlers = {
  /** Called with the full text of the current utterance; `final` when it is finished. */
  onText: (text: string, final: boolean) => void;
  onEnd: (error?: string) => void;
};

export interface DictationProvider {
  /** Starts listening and resolves to a function that stops it. */
  start(handlers: DictationHandlers): Promise<() => void>;
}

let provider: DictationProvider | null = null;

export const setDictationProvider = (next: DictationProvider | null) => {
  provider = next;
};
export const getDictationProvider = () => provider;
