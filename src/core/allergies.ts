/**
 * Local cross-check of a medicine against the recorded allergies, independent
 * of the AI. It covers common classes only: silence is not clearance.
 */
const CLASSES: { label: string; allergy: RegExp; medicine: RegExp }[] = [
  {
    label: 'penicillin',
    allergy: /penicillin|amoxicillin|ampicillin|augmentin|co-?amoxiclav|beta-?lactam/i,
    medicine: /cillin\b|cillin\/|co-?amoxiclav|augmentin|tazocin|pip.?tazo/i,
  },
  {
    label: 'cephalosporin (possible cross-reaction with penicillin allergy)',
    allergy: /penicillin|amoxicillin|ampicillin|augmentin|co-?amoxiclav|cephalosporin|\bcef|\bceph|beta-?lactam/i,
    medicine: /\bcef|\bceph/i,
  },
  {
    label: 'sulfonamide',
    allergy: /sul(?:f|ph)a(?!te)|sul(?:f|ph)onamide|co-?trimoxazole|bactrim|septrin/i,
    medicine: /sul(?:f|ph)a(?!te)|co-?trimoxazole|bactrim|septrin/i,
  },
  {
    label: 'NSAID / aspirin',
    allergy: /nsaid|aspirin|acetylsalicylic|ibuprofen|diclofenac|naproxen|ketorolac/i,
    medicine: /aspirin|acetylsalicylic|ibuprofen|diclofenac|naproxen|ketorolac|ketoprofen|indomethacin|meloxicam|piroxicam|celecoxib/i,
  },
  {
    label: 'macrolide',
    allergy: /macrolide|erythromycin|azithromycin|clarithromycin/i,
    medicine: /erythromycin|azithromycin|clarithromycin/i,
  },
  {
    label: 'fluoroquinolone',
    allergy: /quinolone|floxacin/i,
    medicine: /floxacin/i,
  },
  {
    label: 'opioid',
    allergy: /opioid|opiate|morphine|codeine/i,
    medicine: /morphine|codeine/i,
  },
];

const NONE_RE = /^(?:none|nil|no|nkda|nka|no known(?: drug)? allerg(?:y|ies)|-)\.?$/i;

export const hasRecordedAllergies = (allergies: string) => allergies.trim() !== '' && !NONE_RE.test(allergies.trim());

export function allergyConflict(allergies: string, medicineName: string): string | null {
  if (!hasRecordedAllergies(allergies)) return null;
  const direct = allergies
    .split(/[,;/\n]| and /i)
    .map((a) => a.replace(/\(.*?\)/g, '').trim().toLowerCase())
    .find((a) => a.length > 3 && medicineName.toLowerCase().includes(a));
  if (direct) return direct;
  return CLASSES.find((c) => c.allergy.test(allergies) && c.medicine.test(medicineName))?.label ?? null;
}
