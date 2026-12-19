/**
 * NAAFIC Specialist Hospital — Modern Laboratory Information System (LIS) Registry
 * Aligned 1:1 with the Hospital Clinical Laboratory Request & Result Form:
 *   1. HEMATOLOGY (CBC + Differential Leukocyte Count + ESR + Malaria + Blood Grouping)
 *   2. BIOCHEMISTRY (Glucose, B. Urea, Creatinine, Uric Acid, Bilirubin, Cholesterol, Protein, SGOT, SGPT, ALP, Albumin, Sputum)
 *   3. SEROLOGY (Typhoid O/H, Paratyphoid A/B, Brucella, Proteus, VDRL, ASO, CRP, RF, Toxoplasmosis, HIV, H. pylori)
 *   4. URINALYSIS (Chemical + Pregnancy Test + Microscopical Examination)
 *   5. STOOL EXAMINATION (Macroscopical + Full Ova & Parasites Checklist)
 */

export type FlagType = 'Normal' | 'Low' | 'High' | 'Critical' | 'Positive' | 'Negative' | 'Reactive' | 'Non-Reactive' | 'Abnormal' | ''

export interface LISFieldDefinition {
  key: string
  label: string
  category: string
  inputType: 'number' | 'select' | 'text'
  unit?: string
  referenceRange?: string
  options?: string[]
  normalDefault?: string
  criticalLow?: number
  criticalHigh?: number
}

export interface LISResultItem extends LISFieldDefinition {
  value: string
  flag: FlagType
  comment?: string
}

export interface LISCategoryGroup {
  id: string
  title: string
  icon: string
  color: string
  tests: LISResultItem[]
}

export interface LabPanelItem extends LISFieldDefinition {}
export interface LabPanelDefinition {
  panelName: string
  label: string
  sampleType: string
  turnaroundTime: string
  items: LabPanelItem[]
}
export interface LabPanelResultItem {
  key: string
  label: string
  value: string
  unit: string
  referenceRange: string
  flag: FlagType
  comment?: string
  category: string
}

// ─── AUTO-FLAG INTERPRETATION ────────────────────────────────────────────────
export function autoFlag(
  value: string,
  referenceRange?: string,
  criticalLow?: number,
  criticalHigh?: number,
): FlagType {
  if (!value || !value.trim()) return ''
  const valTrim = value.trim()
  const lower = valTrim.toLowerCase()

  if (
    lower === 'negative' ||
    lower === 'neg' ||
    lower === 'non-reactive' ||
    lower === 'not detected' ||
    lower === 'absent' ||
    lower === 'normal' ||
    lower === 'nil' ||
    lower === 'none' ||
    lower === 'clear' ||
    lower === 'none seen' ||
    lower === 'rare' ||
    lower.startsWith('negative')
  ) {
    return 'Negative'
  }

  if (
    lower === 'positive' ||
    lower === 'reactive' ||
    lower === 'detected' ||
    lower === 'present' ||
    lower === 'seen' ||
    lower === 'abnormal' ||
    lower.startsWith('positive') ||
    lower.startsWith('reactive') ||
    lower.startsWith('present') ||
    lower === '1:160' ||
    lower === '1:320' ||
    lower === '1:400' ||
    lower === '1:800'
  ) {
    return 'Positive'
  }

  if (
    lower === 'trace' ||
    lower === 'equivocal' ||
    lower === 'weakly positive' ||
    lower === 'slightly turbid' ||
    lower === 'few' ||
    lower === '1:40' ||
    lower === '1:80' ||
    lower === '1:200'
  ) {
    return 'Low'
  }

  const num = parseFloat(valTrim)
  if (isNaN(num)) return ''

  if (criticalLow !== undefined && num <= criticalLow) return 'Critical'
  if (criticalHigh !== undefined && num >= criticalHigh) return 'Critical'

  if (!referenceRange) return 'Normal'

  const upToMatch = referenceRange.match(/^(?:up to|<)\s*([\d.]+)/i)
  const gtMatch = referenceRange.match(/^>\s*([\d.]+)/)
  const rangeMatch = referenceRange.match(/([\d.]+)\s*[–-]\s*([\d.]+)/)

  if (upToMatch) {
    const limit = parseFloat(upToMatch[1])
    return num <= limit ? 'Normal' : 'High'
  }
  if (gtMatch) {
    const limit = parseFloat(gtMatch[1])
    return num >= limit ? 'Normal' : 'Low'
  }
  if (rangeMatch) {
    const low = parseFloat(rangeMatch[1])
    const high = parseFloat(rangeMatch[2])
    if (num < low) return 'Low'
    if (num > high) return 'High'
    return 'Normal'
  }

  return 'Normal'
}

// ─── MASTER MEDICAL TEST CATALOG (5 CLINICAL SECTIONS) ──────────────────────
export const LIS_CATEGORY_METADATA: Record<string, { title: string; icon: string; color: string }> = {
  'HEMATOLOGY': { title: 'Hematology', icon: '🩸', color: 'purple' },
  'BIOCHEMISTRY': { title: 'Biochemistry', icon: '🧪', color: 'cyan' },
  'SEROLOGY': { title: 'Serology', icon: '🦠', color: 'emerald' },
  'URINALYSIS': { title: 'Urinalysis & Microscopical Examination', icon: '🩺', color: 'yellow' },
  'STOOL EXAMINATION': { title: 'Stool Examination', icon: '🧫', color: 'amber' },
  'OTHER': { title: 'Other Diagnostic Investigations', icon: '🔬', color: 'slate' },
}

export const LIS_TEST_DEFINITIONS: Record<string, LISFieldDefinition> = {
  // ── 1. HEMATOLOGY ──
  'hb': { key: 'hb', label: 'Hemoglobin (Hb)', category: 'HEMATOLOGY', inputType: 'number', unit: 'g/dL', referenceRange: '12.0 – 16.0', normalDefault: '14.0', criticalLow: 7.0, criticalHigh: 20.0 },
  'hct': { key: 'hct', label: 'Hematocrit (HCT)', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '36 – 48', normalDefault: '42', criticalLow: 20, criticalHigh: 60 },
  'rbc': { key: 'rbc', label: 'RBC Count', category: 'HEMATOLOGY', inputType: 'number', unit: 'mm³', referenceRange: '4.2 – 5.8', normalDefault: '4.8', criticalLow: 2.5, criticalHigh: 6.5 },
  'wbc': { key: 'wbc', label: 'WBC Count', category: 'HEMATOLOGY', inputType: 'number', unit: 'mm³', referenceRange: '4.0 – 11.0', normalDefault: '6.8', criticalLow: 2.0, criticalHigh: 30.0 },
  'plt': { key: 'plt', label: 'Platelets', category: 'HEMATOLOGY', inputType: 'number', unit: 'mm³', referenceRange: '150 – 450', normalDefault: '250', criticalLow: 50, criticalHigh: 1000 },
  'mcv': { key: 'mcv', label: 'MCV', category: 'HEMATOLOGY', inputType: 'number', unit: 'fL', referenceRange: '80 – 100', normalDefault: '88' },
  'mch': { key: 'mch', label: 'MCH', category: 'HEMATOLOGY', inputType: 'number', unit: 'pg', referenceRange: '27 – 32', normalDefault: '30' },
  'mchc': { key: 'mchc', label: 'MCHC', category: 'HEMATOLOGY', inputType: 'number', unit: 'g/dL', referenceRange: '32 – 36', normalDefault: '33.5' },
  // Differential Leukocyte Count (Formula)
  'neutrophils': { key: 'neutrophils', label: 'Neutrophils', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '40 – 70', normalDefault: '58' },
  'eosinophils': { key: 'eosinophils', label: 'Eosinophils', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '0 – 5', normalDefault: '2' },
  'basophils': { key: 'basophils', label: 'Basophils', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '0 – 1', normalDefault: '0.5' },
  'lymphocytes': { key: 'lymphocytes', label: 'Lymphocytes', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '20 – 40', normalDefault: '32' },
  'monocytes': { key: 'monocytes', label: 'Monocytes', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '0 – 7', normalDefault: '4' },
  'esr': { key: 'esr', label: 'ESR (VES) 1st Hr', category: 'HEMATOLOGY', inputType: 'number', unit: 'mm/Hr', referenceRange: '0 – 20', normalDefault: '8' },
  'esr_2hr': { key: 'esr_2hr', label: 'ESR (VES) 2nd Hr', category: 'HEMATOLOGY', inputType: 'number', unit: 'mm/2hrs', referenceRange: '0 – 40', normalDefault: '16' },
  'malaria_smear': { key: 'malaria_smear', label: 'Malaria Blood Smear', category: 'HEMATOLOGY', inputType: 'select', unit: 'Blood Smear', referenceRange: 'Negative', options: ['Negative (No parasites seen)', 'Positive (P. falciparum)', 'Positive (P. vivax)', 'Positive (Mixed)'], normalDefault: 'Negative (No parasites seen)' },
  'blood_group': { key: 'blood_group', label: 'Blood Grouping (ABO / Rh)', category: 'HEMATOLOGY', inputType: 'select', unit: 'ABO / Rh', referenceRange: 'Blood Group', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], normalDefault: 'O+' },

  // ── 2. BIOCHEMISTRY ──
  'glucose': { key: 'glucose', label: 'Glucose', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '75 – 115', normalDefault: '95', criticalLow: 50, criticalHigh: 400 },
  'urea': { key: 'urea', label: 'B. Urea (Blood Urea)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '10 – 50', normalDefault: '25' },
  'creatinine': { key: 'creatinine', label: 'Creatinine', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: 'Up to 1.3', normalDefault: '0.9', criticalHigh: 4.0 },
  'uric_acid': { key: 'uric_acid', label: 'Uric Acid', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '4 – 7', normalDefault: '5.2' },
  'bilirubin_direct': { key: 'bilirubin_direct', label: 'Bilirubin Direct', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '0 – 0.25', normalDefault: '0.1' },
  'bilirubin_total': { key: 'bilirubin_total', label: 'Bilirubin Total', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '0 – 1.1', normalDefault: '0.7' },
  'cholesterol_total': { key: 'cholesterol_total', label: 'Cholesterol Total', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '150 – 260', normalDefault: '185' },
  'total_protein': { key: 'total_protein', label: 'Total Protein', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'g/L', referenceRange: '6 – 8', normalDefault: '7.1' },
  'sgot': { key: 'sgot', label: 'SGOT (AST)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'U/L', referenceRange: '10 – 12', normalDefault: '11' },
  'sgpt': { key: 'sgpt', label: 'SGPT (ALT)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'U/L', referenceRange: '0 – 12', normalDefault: '9' },
  'alp': { key: 'alp', label: 'Alkaline Phosphatase (ALP)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'U/L', referenceRange: '30 – 120', normalDefault: '78' },
  'albumin': { key: 'albumin', label: 'Albumin', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'g/dL', referenceRange: '3.5 – 5.0', normalDefault: '4.2' },
  'sputum': { key: 'sputum', label: 'Sputum (AFB / Microscopy)', category: 'BIOCHEMISTRY', inputType: 'select', unit: 'Sputum', referenceRange: 'Negative', options: ['Negative (No AFB seen)', 'Positive (AFB 1+)', 'Positive (AFB 2+)', 'Positive (AFB 3+)'], normalDefault: 'Negative (No AFB seen)' },

  // ── 3. SEROLOGY ──
  'typhoid_o': { key: 'typhoid_o', label: 'Typhoid O Titer', category: 'SEROLOGY', inputType: 'select', unit: 'Titer', referenceRange: 'Negative (< 1:40)', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], normalDefault: 'Negative' },
  'typhoid_h': { key: 'typhoid_h', label: 'Typhoid H Titer', category: 'SEROLOGY', inputType: 'select', unit: 'Titer', referenceRange: 'Negative (< 1:40)', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], normalDefault: 'Negative' },
  'paratyphoid_a': { key: 'paratyphoid_a', label: 'Paratyphoid A Titer', category: 'SEROLOGY', inputType: 'select', unit: 'Titer', referenceRange: 'Negative (< 1:40)', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], normalDefault: 'Negative' },
  'paratyphoid_b': { key: 'paratyphoid_b', label: 'Paratyphoid B Titer', category: 'SEROLOGY', inputType: 'select', unit: 'Titer', referenceRange: 'Negative (< 1:40)', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], normalDefault: 'Negative' },
  'brucella': { key: 'brucella', label: 'Brucella abortus', category: 'SEROLOGY', inputType: 'select', unit: 'Titer', referenceRange: 'Negative (< 1:40)', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], normalDefault: 'Negative' },
  'proteus': { key: 'proteus', label: 'Proteus (Weil-Felix)', category: 'SEROLOGY', inputType: 'select', unit: 'Titer', referenceRange: 'Negative (< 1:40)', options: ['Negative', '1:40', '1:80', '1:160', '1:320'], normalDefault: 'Negative' },
  'vdrl': { key: 'vdrl', label: 'VDRL Test', category: 'SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'aso': { key: 'aso', label: 'Antistreptolysin O (ASO)', category: 'SEROLOGY', inputType: 'select', unit: 'IU/mL', referenceRange: 'Negative (< 1:200)', options: ['Negative', '1:200', '1:400', '1:800'], normalDefault: 'Negative' },
  'crp': { key: 'crp', label: 'C-Reactive Protein (CRP)', category: 'SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Negative', options: ['Negative', 'Positive', 'Weakly Positive'], normalDefault: 'Negative' },
  'rf': { key: 'rf', label: 'Rheumatoid Factor (RF)', category: 'SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'toxoplasmosis': { key: 'toxoplasmosis', label: 'Toxoplasmosis', category: 'SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'hiv': { key: 'hiv', label: 'HIV', category: 'SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'hpylori': { key: 'hpylori', label: 'H. pylori', category: 'SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'serology_other': { key: 'serology_other', label: 'Other Serology', category: 'SEROLOGY', inputType: 'text', unit: 'Finding', referenceRange: 'Negative', normalDefault: '' },

  // ── 4. URINALYSIS & MICROSCOPYCAL EXAMINATION ──
  'urine_reaction': { key: 'urine_reaction', label: 'Reaction (pH)', category: 'URINALYSIS', inputType: 'select', unit: 'pH', referenceRange: 'Acidic (5.0 – 8.0)', options: ['Acidic', 'Neutral', 'Alkaline'], normalDefault: 'Acidic' },
  'urine_glucose': { key: 'urine_glucose', label: 'Glucose (Urine)', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', '+', '++', '+++'], normalDefault: 'Negative' },
  'urine_protein': { key: 'urine_protein', label: 'Protein (Urine)', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', '+', '++', '+++'], normalDefault: 'Negative' },
  'urine_bilirubin': { key: 'urine_bilirubin', label: 'Bilirubin (Urine)', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Positive (+)'], normalDefault: 'Negative' },
  'urine_pregnancy': { key: 'urine_pregnancy', label: 'Urine for Pregnancy Test (UPT)', category: 'URINALYSIS', inputType: 'select', unit: 'Immunoassay', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'urine_others': { key: 'urine_others', label: 'Others (Urinalysis)', category: 'URINALYSIS', inputType: 'text', unit: 'Note', referenceRange: 'Normal', normalDefault: '' },
  // Microscopical Examination
  'urine_wbc': { key: 'urine_wbc', label: 'WBC (Pus Cells)', category: 'URINALYSIS', inputType: 'number', unit: '/HPF', referenceRange: '0 – 5', normalDefault: '2' },
  'urine_rbc': { key: 'urine_rbc', label: 'RBC (Urine)', category: 'URINALYSIS', inputType: 'number', unit: '/HPF', referenceRange: '0 – 2', normalDefault: '0' },
  'urine_epithelial': { key: 'urine_epithelial', label: 'Epithelial Cells', category: 'URINALYSIS', inputType: 'select', unit: '/HPF', referenceRange: 'Rare', options: ['Nil', 'Rare', 'Few', 'Moderate', 'Many'], normalDefault: 'Rare' },
  'urine_crystals': { key: 'urine_crystals', label: 'Crystals', category: 'URINALYSIS', inputType: 'select', unit: 'Microscopy', referenceRange: 'Nil', options: ['Nil', 'Calcium Oxalate seen', 'Uric Acid seen', 'Triple Phosphate seen'], normalDefault: 'Nil' },
  'urine_casts': { key: 'urine_casts', label: 'Casts', category: 'URINALYSIS', inputType: 'select', unit: 'Microscopy', referenceRange: 'Nil', options: ['Nil', 'Hyaline Casts seen', 'Granular Casts seen', 'RBC Casts seen'], normalDefault: 'Nil' },
  'urine_parasites': { key: 'urine_parasites', label: 'Parasites (Urine)', category: 'URINALYSIS', inputType: 'select', unit: 'Microscopy', referenceRange: 'None seen', options: ['None seen', 'Schistosoma haematobium ova seen', 'Trichomonas vaginalis seen'], normalDefault: 'None seen' },
  'urine_micro_other': { key: 'urine_micro_other', label: 'Other Microscopy', category: 'URINALYSIS', inputType: 'text', unit: 'Microscopy', referenceRange: 'Normal', normalDefault: '' },

  // ── 5. STOOL EXAMINATION ──
  'stool_macroscopical': { key: 'stool_macroscopical', label: 'Macroscopical (Color / Consistency)', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Macroscopic', referenceRange: 'Brown / Formed', options: ['Brown / Formed', 'Brown / Semi-formed', 'Soft / Yellow', 'Loose / Mucoid', 'Watery', 'Bloody / Mucoid'], normalDefault: 'Brown / Formed' },
  'stool_e_hist_veg': { key: 'stool_e_hist_veg', label: 'E. histolytica vegetative (Trophozoite)', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_e_hist_cysts': { key: 'stool_e_hist_cysts', label: 'E. histolytica cysts', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_giardia_troph': { key: 'stool_giardia_troph', label: 'Giardia lamblia trophozoite', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_giardia_cysts': { key: 'stool_giardia_cysts', label: 'Giardia lamblia cysts', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_ascaris': { key: 'stool_ascaris', label: 'Ascaris lumbricoides ova', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_trichuris': { key: 'stool_trichuris', label: 'Trichuris trichiura ova', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_taenia': { key: 'stool_taenia', label: 'Taenia saginata ova', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_strongyloides': { key: 'stool_strongyloides', label: 'Strongyloides stercoralis larvae / ova', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_ecoli_troph': { key: 'stool_ecoli_troph', label: 'E. coli trophozoite', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_ecoli_cysts': { key: 'stool_ecoli_cysts', label: 'E. coli cysts', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_enterobius': { key: 'stool_enterobius', label: 'Enterobius vermicularis ova', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_trichomonas': { key: 'stool_trichomonas', label: 'Trichomonas hominis', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_h_nana': { key: 'stool_h_nana', label: 'Hymenolepis nana ova', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_chilomastix': { key: 'stool_chilomastix', label: 'Chilomastix mesnili', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopy', referenceRange: 'Absent', options: ['Absent', 'Seen (+)'], normalDefault: 'Absent' },
  'stool_other': { key: 'stool_other', label: 'Other Stool Findings', category: 'STOOL EXAMINATION', inputType: 'text', unit: 'Microscopy', referenceRange: 'Normal', normalDefault: '' },

  // Backward-compatible legacy keys (so old records still render cleanly)
  'hbsag': { key: 'hbsag', label: 'HBsAg (Hepatitis B)', category: 'SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'anti_hcv': { key: 'anti_hcv', label: 'Anti-HCV (Hepatitis C)', category: 'SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
}

const CBC_FULL_KEYS = ['hb', 'hct', 'rbc', 'wbc', 'plt', 'mcv', 'mch', 'mchc', 'neutrophils', 'eosinophils', 'basophils', 'lymphocytes', 'monocytes']
const DIFFERENTIAL_KEYS = ['neutrophils', 'eosinophils', 'basophils', 'lymphocytes', 'monocytes']
const URINALYSIS_KEYS = ['urine_reaction', 'urine_glucose', 'urine_protein', 'urine_bilirubin', 'urine_others', 'urine_wbc', 'urine_rbc', 'urine_epithelial', 'urine_crystals', 'urine_casts', 'urine_parasites', 'urine_micro_other']
const STOOL_FULL_KEYS = ['stool_macroscopical', 'stool_e_hist_veg', 'stool_e_hist_cysts', 'stool_giardia_troph', 'stool_giardia_cysts', 'stool_ascaris', 'stool_trichuris', 'stool_taenia', 'stool_strongyloides', 'stool_ecoli_troph', 'stool_ecoli_cysts', 'stool_enterobius', 'stool_trichomonas', 'stool_h_nana', 'stool_chilomastix', 'stool_other']

// ─── ALIAS & TOKEN RESOLVER ──────────────────────────────────────────────────
const TEST_TOKEN_MAP: Record<string, string[]> = {
  // 1. Hematology
  'cbc': CBC_FULL_KEYS,
  'fbc': CBC_FULL_KEYS,
  'full blood count': CBC_FULL_KEYS,
  'complete blood count': CBC_FULL_KEYS,
  'cbc (full blood count)': CBC_FULL_KEYS,
  'hemoglobin (hb)': ['hb'],
  'hemoglobin': ['hb'],
  'hb': ['hb'],
  'hematocrit (hct)': ['hct'],
  'hematocrit': ['hct'],
  'hct': ['hct'],
  'rbc count': ['rbc'],
  'rbc': ['rbc'],
  'wbc count': ['wbc'],
  'wbc': ['wbc'],
  'platelets': ['plt'],
  'plt': ['plt'],
  'mcv': ['mcv'],
  'mch': ['mch'],
  'mchc': ['mchc'],
  'differential leukocyte count': DIFFERENTIAL_KEYS,
  'differential leukocyte count (formula)': DIFFERENTIAL_KEYS,
  'neutrophils': ['neutrophils'],
  'eosinophils': ['eosinophils'],
  'basophils': ['basophils'],
  'lymphocytes': ['lymphocytes'],
  'monocytes': ['monocytes'],
  'esr (ves)': ['esr', 'esr_2hr'],
  'esr': ['esr', 'esr_2hr'],
  'malaria blood smear': ['malaria_smear'],
  'malaria test': ['malaria_smear'],
  'malaria': ['malaria_smear'],
  'blood grouping': ['blood_group'],
  'blood group': ['blood_group'],
  'blood grouping (abo / rh)': ['blood_group'],

  // 2. Biochemistry
  'glucose': ['glucose'],
  'blood sugar': ['glucose'],
  'random blood sugar (rbs)': ['glucose'],
  'fasting blood sugar (fbs)': ['glucose'],
  'rbs': ['glucose'],
  'fbs': ['glucose'],
  'b. urea': ['urea'],
  'b. urea (blood urea)': ['urea'],
  'blood urea': ['urea'],
  'urea': ['urea'],
  'creatinine': ['creatinine'],
  'uric acid': ['uric_acid'],
  'bilirubin direct': ['bilirubin_direct'],
  'bilirubin total': ['bilirubin_total'],
  'bilirubin': ['bilirubin_direct', 'bilirubin_total'],
  'cholesterol total': ['cholesterol_total'],
  'cholesterol': ['cholesterol_total'],
  'total protein': ['total_protein'],
  'sgot (ast)': ['sgot'],
  'sgot': ['sgot'],
  'ast': ['sgot'],
  'sgpt (alt)': ['sgpt'],
  'sgpt': ['sgpt'],
  'alt': ['sgpt'],
  'alkaline phosphatase (alp)': ['alp'],
  'alkaline phosphatase': ['alp'],
  'alp': ['alp'],
  'albumin': ['albumin'],
  'sputum (afb / microscopy)': ['sputum'],
  'sputum': ['sputum'],
  'lft': ['sgot', 'sgpt', 'alp', 'bilirubin_direct', 'bilirubin_total', 'total_protein', 'albumin'],
  'liver function test (lft)': ['sgot', 'sgpt', 'alp', 'bilirubin_direct', 'bilirubin_total', 'total_protein', 'albumin'],
  'rft': ['urea', 'creatinine', 'uric_acid'],
  'renal function test (kft)': ['urea', 'creatinine', 'uric_acid'],

  // 3. Serology
  'typhoid o titer': ['typhoid_o'],
  'typhoid h titer': ['typhoid_h'],
  'paratyphoid a titer': ['paratyphoid_a'],
  'paratyphoid b titer': ['paratyphoid_b'],
  'widal test': ['typhoid_o', 'typhoid_h', 'paratyphoid_a', 'paratyphoid_b'],
  'widal': ['typhoid_o', 'typhoid_h', 'paratyphoid_a', 'paratyphoid_b'],
  'brucella abortus': ['brucella'],
  'brucella': ['brucella'],
  'brucella test': ['brucella'],
  'proteus (weil-felix)': ['proteus'],
  'proteus': ['proteus'],
  'vdrl test': ['vdrl'],
  'vdrl': ['vdrl'],
  'syphilis': ['vdrl'],
  'antistreptolysin o (aso)': ['aso'],
  'antistreptolysin': ['aso'],
  'aso': ['aso'],
  'c-reactive protein (crp)': ['crp'],
  'protein c reactive': ['crp'],
  'crp': ['crp'],
  'rheumatoid factor (rf)': ['rf'],
  'rheumatoid factor': ['rf'],
  'rf': ['rf'],
  'toxoplasmosis': ['toxoplasmosis'],
  'toxoplasma': ['toxoplasmosis'],
  'hiv': ['hiv'],
  'hiv i & ii': ['hiv'],
  'h. pylori': ['hpylori'],
  'h.pylori': ['hpylori'],
  'hpylori': ['hpylori'],
  'other serology': ['serology_other'],
  'hbsag': ['hbsag'],
  'anti-hcv': ['anti_hcv'],

  // 4. Urinalysis
  'urinalysis (full r/e)': URINALYSIS_KEYS,
  'urinalysis / r/e': URINALYSIS_KEYS,
  'urinalysis': URINALYSIS_KEYS,
  'urine r/e': URINALYSIS_KEYS,
  'urine analysis': URINALYSIS_KEYS,
  'urine for pregnancy test (upt)': ['urine_pregnancy'],
  'urine for pregnancy test': ['urine_pregnancy'],
  'urine pregnancy': ['urine_pregnancy'],
  'pregnancy test': ['urine_pregnancy'],
  'microscopical examination': ['urine_wbc', 'urine_rbc', 'urine_epithelial', 'urine_crystals', 'urine_casts', 'urine_parasites', 'urine_micro_other'],

  // 5. Stool Examination
  'stool examination (full)': STOOL_FULL_KEYS,
  'stool examination': STOOL_FULL_KEYS,
  'stool r/e': STOOL_FULL_KEYS,
  'stool analysis': STOOL_FULL_KEYS,
  'stool': STOOL_FULL_KEYS,
  'e. histolytica': ['stool_e_hist_veg', 'stool_e_hist_cysts'],
  'giardia lamblia': ['stool_giardia_troph', 'stool_giardia_cysts'],
  'ascaris ova': ['stool_ascaris'],
  'trichuris ova': ['stool_trichuris'],
  'taenia saginata': ['stool_taenia'],
  'strongyloides': ['stool_strongyloides'],
  'hymenolepis nana': ['stool_h_nana'],
}

// ─── RESOLVE REQUESTED CATEGORIES ────────────────────────────────────────────
export function resolveRequestedCategories(
  rawTestNames: string | string[] | any,
  savedResultsJson?: any,
  resultsSummaryText?: string
): LISCategoryGroup[] {
  const raw = Array.isArray(rawTestNames)
    ? rawTestNames.filter(Boolean).join(', ').trim()
    : (typeof rawTestNames === 'string' ? rawTestNames.trim() : '')
  if (!raw) return []

  const extractFromSummary = (label: string, key: string): string => {
    if (!resultsSummaryText) return ''
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const m1 = resultsSummaryText.match(new RegExp(`(?:•\\s*)?${escapedLabel}:\\s*([^\\n(•\\[]+)`, 'i'))
    if (m1 && m1[1] && m1[1].trim()) return m1[1].trim()
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const m2 = resultsSummaryText.match(new RegExp(`(?:•\\s*)?${escapedKey}:\\s*([^\\n(•\\[]+)`, 'i'))
    if (m2 && m2[1] && m2[1].trim()) return m2[1].trim()
    return ''
  }

  const savedMap = new Map<string, { value: string; flag?: FlagType; comment?: string }>()
  if (savedResultsJson) {
    try {
      const parsed = typeof savedResultsJson === 'string' ? JSON.parse(savedResultsJson) : savedResultsJson
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any) => {
          if (item && item.key) {
            savedMap.set(item.key.toLowerCase(), {
              value: item.value || '',
              flag: item.flag || '',
              comment: item.comment || '',
            })
          }
        })
      }
    } catch {}
  }

  const tokens = raw
    .split(/[,;\n+]/)
    .map(t => t.trim())
    .filter(Boolean)

  const requestedKeys = new Set<string>()
  const unmatchedTokens: string[] = []

  tokens.forEach(token => {
    const lower = token.toLowerCase()
    if (TEST_TOKEN_MAP[lower]) {
      TEST_TOKEN_MAP[lower].forEach(k => requestedKeys.add(k))
      return
    }
    let matched = false
    for (const [mapKey, keys] of Object.entries(TEST_TOKEN_MAP)) {
      if (lower.includes(mapKey) || mapKey.includes(lower)) {
        keys.forEach(k => requestedKeys.add(k))
        matched = true
        break
      }
    }
    if (!matched) {
      unmatchedTokens.push(token)
    }
  })

  const categoryMap = new Map<string, LISResultItem[]>()

  requestedKeys.forEach(testKey => {
    const def = LIS_TEST_DEFINITIONS[testKey]
    if (!def) return
    const saved = savedMap.get(testKey.toLowerCase())
    let initialVal = saved?.value || ''
    if (!initialVal) {
      initialVal = extractFromSummary(def.label, def.key)
    }
    const flag = (saved?.flag || (initialVal ? autoFlag(initialVal, def.referenceRange, def.criticalLow, def.criticalHigh) : '')) as FlagType
    const item: LISResultItem = {
      ...def,
      value: initialVal,
      flag,
      comment: saved?.comment || '',
    }
    const currentList = categoryMap.get(def.category) || []
    if (!currentList.some(i => i.key === item.key)) {
      currentList.push(item)
      categoryMap.set(def.category, currentList)
    }
  })

  if (unmatchedTokens.length > 0) {
    const otherList: LISResultItem[] = unmatchedTokens.map(tok => {
      const saved = savedMap.get(tok.toLowerCase())
      let initialVal = saved?.value || ''
      if (!initialVal) {
        initialVal = extractFromSummary(tok, tok)
      }
      return {
        key: tok.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        label: tok,
        category: 'OTHER',
        inputType: 'text',
        unit: 'Finding',
        referenceRange: 'Clinical interpretation',
        value: initialVal,
        flag: (saved?.flag || (initialVal ? autoFlag(initialVal) : '')) as FlagType,
        comment: saved?.comment || '',
      }
    })
    categoryMap.set('OTHER', otherList)
  }

  const PREFERRED_ORDER = [
    'HEMATOLOGY',
    'BIOCHEMISTRY',
    'SEROLOGY',
    'URINALYSIS',
    'STOOL EXAMINATION',
    'OTHER',
  ]

  const result: LISCategoryGroup[] = []
  PREFERRED_ORDER.forEach(catKey => {
    const items = categoryMap.get(catKey)
    if (items && items.length > 0) {
      const meta = LIS_CATEGORY_METADATA[catKey] || { title: catKey, icon: '🔬', color: 'slate' }
      result.push({
        id: catKey,
        title: meta.title,
        icon: meta.icon,
        color: meta.color,
        tests: items,
      })
    }
  })

  return result
}

export function buildResultsSummaryFromGroups(groups: LISCategoryGroup[]): string {
  const sections: string[] = []
  groups.forEach(grp => {
    const filledTests = grp.tests.filter(t => t.value && t.value.trim())
    if (filledTests.length === 0) return
    const lines = filledTests.map(t => {
      const unit = t.unit ? ' ' + t.unit : ''
      const ref = t.referenceRange ? ` (Ref: ${t.referenceRange})` : ''
      const flag = t.flag ? ` [${t.flag}]` : ''
      return `• ${t.label}: ${t.value}${unit}${ref}${flag}`
    })
    sections.push(`--- ${grp.title.toUpperCase()} ---\n` + lines.join('\n'))
  })
  return sections.join('\n\n')
}

export function isCbcTest(testNames: string): boolean {
  const raw = (testNames || '').trim().toLowerCase()
  return (
    raw === 'cbc' ||
    raw === 'fbc' ||
    raw.includes('complete blood count') ||
    raw.includes('full blood count')
  )
}

export function buildResultsSummaryFromPanel(items: LabPanelResultItem[]): string {
  return items
    .filter(i => i.value && i.value.trim())
    .map(i => {
      const flag = i.flag ? ' [' + i.flag + ']' : ''
      const unit = i.unit ? ' ' + i.unit : ''
      const ref = i.referenceRange ? ' (Ref: ' + i.referenceRange + ')' : ''
      return '• ' + i.label + ': ' + i.value + unit + ref + flag
    })
    .join('\n')
}

export function getPanel(testNames: string): LabPanelDefinition | null {
  const raw = (testNames || '').trim().toLowerCase()
  if (!raw) return null
  if (raw === 'cbc' || raw === 'fbc' || raw.includes('complete blood count') || raw.includes('full blood count')) {
    return LAB_PANELS.CBC
  }
  if (raw === 'lft' || raw.includes('liver function test')) return LAB_PANELS.LFT
  if (raw === 'rft' || raw.includes('renal function test')) return LAB_PANELS.RFT
  for (const panel of Object.values(LAB_PANELS)) {
    if (raw === panel.panelName.toLowerCase()) return panel
  }
  return null
}

export const LAB_PANELS: Record<string, LabPanelDefinition> = {
  CBC: {
    panelName: 'CBC',
    label: 'Complete Blood Count (CBC)',
    sampleType: 'Whole Blood (EDTA)',
    turnaroundTime: '1 Hour',
    items: CBC_FULL_KEYS.map(k => LIS_TEST_DEFINITIONS[k]),
  },
  LFT: {
    panelName: 'LFT',
    label: 'Liver Function Test (LFT)',
    sampleType: 'Serum',
    turnaroundTime: '2 Hours',
    items: ['sgot', 'sgpt', 'alp', 'bilirubin_direct', 'bilirubin_total', 'total_protein', 'albumin'].map(k => LIS_TEST_DEFINITIONS[k]),
  },
  RFT: {
    panelName: 'RFT',
    label: 'Renal Function Test (RFT)',
    sampleType: 'Serum',
    turnaroundTime: '2 Hours',
    items: ['urea', 'creatinine', 'uric_acid'].map(k => LIS_TEST_DEFINITIONS[k]),
  },
}
