'use client'

import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Globe } from 'lucide-react'
import { translateTextToSomali } from '@/lib/somaliDictionary'

export type AppLanguage = 'en' | 'so'

interface LanguageContextValue {
  lang: AppLanguage
  setLang: (next: AppLanguage) => void
  toggleLang: () => void
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
})

export function useAppLanguage() {
  return useContext(LanguageContext)
}

const STORAGE_KEY = 'naafic_hms_language'
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT'])

export default function GlobalLanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>('en')
  const [mounted, setMounted] = useState(false)
  const originalsRef = useRef<WeakMap<Text, string>>(new WeakMap())
  const placeholderOriginalsRef = useRef<WeakMap<Element, string>>(new WeakMap())
  const applyingRef = useRef(false)

  useEffect(() => {
    setMounted(true)
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'so' || saved === 'en') {
        setLangState(saved)
      }
    } catch {}
  }, [])

  const setLang = (next: AppLanguage) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {}
  }

  const toggleLang = () => {
    setLang(lang === 'en' ? 'so' : 'en')
  }

  useEffect(() => {
    if (!mounted) return
    document.documentElement.lang = lang

    const originals = originalsRef.current
    const placeholderOriginals = placeholderOriginalsRef.current

    const processPlaceholders = (root: Element) => {
      const inputs = root.querySelectorAll('input[placeholder], textarea[placeholder]')
      inputs.forEach((el) => {
        if (el.closest('[data-no-translate="true"]')) return
        const inputEl = el as HTMLInputElement | HTMLTextAreaElement
        if (lang === 'so') {
          const current = inputEl.placeholder || ''
          const base = placeholderOriginals.has(el) ? (placeholderOriginals.get(el) || '') : current
          const translated = translateTextToSomali(base)
          if (translated && translated !== current) {
            if (!placeholderOriginals.has(el)) {
              placeholderOriginals.set(el, current)
            }
            inputEl.placeholder = translated
          }
        } else if (placeholderOriginals.has(el)) {
          const orig = placeholderOriginals.get(el)
          if (orig !== undefined && inputEl.placeholder !== orig) {
            inputEl.placeholder = orig
          }
          placeholderOriginals.delete(el)
        }
      })
    }

    const processNode = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const textNode = node as Text
        const parent = textNode.parentElement
        if (!parent) return
        if (SKIP_TAGS.has(parent.tagName)) return
        if (parent.closest('[data-no-translate="true"]')) return

        if (lang === 'so') {
          const currentVal = textNode.nodeValue || ''
          const baseVal = originals.has(textNode) ? (originals.get(textNode) || '') : currentVal
          const translated = translateTextToSomali(baseVal)
          if (translated && translated !== currentVal) {
            if (!originals.has(textNode)) {
              originals.set(textNode, currentVal)
            }
            textNode.nodeValue = translated
          }
        } else {
          if (originals.has(textNode)) {
            const orig = originals.get(textNode)
            if (orig !== undefined && textNode.nodeValue !== orig) {
              textNode.nodeValue = orig
            }
            originals.delete(textNode)
          }
        }
        return
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element
        if (SKIP_TAGS.has(el.tagName)) return
        if (el.getAttribute('data-no-translate') === 'true') return
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        let current = walker.nextNode()
        while (current) {
          processNode(current)
          current = walker.nextNode()
        }
        processPlaceholders(el)
      }
    }

    const applyAll = () => {
      if (applyingRef.current) return
      applyingRef.current = true
      try {
        processNode(document.body)
      } finally {
        applyingRef.current = false
      }
    }

    applyAll()

    if (lang !== 'so') return

    let timer: ReturnType<typeof setTimeout> | null = null
    const observer = new MutationObserver(() => {
      if (applyingRef.current) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(applyAll, 100)
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    return () => {
      if (timer) clearTimeout(timer)
      observer.disconnect()
    }
  }, [lang, mounted])

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}

      {/* Floating Global EN / SO Language Switcher (All Portals + Public Site) */}
      {mounted && (
        <div
          data-no-translate="true"
          className="fixed bottom-4 left-4 z-[95] print:hidden flex items-center gap-1 p-1 rounded-full bg-[#061B3A]/95 border border-white/20 shadow-[0_10px_30px_rgba(6,27,58,0.35)] backdrop-blur-md"
          title="Switch System Language (English / Soomaali)"
        >
          <span className="pl-2 pr-1 text-[#FF5CAA] flex items-center">
            <Globe className="w-3.5 h-3.5" />
          </span>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
              lang === 'en'
                ? 'bg-[#F50078] text-white shadow-sm'
                : 'text-white/75 hover:text-white'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang('so')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
              lang === 'so'
                ? 'bg-[#F50078] text-white shadow-sm'
                : 'text-white/75 hover:text-white'
            }`}
          >
            SO
          </button>
        </div>
      )}
    </LanguageContext.Provider>
  )
}
