import { router, useLocalSearchParams } from 'expo-router';

import { Report } from '@/case/Report';
import { useCase } from '@/case/useCase';
import { Text } from '@/ui/kit';
import { Screen } from '@/ui/Screen';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const found = useCase(id);
  return <Screen>{found ? <Report c={found.c} onNavigate={() => router.back()} /> : <Text>This case is not on this device.</Text>}</Screen>;
}
