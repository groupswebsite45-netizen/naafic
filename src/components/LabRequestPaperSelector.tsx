import React, { useMemo, useState } from 'react'
import { FlaskConical, ClipboardList, Search, Check, RotateCcw, X, CheckSquare, Sparkles } from 'lucide-react'

export interface LabPaperCategory {
  category: string
  tests: {
    id: string
    label: string
    isPanelHeader?: boolean
  }[]
}

export interface LabPaperColumn {
  columnIndex: number
  categories: LabPaperCategory[]
}

// Exact 4-column physical layout matching the Somali American General Hospital paper form
export const SAGH_PAPER_COLUMNS: LabPaperColumn[] = [
  {
    columnIndex: 1,
    categories: [
      {
        category: 'HEMATOLOGY',
        tests: [
          { id: 'CBC', label: 'CBC (Full Blood Count)' },
          { id: 'ESR', label: 'ESR' },
          { id: 'Hb', label: 'Hb' },
          { id: 'blood group', label: 'blood group' },
          { id: 'Random Blood Sugar (RBS)', label: 'Random Blood Sugar (RBS)' },
          { id: 'Fasting Blood Sugar (FBS)', label: 'Fasting Blood Sugar (FBS)' },
        ],
      },
      {
        category: 'INFECTIOUS DISEASES / SEROLOGY',
        tests: [
          { id: 'HBsAg', label: 'HBsAg' },
          { id: 'Anti-HCV', label: 'Anti-HCV' },
          { id: 'HIV I & II', label: 'HIV I & II' },
          { id: 'syphilis', label: 'syphilis' },
          { id: 'Malaria Test', label: 'Malaria Test' },
          { id: 'Toxoplasma', label: 'Toxoplasma' },
          { id: 'Brucella Test', label: 'Brucella Test' },
          { id: 'H.pylori', label: 'H.pylori' },
        ],
      },
    ],
  },
  {
    columnIndex: 2,
    categories: [
      {
        category: 'INFLAMMATION / IMMUNOLOGY',
        tests: [
          { id: 'CRP', label: 'CRP' },
          { id: 'Rheumatoid Factor (RF)', label: 'Rheumatoid Factor (RF)' },
          { id: 'Widal Test', label: 'Widal Test' },
          { id: 'malaria', label: 'malaria' },
        ],
      },
      {
        category: 'HORMONES / ENDOCRINOLOGY',
        tests: [
          { id: 'TSH', label: 'TSH' },
          { id: 'FT4', label: 'FT4' },
          { id: 'FSH', label: 'FSH' },
          { id: 'LH', label: 'LH' },
          { id: 'Prolactin', label: 'Prolactin' },
          { id: 'Estradiol (E2)', label: 'Estradiol (E2)' },
          { id: 'Progesterone', label: 'Progesterone' },
          { id: 'vitamin D', label: 'vitamin D' },
          { id: 'HbA1c', label: 'HbA1c' },
        ],
      },
    ],
  },
  {
    columnIndex: 3,
    categories: [
      {
        category: 'BIOCHEMISTRY',
        tests: [
          { id: 'Random Blood Sugar (RBS)', label: 'Random Blood Sugar (RBS)' },
          { id: 'Fasting Blood Sugar (FBS)', label: 'Fasting Blood Sugar (FBS)' },
          { id: 'Creatinine', label: 'Creatinine' },
          { id: 'Uric Acid', label: 'Uric Acid' },
          { id: 'Sodium (Na+)', label: 'Sodium (Na⁺)' },
          { id: 'Potassium (K+)', label: 'Potassium (K⁺)' },
          { id: 'Calcium (Ca2+)', label: 'Calcium (Ca²⁺)' },
          { id: 'Magnesium (Mg2+)', label: 'Magnesium (Mg²⁺)' },
          { id: 'Liver Function Test (LFT)', label: 'Liver Function Test (LFT)' },
          { id: 'AST', label: 'AST' },
          { id: 'ALP', label: 'ALP' },
          { id: 'Bilirubin', label: 'Bilirubin' },
          { id: 'Albumin', label: 'Albumin' },
        ],
      },
    ],
  },
  {
    columnIndex: 4,
    categories: [
      {
        category: 'STOOL EXAMINATION',
        tests: [
          { id: 'Stool R/E', label: 'Stool R/E' },
        ],
      },
      {
        category: 'URINALYSIS',
        tests: [
          { id: 'Urinalysis / R/E', label: 'Urinalysis / R/E' },
          { id: 'Urine Pregnancy', label: 'Urine Pregnancy' },
        ],
      },
    ],
  },
]

// All distinct test IDs across the entire form
export const ALL_DISTINCT_TEST_IDS: string[] = Array.from(
  new Set(SAGH_PAPER_COLUMNS.flatMap(col => col.categories.flatMap(c => c.tests.map(t => t.id))))
)

interface LabRequestPaperSelectorProps {
  value: string
  onChange: (newValue: string) => void
  disabled?: boolean
}

export default function LabRequestPaperSelector({
  value,
  onChange,
  disabled = false,
}: LabRequestPaperSelectorProps) {
  const [filterQuery, setFilterQuery] = useState('')

  // Parse comma-separated string into list of trimmed strings
  const currentTokens = useMemo(() => {
    return (value || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  }, [value])

  // Set of lowercase tokens for fast lookup
  const tokenSet = useMemo(() => {
    return new Set(currentTokens.map(s => s.toLowerCase()))
  }, [currentTokens])

  // Check if a test ID is currently selected
  const isTestSelected = (testId: string) => {
    const lower = testId.toLowerCase()
    if (tokenSet.has(lower)) return true
    if (lower === 'cbc' && (tokenSet.has('full blood count') || tokenSet.has('fbc') || tokenSet.has('cbc (full blood count)'))) {
      return true
    }
    return false
  }

  // Check if all tests in the entire form are selected
  const allTestsSelected = useMemo(() => {
    return ALL_DISTINCT_TEST_IDS.length > 0 && ALL_DISTINCT_TEST_IDS.every(id => isTestSelected(id))
  }, [tokenSet])

  // Toggle individual test
  const handleToggleTest = (test: LabPaperCategory['tests'][0]) => {
    if (disabled) return

    const isSelected = isTestSelected(test.id)
    const isCbc = test.id.toUpperCase() === 'CBC' || test.label.toLowerCase().includes('cbc (full blood count)')

    // Special rule: When CBC is checked, automatically check all other diagnostic tests across the entire form
    if (isCbc) {
      if (isSelected) {
        // Unchecking CBC clears/deselects all tests
        onChange('')
      } else {
        // Checking CBC selects ALL diagnostic tests across the entire laboratory request form!
        onChange(ALL_DISTINCT_TEST_IDS.join(', '))
      }
      return
    }

    // Normal single test toggle
    if (isSelected) {
      const lower = test.id.toLowerCase()
      const next = currentTokens.filter(t => t.toLowerCase() !== lower)
      onChange(next.join(', '))
    } else {
      const next = [...currentTokens, test.id]
      onChange(next.join(', '))
    }
  }

  // Category select/clear all
  const handleSelectCategory = (cat: LabPaperCategory, select: boolean) => {
    if (disabled) return
    const catLowerSet = new Set(cat.tests.map(t => t.id.toLowerCase()))

    if (select) {
      const next = [...currentTokens]
      const existingLower = new Set(next.map(s => s.toLowerCase()))
      for (const t of cat.tests) {
        if (!existingLower.has(t.id.toLowerCase())) {
          existingLower.add(t.id.toLowerCase())
          next.push(t.id)
        }
      }
      onChange(next.join(', '))
    } else {
      const next = currentTokens.filter(t => !catLowerSet.has(t.toLowerCase()))
      onChange(next.join(', '))
    }
  }

  // Filter columns and categories based on search query
  const filteredColumns = useMemo(() => {
    if (!filterQuery.trim()) return SAGH_PAPER_COLUMNS
    const q = filterQuery.trim().toLowerCase()
    return SAGH_PAPER_COLUMNS.map(col => {
      const matchingCategories = col.categories.map(cat => {
        const matchesCategory = cat.category.toLowerCase().includes(q)
        const matchingTests = cat.tests.filter(t =>
          t.label.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)
        )
        if (matchesCategory) return cat
        if (matchingTests.length > 0) return { ...cat, tests: matchingTests }
        return null
      }).filter(Boolean) as LabPaperCategory[]

      if (matchingCategories.length > 0) {
        return { ...col, categories: matchingCategories }
      }
      return null
    }).filter(Boolean) as LabPaperColumn[]
  }, [filterQuery])

  const totalSelectedCount = currentTokens.length

  return (
    <div className="rounded-2xl border border-indigo-100/80 bg-gradient-to-b from-slate-50/70 via-white to-indigo-50/20 p-3.5 sm:p-4 space-y-3.5 box-border shadow-xs">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-indigo-100/70 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 text-white flex items-center justify-center shadow-xs shrink-0 ring-2 ring-purple-100">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-black text-slate-900 tracking-tight flex items-center gap-1.5 flex-wrap">
              <span>NAAFIC SPECIALIST HOSPITAL</span>
              <span className="text-[10px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200/70 px-2 py-0.5 rounded-md uppercase tracking-wider">
                Laboratory Request Form
              </span>
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              Select diagnostic tests by category. Full panel tests like <strong className="text-indigo-900 font-bold">CBC</strong> automatically expand all 15 parameters in the Laboratory.
            </div>
          </div>
        </div>

        {/* Global Action Controls */}
        <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
          {totalSelectedCount > 0 && (
            <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg">
              {totalSelectedCount} selected
            </span>
          )}
          {!disabled && (
            <>
              <button
                type="button"
                onClick={() => onChange(allTestsSelected ? '' : ALL_DISTINCT_TEST_IDS.join(', '))}
                className={`text-[11px] font-bold px-3 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs ${
                  allTestsSelected
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-700 hover:from-purple-700 hover:to-indigo-700'
                    : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                {allTestsSelected ? 'Deselect All' : 'Select All Tests'}
              </button>
              {totalSelectedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onChange('')}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear All
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modern Fast Filter with Warm Rosy Gradient */}
      <div className="relative">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-rose-500">
          <Search className="w-4 h-4" />
        </div>
        <input
          type="text"
          value={filterQuery}
          onChange={e => setFilterQuery(e.target.value)}
          placeholder="Filter tests by name (e.g. CBC, ESR, RBS, Thyroid, LFT, Stool)..."
          className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-300 bg-gradient-to-r from-slate-50 via-rose-50/20 to-slate-50 text-xs text-slate-800 placeholder:text-slate-400 font-semibold focus:outline-none focus:from-white focus:to-white focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all shadow-2xs"
        />
        {filterQuery && (
          <button
            type="button"
            onClick={() => setFilterQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 
        Exact 4-Column Layout (Matching the physical paper form)
        - Column 1: HEMATOLOGY + INFECTIOUS DISEASES / SEROLOGY
        - Column 2: INFLAMMATION / IMMUNOLOGY + HORMONES / ENDOCRINOLOGY
        - Column 3: BIOCHEMISTRY
        - Column 4: STOOL EXAMINATION + URINALYSIS
      */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-h-[480px] overflow-y-auto pr-1">
        {filteredColumns.map(col => (
          <div key={col.columnIndex} className="flex flex-col gap-3">
            {col.categories.map(cat => {
              const catSelectedCount = cat.tests.filter(t => isTestSelected(t.id)).length
              const allSelected = catSelectedCount === cat.tests.length

              return (
                <div
                  key={cat.category}
                  className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col"
                >
                  {/* Category Title & Quick Action */}
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 gap-1.5">
                    <div className="text-[10px] font-black tracking-wide uppercase text-indigo-950 leading-tight">
                      {cat.category}
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectCategory(cat, !allSelected)}
                      className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 shrink-0 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {allSelected ? 'Clear' : 'Select All'}
                    </button>
                  </div>

                  {/* Test Checkboxes */}
                  <div className="space-y-1.5">
                    {cat.tests.map(test => {
                      const checked = isTestSelected(test.id)
                      return (
                        <label
                          key={test.id}
                          className={`flex items-start gap-2 p-1.5 rounded-lg text-[11px] cursor-pointer transition-all select-none border ${
                            checked
                              ? 'bg-gradient-to-r from-purple-50/80 via-indigo-50/60 to-purple-50/40 text-indigo-950 font-bold border-indigo-200/80 shadow-2xs'
                              : 'text-slate-700 hover:bg-slate-50/80 border-transparent font-medium'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => handleToggleTest(test)}
                            className="mt-0.5 w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer accent-indigo-600 shrink-0"
                          />
                          <span className="flex-1 leading-snug break-words">
                            {test.label}
                          </span>
                        </label>
                      )
                    })}
                  </div>

                  {/* Category Selected Count Badge */}
                  {catSelectedCount > 0 && (
                    <div className="pt-2 mt-2 border-t border-slate-100 text-[10px] font-bold text-indigo-700 flex items-center justify-between">
                      <span>{catSelectedCount} of {cat.tests.length} checked</span>
                      <Check className="w-3 h-3 text-indigo-600" />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
