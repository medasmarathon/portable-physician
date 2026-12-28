import { View } from 'react-native';

import type { Patient } from '@/core/types';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Chip, Row, Text } from '@/ui/kit';
import { space } from '@/ui/theme';

export type PatientDraft = Omit<Patient, 'id' | 'updatedAt' | 'birthYear'> & { age: string };

export const EMPTY_PATIENT: PatientDraft = {
  name: '', age: '', sex: '', weightKg: '', pregnancy: '', allergies: '', conditions: '', currentMedicines: '',
};

export const toDraft = (p: Patient, year = new Date().getFullYear()): PatientDraft => ({
  ...p,
  age: p.birthYear === null ? '' : String(year - p.birthYear),
});

export const validAge = (age: string) => age.trim() === '' || (/^\d{1,3}$/.test(age.trim()) && Number(age) <= 120);

export function fromDraft(d: PatientDraft, id: string, now: Date): Patient {
  const { age, ...rest } = d;
  return {
    ...rest,
    id,
    name: d.name.trim(),
    weightKg: d.weightKg.replace(',', '.').trim(),
    pregnancy: d.sex === 'male' ? '' : d.pregnancy,
    birthYear: age.trim() ? now.getFullYear() - Number(age) : null,
    updatedAt: now.getTime(),
  };
}

export function PatientForm({ draft, onChange }: { draft: PatientDraft; onChange: (d: PatientDraft) => void }) {
  const set = <K extends keyof PatientDraft>(key: K) => (value: PatientDraft[K]) => onChange({ ...draft, [key]: value });
  return (
    <View style={{ gap: space.m }}>
      <ClinicalInput label="Name or record number" value={draft.name} onChangeText={set('name')} autoCapitalize="words" hint="Stays on this device. Never sent to the AI." />
      <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <ClinicalInput label="Age (years)" value={draft.age} onChangeText={set('age')} keyboardType="number-pad" hint={validAge(draft.age) ? undefined : 'Enter a whole number up to 120.'} />
        </View>
        <View style={{ flex: 1 }}>
          <ClinicalInput label="Weight (kg)" value={draft.weightKg} onChangeText={set('weightKg')} keyboardType="decimal-pad" />
        </View>
      </Row>
      <View style={{ gap: space.xs }}>
        <Text variant="label">Sex</Text>
        <Row>
          {(['female', 'male', 'other'] as const).map((sex) => (
            <Chip key={sex} label={sex[0]!.toUpperCase() + sex.slice(1)} selected={draft.sex === sex} onPress={() => set('sex')(draft.sex === sex ? '' : sex)} />
          ))}
        </Row>
      </View>
      {draft.sex !== 'male' && draft.sex !== '' ? (
        <ClinicalInput label="Pregnancy or breastfeeding" value={draft.pregnancy} onChangeText={set('pregnancy')} placeholder="Not pregnant, or 28 weeks" />
      ) : null}
      <ClinicalInput label="Allergies" value={draft.allergies} onChangeText={set('allergies')} placeholder="Penicillin (rash), or None" />
      <ClinicalInput label="Conditions" value={draft.conditions} onChangeText={set('conditions')} placeholder="Type 2 diabetes, hypertension" />
      <ClinicalInput label="Current medicines" value={draft.currentMedicines} onChangeText={set('currentMedicines')} placeholder="Metformin 500 mg twice daily" />
    </View>
  );
}
