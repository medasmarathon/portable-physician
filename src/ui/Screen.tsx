import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/state/store';

import { Banner, Text } from './kit';
import { space, themed } from './theme';

const useStyles = themed((p) => ({
  fill: { flex: 1, backgroundColor: p.paper },
  content: { padding: space.l, gap: space.l, width: '100%', maxWidth: 720, alignSelf: 'center' },
}));

/** Scrolling page. `top` adds the status-bar inset on screens without a navigation header. */
export function Screen({ children, footer, top }: { children: ReactNode; footer?: ReactNode; top?: boolean }) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const saveError = useStore((state) => state.saveError);
  return (
    <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'} keyboardVerticalOffset={top ? 0 : 56}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.content,
          top && { paddingTop: insets.top + space.xl },
          { paddingBottom: space.xxl + (footer ? 0 : insets.bottom) },
        ]}
      >
        {saveError ? (
          <Banner tone="alarm" title="Changes are not being saved">
            <Text variant="soft">Write important details down elsewhere. {saveError}</Text>
          </Banner>
        ) : null}
        {children}
      </ScrollView>
      {footer ? <View>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}
