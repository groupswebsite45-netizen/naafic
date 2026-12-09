/**
 * Professional Laboratory Information System (LIS) Test Registry & Engine
 * Somali American General Hospital (SAGH)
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

// Backward-compatible LabPanelItem and LabPanelDefinition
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
  criticalHigh?: number
): FlagType {
  if (!value || !value.trim()) return ''
  const valTrim = value.trim()
  const lower = valTrim.toLowerCase()

  // Qualitative dropdown interpretations
  if (
    lower === 'negative' ||
    lower === 'non-reactive' ||
    lower === 'not detected' ||
    lower === 'absent' ||
    lower === 'normal' ||
    lower === 'nil' ||
    lower === 'clear' ||
    lower === 'none seen' ||
    lower === 'rare'
  ) {
    return 'Negative'
  }

  if (
    lower === 'positive' ||
    lower === 'reactive' ||
    lower === 'detected' ||
    lower === 'present' ||
    lower === 'present (+)' ||
    lower === 'present (++)' ||
    lower === 'abnormal' ||
    lower.startsWith('positive') ||
    lower.startsWith('reactive')
  ) {
    return 'Positive'
  }

  if (
    lower === 'trace' ||
    lower === 'equivocal' ||
    lower === 'weakly positive' ||
    lower === 'slightly turbid' ||
    lower === 'few'
  ) {
    return 'Low'
  }

  // Numeric interpretation
  const num = parseFloat(valTrim)
  if (isNaN(num)) return ''

  if (criticalLow !== undefined && num <= criticalLow) return 'Critical'
  if (criticalHigh !== undefined && num >= criticalHigh) return 'Critical'

  if (!referenceRange) return 'Normal'

  const ltMatch = referenceRange.match(/^<\s*([\d.]+)/)
  const gtMatch = referenceRange.match(/^>\s*([\d.]+)/)
  const rangeMatch = referenceRange.match(/([\d.]+)\s*[–-]\s*([\d.]+)/)

  if (ltMatch) {
    const limit = parseFloat(ltMatch[1])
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

// ─── MASTER MEDICAL TEST CATALOG ─────────────────────────────────────────────
export const LIS_CATEGORY_METADATA: Record<string, { title: string; icon: string; color: string }> = {
  'HEMATOLOGY': { title: 'Hematology', icon: '🩸', color: 'purple' },
  'INFECTIOUS DISEASES / SEROLOGY': { title: 'Infectious Diseases / Serology', icon: '🦠', color: 'emerald' },
  'INFLAMMATION / IMMUNOLOGY': { title: 'Inflammation / Immunology', icon: '🛡️', color: 'rose' },
  'HORMONES / ENDOCRINOLOGY': { title: 'Hormones / Endocrinology', icon: '🧬', color: 'indigo' },
  'BIOCHEMISTRY': { title: 'Biochemistry & Clinical Chemistry', icon: '🧪', color: 'cyan' },
  'STOOL EXAMINATION': { title: 'Stool Examination', icon: '🧫', color: 'amber' },
  'URINALYSIS': { title: 'Urinalysis & Kidney Function', icon: '🩺', color: 'yellow' },
  'OTHER': { title: 'Other Diagnostic Investigations', icon: '🔬', color: 'slate' },
}

// All defined hospital tests mapped by canonical key / aliases
export const LIS_TEST_DEFINITIONS: Record<string, LISFieldDefinition> = {
  // ── Hematology: Blood Typing & CBC Full Blood Count ──
  'blood_group': { key: 'blood_group', label: 'Blood Group & Rh Type', category: 'HEMATOLOGY', inputType: 'select', unit: 'ABO / Rh', referenceRange: 'Blood Group', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], normalDefault: 'O+' },
  'hb': { key: 'hb', label: 'Hemoglobin (Hb)', category: 'HEMATOLOGY', inputType: 'number', unit: 'g/dL', referenceRange: '12.0 – 16.0', normalDefault: '14.0', criticalLow: 7.0, criticalHigh: 20.0 },
  'rbc': { key: 'rbc', label: 'Red Blood Cells (RBC)', category: 'HEMATOLOGY', inputType: 'number', unit: 'x10⁶/µL', referenceRange: '4.2 – 5.4', normalDefault: '4.80', criticalLow: 2.5, criticalHigh: 6.5 },
  'hct': { key: 'hct', label: 'Hematocrit (HCT)', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '37 – 47', normalDefault: '42.0', criticalLow: 20, criticalHigh: 60 },
  'mcv': { key: 'mcv', label: 'MCV', category: 'HEMATOLOGY', inputType: 'number', unit: 'fL', referenceRange: '80 – 100', normalDefault: '88.0' },
  'mch': { key: 'mch', label: 'MCH', category: 'HEMATOLOGY', inputType: 'number', unit: 'pg', referenceRange: '27 – 33', normalDefault: '30.0' },
  'mchc': { key: 'mchc', label: 'MCHC', category: 'HEMATOLOGY', inputType: 'number', unit: 'g/dL', referenceRange: '31.5 – 36.0', normalDefault: '33.5' },
  'wbc': { key: 'wbc', label: 'White Blood Cells (WBC)', category: 'HEMATOLOGY', inputType: 'number', unit: 'x10³/µL', referenceRange: '4.0 – 11.0', normalDefault: '6.8', criticalLow: 2.0, criticalHigh: 30.0 },
  'neutrophils': { key: 'neutrophils', label: 'Neutrophils', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '50 – 70', normalDefault: '60' },
  'lymphocytes': { key: 'lymphocytes', label: 'Lymphocytes', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '20 – 40', normalDefault: '30' },
  'monocytes': { key: 'monocytes', label: 'Monocytes', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '2 – 8', normalDefault: '5' },
  'eosinophils': { key: 'eosinophils', label: 'Eosinophils', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '1 – 4', normalDefault: '3' },
  'basophils': { key: 'basophils', label: 'Basophils', category: 'HEMATOLOGY', inputType: 'number', unit: '%', referenceRange: '0 – 1', normalDefault: '0.5' },
  'plt': { key: 'plt', label: 'Platelets (PLT)', category: 'HEMATOLOGY', inputType: 'number', unit: 'x10³/µL', referenceRange: '150 – 400', normalDefault: '250', criticalLow: 50, criticalHigh: 1000 },
  'esr': { key: 'esr', label: 'ESR (Erythrocyte Sed. Rate)', category: 'HEMATOLOGY', inputType: 'number', unit: 'mm/hr', referenceRange: '0 – 20', normalDefault: '8' },

  // ── Infectious Diseases / Serology ──
  'hbsag': { key: 'hbsag', label: 'HBsAg (Hepatitis B Surface Ag)', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'anti_hcv': { key: 'anti_hcv', label: 'Anti-HCV (Hepatitis C Antibody)', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'hiv': { key: 'hiv', label: 'HIV I & II Antibody', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'syphilis': { key: 'syphilis', label: 'Syphilis (VDRL / RPR / TP)', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Non-Reactive', options: ['Non-Reactive', 'Reactive'], normalDefault: 'Non-Reactive' },
  'malaria_test': { key: 'malaria_test', label: 'Malaria Rapid Test (Ag Pf/Pv)', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive (P. falciparum)', 'Positive (P. vivax)', 'Positive (Mixed)'], normalDefault: 'Negative' },
  'toxoplasma': { key: 'toxoplasma', label: 'Toxoplasma IgG / IgM', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'brucella': { key: 'brucella', label: 'Brucella Agglutination Test', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Serology', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'hpylori': { key: 'hpylori', label: 'H. pylori Antigen / Antibody', category: 'INFECTIOUS DISEASES / SEROLOGY', inputType: 'select', unit: 'Rapid Test', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },

  // ── Inflammation / Immunology ──
  'crp': { key: 'crp', label: 'CRP (C-Reactive Protein)', category: 'INFLAMMATION / IMMUNOLOGY', inputType: 'select', unit: 'mg/L', referenceRange: 'Negative (< 6.0 mg/L)', options: ['Negative (< 6.0 mg/L)', 'Positive (> 6.0 mg/L)', 'Weakly Positive'], normalDefault: 'Negative (< 6.0 mg/L)' },
  'rf': { key: 'rf', label: 'Rheumatoid Factor (RF)', category: 'INFLAMMATION / IMMUNOLOGY', inputType: 'select', unit: 'Latex', referenceRange: 'Non-Reactive (< 14 IU/mL)', options: ['Non-Reactive', 'Reactive'], normalDefault: 'Non-Reactive' },
  'widal': { key: 'widal', label: 'Widal Test (Typhi O & H)', category: 'INFLAMMATION / IMMUNOLOGY', inputType: 'select', unit: 'Slide Titers', referenceRange: 'Negative', options: ['Negative', 'Positive (TO >= 1:160)', 'Positive (TH >= 1:160)', 'Positive (TO & TH >= 1:160)'], normalDefault: 'Negative' },
  'malaria_microscopy': { key: 'malaria_microscopy', label: 'Malaria Blood Film / Microscopy', category: 'INFLAMMATION / IMMUNOLOGY', inputType: 'select', unit: 'Blood Smear', referenceRange: 'Negative', options: ['Negative (No parasites seen)', 'Positive (P. falciparum ring forms seen)', 'Positive (P. vivax seen)'], normalDefault: 'Negative (No parasites seen)' },

  // ── Hormones / Endocrinology ──
  'tsh': { key: 'tsh', label: 'TSH (Thyroid Stimulating Hormone)', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'µIU/mL', referenceRange: '0.4 – 4.2', normalDefault: '2.1' },
  'ft4': { key: 'ft4', label: 'Free T4 (FT4)', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'ng/dL', referenceRange: '0.8 – 1.8', normalDefault: '1.3' },
  'fsh': { key: 'fsh', label: 'FSH (Follicle Stimulating Hormone)', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'mIU/mL', referenceRange: '1.5 – 12.4', normalDefault: '6.5' },
  'lh': { key: 'lh', label: 'LH (Luteinizing Hormone)', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'mIU/mL', referenceRange: '1.7 – 8.6', normalDefault: '4.2' },
  'prolactin': { key: 'prolactin', label: 'Prolactin', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'ng/mL', referenceRange: '4.8 – 23.3', normalDefault: '12.0' },
  'estradiol': { key: 'estradiol', label: 'Estradiol (E2)', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'pg/mL', referenceRange: '15 – 350', normalDefault: '95.0' },
  'progesterone': { key: 'progesterone', label: 'Progesterone', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'ng/mL', referenceRange: '0.2 – 25.0', normalDefault: '8.5' },
  'vitamin_d': { key: 'vitamin_d', label: '25-OH Vitamin D', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: 'ng/mL', referenceRange: '30 – 100', normalDefault: '45.0' },
  'hba1c': { key: 'hba1c', label: 'HbA1c (Glycated Hemoglobin)', category: 'HORMONES / ENDOCRINOLOGY', inputType: 'number', unit: '%', referenceRange: '4.0 – 5.6', normalDefault: '5.2', criticalHigh: 10.0 },

  // ── Biochemistry ──
  'rbs': { key: 'rbs', label: 'Random Blood Sugar (RBS)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '70 – 140', normalDefault: '98', criticalLow: 50, criticalHigh: 400 },
  'fbs': { key: 'fbs', label: 'Fasting Blood Sugar (FBS)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '70 – 100', normalDefault: '88', criticalLow: 50, criticalHigh: 300 },
  'creatinine': { key: 'creatinine', label: 'Creatinine', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '0.6 – 1.2', normalDefault: '0.9', criticalHigh: 4.0 },
  'uric_acid': { key: 'uric_acid', label: 'Uric Acid', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '3.5 – 7.2', normalDefault: '5.1' },
  'sodium': { key: 'sodium', label: 'Sodium (Na⁺)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mEq/L', referenceRange: '136 – 145', normalDefault: '140', criticalLow: 120, criticalHigh: 160 },
  'potassium': { key: 'potassium', label: 'Potassium (K⁺)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mEq/L', referenceRange: '3.5 – 5.0', normalDefault: '4.2', criticalLow: 2.8, criticalHigh: 6.2 },
  'calcium': { key: 'calcium', label: 'Calcium (Ca²⁺)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '8.5 – 10.5', normalDefault: '9.4' },
  'magnesium': { key: 'magnesium', label: 'Magnesium (Mg²⁺)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '1.7 – 2.2', normalDefault: '2.0' },
  'ast': { key: 'ast', label: 'AST (SGOT)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'U/L', referenceRange: '10 – 40', normalDefault: '24' },
  'alt': { key: 'alt', label: 'ALT (SGPT)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'U/L', referenceRange: '7 – 56', normalDefault: '28' },
  'alp': { key: 'alp', label: 'ALP (Alkaline Phosphatase)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'U/L', referenceRange: '44 – 147', normalDefault: '85' },
  'bilirubin': { key: 'bilirubin', label: 'Bilirubin (Total)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '0.2 – 1.2', normalDefault: '0.7' },
  'bilirubin_direct': { key: 'bilirubin_direct', label: 'Bilirubin (Direct)', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '0.0 – 0.3', normalDefault: '0.1' },
  'albumin': { key: 'albumin', label: 'Albumin', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'g/dL', referenceRange: '3.5 – 5.0', normalDefault: '4.2' },
  'total_protein': { key: 'total_protein', label: 'Total Protein', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'g/dL', referenceRange: '6.0 – 8.3', normalDefault: '7.2' },
  'urea': { key: 'urea', label: 'Blood Urea', category: 'BIOCHEMISTRY', inputType: 'number', unit: 'mg/dL', referenceRange: '15 – 45', normalDefault: '25' },

  // ── Stool Examination (Structured Fields) ──
  'stool_consistency': { key: 'stool_consistency', label: 'Consistency', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Macroscopic', referenceRange: 'Formed', options: ['Formed', 'Semi-formed', 'Soft', 'Loose', 'Watery'], normalDefault: 'Formed' },
  'stool_color': { key: 'stool_color', label: 'Color', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Macroscopic', referenceRange: 'Brown', options: ['Brown', 'Dark Brown', 'Yellow', 'Clay', 'Black', 'Bloody'], normalDefault: 'Brown' },
  'stool_mucus': { key: 'stool_mucus', label: 'Mucus', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Macroscopic', referenceRange: 'Absent', options: ['Absent', 'Present (+)', 'Present (++)'], normalDefault: 'Absent' },
  'stool_blood': { key: 'stool_blood', label: 'Blood', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Macroscopic', referenceRange: 'Absent', options: ['Absent', 'Present (+)', 'Present (++)'], normalDefault: 'Absent' },
  'stool_pus_cells': { key: 'stool_pus_cells', label: 'Pus Cells (WBC)', category: 'STOOL EXAMINATION', inputType: 'number', unit: '/HPF', referenceRange: '0 – 2', normalDefault: '0' },
  'stool_rbcs': { key: 'stool_rbcs', label: 'Red Blood Cells (RBC)', category: 'STOOL EXAMINATION', inputType: 'number', unit: '/HPF', referenceRange: '0 – 2', normalDefault: '0' },
  'stool_ova': { key: 'stool_ova', label: 'Ova / Parasites', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopic', referenceRange: 'None seen', options: ['None seen', 'E. histolytica seen', 'Giardia lamblia seen', 'Ascaris lumbricoides seen', 'H. nana seen', 'Hookworm seen'], normalDefault: 'None seen' },
  'stool_cysts': { key: 'stool_cysts', label: 'Cysts', category: 'STOOL EXAMINATION', inputType: 'select', unit: 'Microscopic', referenceRange: 'None seen', options: ['None seen', 'E. histolytica cysts seen', 'Giardia lamblia cysts seen'], normalDefault: 'None seen' },

  // ── Urinalysis (Structured Fields) ──
  'urine_color': { key: 'urine_color', label: 'Color', category: 'URINALYSIS', inputType: 'select', unit: 'Physical', referenceRange: 'Pale Yellow', options: ['Straw', 'Pale Yellow', 'Yellow', 'Amber', 'Reddish', 'Cloudy'], normalDefault: 'Pale Yellow' },
  'urine_appearance': { key: 'urine_appearance', label: 'Appearance', category: 'URINALYSIS', inputType: 'select', unit: 'Physical', referenceRange: 'Clear', options: ['Clear', 'Slightly Turbid', 'Turbid'], normalDefault: 'Clear' },
  'urine_sp_gravity': { key: 'urine_sp_gravity', label: 'Specific Gravity', category: 'URINALYSIS', inputType: 'number', unit: 'Density', referenceRange: '1.005 – 1.030', normalDefault: '1.015' },
  'urine_ph': { key: 'urine_ph', label: 'pH Reaction', category: 'URINALYSIS', inputType: 'number', unit: 'pH Scale', referenceRange: '4.5 – 8.0', normalDefault: '6.0' },
  'urine_protein': { key: 'urine_protein', label: 'Protein (Albumin)', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', '1+ (30 mg/dL)', '2+ (100 mg/dL)', '3+ (300 mg/dL)'], normalDefault: 'Negative' },
  'urine_glucose': { key: 'urine_glucose', label: 'Glucose (Sugar)', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', '1+ (100 mg/dL)', '2+ (250 mg/dL)', '3+ (500 mg/dL)'], normalDefault: 'Negative' },
  'urine_ketones': { key: 'urine_ketones', label: 'Ketone Bodies', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', 'Small', 'Moderate', 'Large'], normalDefault: 'Negative' },
  'urine_bilirubin': { key: 'urine_bilirubin', label: 'Bilirubin', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Positive (+)'], normalDefault: 'Negative' },
  'urine_blood': { key: 'urine_blood', label: 'Blood (Occult / Hb)', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', 'Moderate (++)', 'Marked (+++)'], normalDefault: 'Negative' },
  'urine_nitrite': { key: 'urine_nitrite', label: 'Nitrite', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
  'urine_leukocytes': { key: 'urine_leukocytes', label: 'Leukocyte Esterase', category: 'URINALYSIS', inputType: 'select', unit: 'Dipstick', referenceRange: 'Negative', options: ['Negative', 'Trace', 'Small (+)', 'Moderate (++)', 'Large (+++)'], normalDefault: 'Negative' },
  'urine_pus_cells': { key: 'urine_pus_cells', label: 'Pus Cells (WBC)', category: 'URINALYSIS', inputType: 'number', unit: '/HPF', referenceRange: '0 – 5', normalDefault: '2' },
  'urine_rbcs': { key: 'urine_rbcs', label: 'RBCs', category: 'URINALYSIS', inputType: 'number', unit: '/HPF', referenceRange: '0 – 2', normalDefault: '0' },
  'urine_epithelial': { key: 'urine_epithelial', label: 'Epithelial Cells', category: 'URINALYSIS', inputType: 'select', unit: 'Microscopic', referenceRange: 'Rare', options: ['Rare', 'Few', 'Moderate', 'Many'], normalDefault: 'Rare' },
  'urine_casts': { key: 'urine_casts', label: 'Casts', category: 'URINALYSIS', inputType: 'select', unit: 'Microscopic', referenceRange: 'Nil', options: ['Nil', 'Hyaline Casts seen', 'Granular Casts seen'], normalDefault: 'Nil' },
  'urine_crystals': { key: 'urine_crystals', label: 'Crystals', category: 'URINALYSIS', inputType: 'select', unit: 'Microscopic', referenceRange: 'Nil', options: ['Nil', 'Calcium Oxalate seen', 'Uric Acid seen', 'Triple Phosphate seen'], normalDefault: 'Nil' },
  'urine_pregnancy': { key: 'urine_pregnancy', label: 'Urine Pregnancy Test (hCG)', category: 'URINALYSIS', inputType: 'select', unit: 'Immunoassay', referenceRange: 'Negative', options: ['Negative', 'Positive'], normalDefault: 'Negative' },
}

// ─── ALIAS & TOKEN RESOLVER ──────────────────────────────────────────────────
// Maps requested names or doctor tokens to canonical test key(s)
const TEST_TOKEN_MAP: Record<string, string[]> = {
  // CBC Full Blood Count panel
  'cbc': ['blood_group', 'hb', 'rbc', 'hct', 'mcv', 'mch', 'mchc', 'wbc', 'neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils', 'plt', 'esr'],
  'fbc': ['blood_group', 'hb', 'rbc', 'hct', 'mcv', 'mch', 'mchc', 'wbc', 'neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils', 'plt', 'esr'],
  'full blood count': ['blood_group', 'hb', 'rbc', 'hct', 'mcv', 'mch', 'mchc', 'wbc', 'neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils', 'plt', 'esr'],
  'complete blood count': ['blood_group', 'hb', 'rbc', 'hct', 'mcv', 'mch', 'mchc', 'wbc', 'neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils', 'plt', 'esr'],
  'cbc (full blood count)': ['blood_group', 'hb', 'rbc', 'hct', 'mcv', 'mch', 'mchc', 'wbc', 'neutrophils', 'lymphocytes', 'monocytes', 'eosinophils', 'basophils', 'plt', 'esr'],

  // Individual hematology
  'esr': ['esr'],
  'hb': ['hb'],
  'hemoglobin': ['hb'],
  'blood group': ['blood_group'],
  'blood group / rh': ['blood_group'],

  // Infectious Diseases / Serology
  'hbsag': ['hbsag'],
  'anti-hcv': ['anti_hcv'],
  'hcv': ['anti_hcv'],
  'hiv': ['hiv'],
  'hiv i & ii': ['hiv'],
  'syphilis': ['syphilis'],
  'vdrl': ['syphilis'],
  'malaria test': ['malaria_test'],
  'toxoplasma': ['toxoplasma'],
  'brucella': ['brucella'],
  'brucella test': ['brucella'],
  'h.pylori': ['hpylori'],
  'hpylori': ['hpylori'],

  // Inflammation / Immunology
  'crp': ['crp'],
  'rheumatoid factor (rf)': ['rf'],
  'rheumatoid factor': ['rf'],
  'rf': ['rf'],
  'widal': ['widal'],
  'widal test': ['widal'],
  'malaria': ['malaria_microscopy'],

  // Hormones / Endocrinology
  'tsh': ['tsh'],
  'ft4': ['ft4'],
  'fsh': ['fsh'],
  'lh': ['lh'],
  'prolactin': ['prolactin'],
  'estradiol': ['estradiol'],
  'estradiol (e2)': ['estradiol'],
  'progesterone': ['progesterone'],
  'vitamin d': ['vitamin_d'],
  'hba1c': ['hba1c'],

  // Biochemistry
  'random blood sugar (rbs)': ['rbs'],
  'rbs': ['rbs'],
  'fasting blood sugar (fbs)': ['fbs'],
  'fbs': ['fbs'],
  'fasting blood sugar': ['fbs'],
  'creatinine': ['creatinine'],
  'uric acid': ['uric_acid'],
  'sodium (na+)': ['sodium'],
  'sodium': ['sodium'],
  'potassium (k+)': ['potassium'],
  'potassium': ['potassium'],
  'calcium (ca2+)': ['calcium'],
  'calcium': ['calcium'],
  'magnesium (mg2+)': ['magnesium'],
  'magnesium': ['magnesium'],
  'ast': ['ast'],
  'alt': ['alt'],
  'alp': ['alp'],
  'bilirubin': ['bilirubin'],
  'albumin': ['albumin'],
  'urea': ['urea'],

  // LFT panel
  'lft': ['alt', 'ast', 'alp', 'bilirubin', 'bilirubin_direct', 'albumin', 'total_protein'],
  'liver function test': ['alt', 'ast', 'alp', 'bilirubin', 'bilirubin_direct', 'albumin', 'total_protein'],
  'liver function test (lft)': ['alt', 'ast', 'alp', 'bilirubin', 'bilirubin_direct', 'albumin', 'total_protein'],

  // Stool Examination panel
  'stool r/e': ['stool_consistency', 'stool_color', 'stool_mucus', 'stool_blood', 'stool_pus_cells', 'stool_rbcs', 'stool_ova', 'stool_cysts'],
  'stool': ['stool_consistency', 'stool_color', 'stool_mucus', 'stool_blood', 'stool_pus_cells', 'stool_rbcs', 'stool_ova', 'stool_cysts'],
  'stool examination': ['stool_consistency', 'stool_color', 'stool_mucus', 'stool_blood', 'stool_pus_cells', 'stool_rbcs', 'stool_ova', 'stool_cysts'],

  // Urinalysis panel
  'urinalysis / r/e': ['urine_color', 'urine_appearance', 'urine_sp_gravity', 'urine_ph', 'urine_protein', 'urine_glucose', 'urine_ketones', 'urine_bilirubin', 'urine_blood', 'urine_nitrite', 'urine_leukocytes', 'urine_pus_cells', 'urine_rbcs', 'urine_epithelial', 'urine_casts', 'urine_crystals'],
  'urinalysis': ['urine_color', 'urine_appearance', 'urine_sp_gravity', 'urine_ph', 'urine_protein', 'urine_glucose', 'urine_ketones', 'urine_bilirubin', 'urine_blood', 'urine_nitrite', 'urine_leukocytes', 'urine_pus_cells', 'urine_rbcs', 'urine_epithelial', 'urine_casts', 'urine_crystals'],
  'urine r/e': ['urine_color', 'urine_appearance', 'urine_sp_gravity', 'urine_ph', 'urine_protein', 'urine_glucose', 'urine_ketones', 'urine_bilirubin', 'urine_blood', 'urine_nitrite', 'urine_leukocytes', 'urine_pus_cells', 'urine_rbcs', 'urine_epithelial', 'urine_casts', 'urine_crystals'],
  'urine pregnancy': ['urine_pregnancy'],
  'pregnancy test': ['urine_pregnancy'],
}

// ─── RESOLVE REQUESTED CATEGORIES ────────────────────────────────────────────
/**
 * Takes raw testNames string from a lab request (and optional saved items)
 * and returns ONLY the category cards that have requested tests!
 */
export function resolveRequestedCategories(
  rawTestNames: string | string[] | any,
  savedResultsJson?: any,
  resultsSummaryText?: string
): LISCategoryGroup[] {
  const raw = Array.isArray(rawTestNames) 
    ? rawTestNames.filter(Boolean).join(', ').trim() 
    : (typeof rawTestNames === 'string' ? rawTestNames.trim() : '')
  if (!raw) return []

  // Helper to extract value from summary text if JSON not present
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

  // Parse saved items if provided
  let savedMap = new Map<string, { value: string; flag?: FlagType; comment?: string }>()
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
    } catch { }
  }

  // Split tokens by commas / newlines / plus
  const tokens = raw
    .split(/[,;\n+]/)
    .map(t => t.trim())
    .filter(Boolean)

  const requestedKeys = new Set<string>()
  const unmatchedTokens: string[] = []

  tokens.forEach(token => {
    const lower = token.toLowerCase()
    // 1. Direct match in token map
    if (TEST_TOKEN_MAP[lower]) {
      TEST_TOKEN_MAP[lower].forEach(k => requestedKeys.add(k))
      return
    }

    // 2. Partial match check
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

  // Group resolved test definitions by category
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

  // Add any unmatched custom tests to 'OTHER'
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

  // Convert to ordered LISCategoryGroup array (ONLY categories that have tests!)
  const PREFERRED_ORDER = [
    'HEMATOLOGY',
    'INFECTIOUS DISEASES / SEROLOGY',
    'INFLAMMATION / IMMUNOLOGY',
    'HORMONES / ENDOCRINOLOGY',
    'BIOCHEMISTRY',
    'STOOL EXAMINATION',
    'URINALYSIS',
    'OTHER',
  ]

  const result: LISCategoryGroup[] = []

  PREFERRED_ORDER.forEach(catKey => {
    const items = categoryMap.get(catKey)
    if (items && items.length > 0) {
      if (catKey === 'HEMATOLOGY') {
        const bgIdx = items.findIndex(it => it.key === 'blood_group')
        if (bgIdx > 0) {
          const [bgItem] = items.splice(bgIdx, 1)
          items.unshift(bgItem)
        }
      }
      const meta = LIS_CATEGORY_METADATA[catKey] || {
        title: catKey,
        icon: '🔬',
        color: 'slate',
      }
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

// ─── BUILD STRUCTURED SUMMARY FROM GROUPS ───────────────────────────────────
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

// ─── BACKWARD COMPATIBILITY EXPORTS ──────────────────────────────────────────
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

  if (
    raw === 'cbc' ||
    raw === 'fbc' ||
    raw.includes('complete blood count') ||
    raw.includes('full blood count')
  ) {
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
    items: [
      LIS_TEST_DEFINITIONS['blood_group'],
      LIS_TEST_DEFINITIONS['hb'],
      LIS_TEST_DEFINITIONS['rbc'],
      LIS_TEST_DEFINITIONS['hct'],
      LIS_TEST_DEFINITIONS['mcv'],
      LIS_TEST_DEFINITIONS['mch'],
      LIS_TEST_DEFINITIONS['mchc'],
      LIS_TEST_DEFINITIONS['wbc'],
      LIS_TEST_DEFINITIONS['neutrophils'],
      LIS_TEST_DEFINITIONS['lymphocytes'],
      LIS_TEST_DEFINITIONS['monocytes'],
      LIS_TEST_DEFINITIONS['eosinophils'],
      LIS_TEST_DEFINITIONS['basophils'],
      LIS_TEST_DEFINITIONS['plt'],
      LIS_TEST_DEFINITIONS['esr'],
    ],
  },
  LFT: {
    panelName: 'LFT',
    label: 'Liver Function Test (LFT)',
    sampleType: 'Serum',
    turnaroundTime: '2 Hours',
    items: [
      LIS_TEST_DEFINITIONS['alt'],
      LIS_TEST_DEFINITIONS['ast'],
      LIS_TEST_DEFINITIONS['alp'],
      LIS_TEST_DEFINITIONS['bilirubin'],
      LIS_TEST_DEFINITIONS['bilirubin_direct'],
      LIS_TEST_DEFINITIONS['albumin'],
      LIS_TEST_DEFINITIONS['total_protein'],
    ],
  },
  RFT: {
    panelName: 'RFT',
    label: 'Renal Function Test (RFT)',
    sampleType: 'Serum',
    turnaroundTime: '2 Hours',
    items: [
      LIS_TEST_DEFINITIONS['creatinine'],
      LIS_TEST_DEFINITIONS['urea'],
      LIS_TEST_DEFINITIONS['uric_acid'],
      LIS_TEST_DEFINITIONS['sodium'],
      LIS_TEST_DEFINITIONS['potassium'],
    ],
  },
}
