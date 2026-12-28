import { useEffect, useRef, useState } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';

import { getDictationProvider } from '@/input/dictation';

import { Button, Text } from './kit';
import { font, radius, space, themed, usePalette } from './theme';

const useStyles = themed((p) => ({
  wrap: { gap: space.xs },
  field: {
    fontFamily: font.regular, fontSize: 16, color: p.ink, backgroundColor: p.well, borderRadius: radius.control, borderWidth: 1,
    borderColor: p.rule, paddingHorizontal: space.m, paddingVertical: 11, minHeight: 46,
  },
  // The browser draws its own outline. On Android an outline on focus would reset the field's padding.
  focused: { borderColor: p.scrub, ...(Platform.OS === 'web' ? { outlineColor: p.scrub } : null) },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
}));

type Props = Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> & {
  label?: string;
  hint?: string;
  value: string;
  onChangeText: (text: string) => void;
};

/**
 * The one way text enters the app. Voice input plugs in here (see
 * input/dictation.ts) and then works in every field at once.
 */
export function ClinicalInput({ label, hint, value, onChangeText, multiline, onFocus, onBlur, ...rest }: Props) {
  const s = useStyles();
  const p = usePalette();
  const [focused, setFocused] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const stop = useRef<(() => void) | null>(null);
  const dictation = rest.secureTextEntry ? null : getDictationProvider();

  useEffect(() => () => stop.current?.(), []);

  const toggleVoice = async () => {
    if (listening) return stop.current?.();
    const before = value.trim() ? `${value.trimEnd()} ` : '';
    setVoiceError('');
    setListening(true);
    try {
      stop.current = await dictation!.start({
        onText: (text) => onChangeText(before + text),
        onEnd: (error) => {
          setListening(false);
          if (error) setVoiceError(error);
        },
      });
    } catch (error) {
      setListening(false);
      setVoiceError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={s.wrap}>
      {label ? <Text variant="label">{label}</Text> : null}
      <TextInput
        accessibilityLabel={label ?? rest.placeholder}
        placeholderTextColor={p.inkFaint}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[s.field, multiline && s.multiline, focused && s.focused]}
        {...rest}
      />
      {hint ? <Text variant="small">{hint}</Text> : null}
      {dictation ? <Button small kind="secondary" label={listening ? 'Stop dictation' : 'Dictate'} onPress={toggleVoice} /> : null}
      {voiceError ? <Text variant="small" color={p.alarm}>{voiceError}</Text> : null}
    </View>
  );
}
