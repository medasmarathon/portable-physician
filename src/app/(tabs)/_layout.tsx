import { Tabs } from 'expo-router';

import { font, space, usePalette, useWide } from '@/ui/theme';

export default function TabsLayout() {
  const p = usePalette();
  const wide = useWide();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarIconStyle: { display: 'none' },
        tabBarLabelPosition: 'beside-icon',
        tabBarLabelStyle: { fontFamily: font.bold, fontSize: 15, marginLeft: wide ? space.s : 0 },
        tabBarActiveTintColor: p.scrub,
        tabBarActiveBackgroundColor: wide ? p.scrubTint : undefined,
        tabBarInactiveTintColor: p.inkSoft,
        tabBarStyle: { backgroundColor: p.paper, borderColor: p.rule, ...(wide ? { minWidth: 200, width: 200 } : null) },
        sceneStyle: { backgroundColor: p.paper },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Cases' }} />
      <Tabs.Screen name="patients" options={{ title: 'Patients' }} />
      <Tabs.Screen name="facilities" options={{ title: 'Facilities' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
