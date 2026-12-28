import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_500Medium,
  AtkinsonHyperlegibleNext_700Bold,
  useFonts,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { loadStore, useStore } from '@/state/store';
import { Button, Text } from '@/ui/kit';
import { font, space, usePalette } from '@/ui/theme';
import { Welcome } from '@/ui/Welcome';

export default function RootLayout() {
  const p = usePalette();
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_700Bold,
  });
  const status = useStore((s) => s.status);
  const loadError = useStore((s) => s.loadError);
  const accepted = useStore((s) => s.settings.noticeAccepted);

  useEffect(() => {
    void loadStore();
  }, []);
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(p.paper);
  }, [p]);

  if (status === 'loading' || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: p.paper }}>
        <ActivityIndicator color={p.scrub} />
      </View>
    );
  }
  if (status === 'failed') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: space.m, padding: space.xl, backgroundColor: p.paper }}>
        <Text variant="heading">Your records could not be opened</Text>
        <Text variant="soft">{loadError}</Text>
        <Button label="Try again" onPress={() => void loadStore()} />
      </View>
    );
  }
  if (!accepted) return <Welcome />;

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: p.paper },
          headerTintColor: p.scrub,
          headerTitleStyle: { fontFamily: font.bold, fontSize: 18, color: p.ink },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: p.paper },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen name="case/new" options={{ title: 'New case' }} />
        <Stack.Screen name="case/[id]/index" options={{ title: 'Case' }} />
        <Stack.Screen name="case/[id]/report" options={{ title: 'Case so far' }} />
        <Stack.Screen name="case/[id]/handoff" options={{ title: 'Use your AI app' }} />
        <Stack.Screen name="patient/[id]" options={{ title: 'Patient' }} />
        <Stack.Screen name="facility/[id]" options={{ title: 'Facility' }} />
      </Stack>
    </>
  );
}
