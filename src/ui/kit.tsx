import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  Text as RNText,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import { font, radius, space, themed, usePalette, type Palette } from './theme';

const useText = themed((p) => ({
  title: { fontFamily: font.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.3, color: p.ink },
  heading: { fontFamily: font.bold, fontSize: 17, lineHeight: 23, color: p.ink },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: p.ink },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 23, color: p.ink },
  soft: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: p.inkSoft },
  label: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: p.inkSoft },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: p.inkFaint },
}));

export type TextVariant = 'title' | 'heading' | 'body' | 'strong' | 'soft' | 'label' | 'small';

export function Text({ variant = 'body', color, style, ...rest }: TextProps & { variant?: TextVariant; color?: string }) {
  const s = useText();
  const heading = variant === 'title' || variant === 'heading';
  return <RNText accessibilityRole={heading ? 'header' : undefined} style={[s[variant], color ? { color } : null, style]} {...rest} />;
}

const useButton = themed((p) => ({
  base: {
    minHeight: 46, paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.control, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.s,
  },
  secondary: { backgroundColor: p.sheet, borderColor: p.ruleStrong },
  quiet: { backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: space.s },
  small: { minHeight: 44, paddingHorizontal: space.m },
  text: { fontFamily: font.bold, fontSize: 16, lineHeight: 21, textAlign: 'center' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.75 },
}));

/** Lines a quiet button's label up with the text around it. */
export const flush: ViewStyle = { alignSelf: 'flex-start', marginLeft: -(space.s + 1) };

export function Button({
  label,
  onPress,
  kind = 'primary',
  color,
  disabled,
  small,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet';
  color?: string;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const s = useButton();
  const p = usePalette();
  const accent = color ?? p.scrub;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.base,
        small && s.small,
        kind === 'primary' ? { backgroundColor: accent, borderColor: accent } : s[kind],
        pressed && s.pressed,
        disabled && s.disabled,
        style,
      ]}
    >
      <RNText style={[s.text, { color: kind === 'primary' ? p.onCap : kind === 'quiet' ? accent : p.ink }]}>{label}</RNText>
    </Pressable>
  );
}

const useChip = themed((p) => ({
  chip: {
    minHeight: 44, paddingHorizontal: space.m, justifyContent: 'center', borderRadius: radius.control, borderWidth: 1,
    borderColor: p.ruleStrong, backgroundColor: p.sheet,
  },
  text: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: p.ink },
}));

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress: () => void; color?: string }) {
  const s = useChip();
  const p = usePalette();
  const accent = color ?? p.scrub;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [s.chip, selected && { backgroundColor: accent, borderColor: accent }, pressed && { opacity: 0.7 }]}
    >
      <RNText style={[s.text, selected && { color: p.onCap }]}>{label}</RNText>
    </Pressable>
  );
}

const useSurface = themed((p) => ({
  ink: { backgroundColor: p.sheet, borderColor: p.rule, borderWidth: 1, borderRadius: radius.sheet, padding: space.l, gap: space.s },
  pencil: {
    backgroundColor: 'transparent', borderColor: p.pencil, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.sheet,
    padding: space.l, gap: space.s,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center' },
}));

/** Ink: something recorded or set by the physician. Pencil: something the AI proposes. */
export function Sheet({ as = 'ink', style, children }: { as?: 'ink' | 'pencil'; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={[useSurface()[as], style]}>{children}</View>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[useSurface().row, style]}>{children}</View>;
}

export function Banner({ tone, title, children }: { tone: 'alarm' | 'amber' | 'scrub'; title?: string; children?: ReactNode }) {
  const p: Palette = usePalette();
  return (
    <View
      accessibilityRole={tone === 'alarm' ? 'alert' : undefined}
      style={{ backgroundColor: p[`${tone}Tint`], borderRadius: radius.sheet, padding: space.m, gap: space.xs }}
    >
      {title ? <Text variant="strong" color={p[tone]}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function Working({ label, onCancel }: { label: string; onCancel?: () => void }) {
  const p = usePalette();
  return (
    <Row style={{ flexWrap: 'nowrap', minHeight: 48 }}>
      <ActivityIndicator color={p.scrub} />
      <Text variant="soft" style={{ flex: 1 }} accessibilityLiveRegion="polite" numberOfLines={2}>
        {label}
      </Text>
      {onCancel ? <Button kind="quiet" small label="Cancel" onPress={onCancel} /> : null}
    </Row>
  );
}

/** A labelled section that starts closed. */
export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const p = usePalette();
  return (
    <View style={{ gap: space.s }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 40, justifyContent: 'center' }}
      >
        <Text variant="label" color={p.scrub}>{`${open ? '−' : '+'} ${label}`}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

export function confirm(title: string, message: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}
