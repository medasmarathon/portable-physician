import { useState } from 'react';
import { View } from 'react-native';

import { allergyConflict } from '@/core/allergies';
import type { MedicineEntry, Patient } from '@/core/types';
import { ClinicalInput } from '@/ui/ClinicalInput';
import { Banner, Button, Chip, Row, Text } from '@/ui/kit';
import { space, usePalette } from '@/ui/theme';

export type Order = Pick<MedicineEntry, 'name' | 'strength' | 'dose' | 'route' | 'frequency' | 'duration'>;
export const EMPTY_ORDER: Order = { name: '', strength: '', dose: '', route: '', frequency: '', duration: '' };

export function AllergyWarning({ patient, medicine }: { patient: Patient; medicine: string }) {
  const conflict = allergyConflict(patient.allergies, medicine);
  if (!conflict) return null;
  return (
    <Banner tone="alarm" title="Allergy on record">
      <Text variant="soft">{`Recorded: ${patient.allergies}. Match: ${conflict}.`}</Text>
    </Banner>
  );
}

/** Every medicine passes through this form, so the physician always confirms the full order. */
export function OrderForm({
  initial,
  strengths,
  patient,
  onSave,
  onCancel,
}: {
  initial: Order;
  strengths: string[];
  patient: Patient;
  onSave: (order: Order) => void;
  onCancel: () => void;
}) {
  const p = usePalette();
  const [order, setOrder] = useState(initial);
  const set = (key: keyof Order) => (value: string) => setOrder((o) => ({ ...o, [key]: value }));
  const complete = order.name.trim() && order.dose.trim() && order.route.trim() && order.frequency.trim() && (order.strength || !strengths.length);
  const doseForOtherStrength = initial.strength && order.strength !== initial.strength && order.dose.trim() && order.dose === initial.dose;
  return (
    <View style={{ gap: space.m }}>
      <AllergyWarning patient={patient} medicine={order.name} />
      <ClinicalInput label="Medicine" value={order.name} onChangeText={set('name')} />
      {strengths.length ? (
        <View style={{ gap: space.xs }}>
          <Text variant="label">Strength in stock</Text>
          <Row>
            {strengths.map((s) => (
              <Chip key={s} label={s} selected={order.strength === s} color={p.amber} onPress={() => set('strength')(s)} />
            ))}
          </Row>
        </View>
      ) : (
        <ClinicalInput label="Strength" value={order.strength} onChangeText={set('strength')} placeholder="500 mg" />
      )}
      <ClinicalInput label="Dose" value={order.dose} onChangeText={set('dose')} placeholder="1 tablet" />
      {doseForOtherStrength ? (
        <Banner tone="amber" title="Check the dose">
          <Text variant="soft">{`It was written for ${initial.strength}. You have changed the strength to ${order.strength || 'none'}.`}</Text>
        </Banner>
      ) : null}
      <ClinicalInput label="Route" value={order.route} onChangeText={set('route')} placeholder="Oral" />
      <ClinicalInput label="How often" value={order.frequency} onChangeText={set('frequency')} placeholder="Twice daily" />
      <ClinicalInput label="For how long" value={order.duration} onChangeText={set('duration')} placeholder="5 days" />
      <Row>
        <Button label="Record medicine" color={p.amber} disabled={!complete} onPress={() => onSave(order)} />
        <Button label="Cancel" kind="quiet" onPress={onCancel} />
      </Row>
      {!complete ? <Text variant="small">Strength, dose, route and how often are needed.</Text> : null}
    </View>
  );
}
