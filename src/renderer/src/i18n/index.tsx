import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type AppLanguage = 'es' | 'en'

interface I18nContextValue {
  lang: AppLanguage
  isEn: boolean
  setLang: (next: AppLanguage) => Promise<void>
  tr: (es: string, en: string) => string
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'es',
  isEn: false,
  setLang: async () => undefined,
  tr: (es) => es
})

export function I18nProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [lang, setLangState] = useState<AppLanguage>('es')

  useEffect(() => {
    let mounted = true
    const loadLang = async () => {
      try {
        const settings = await window.api?.getSettings?.()
        if (mounted && (settings?.language === 'en' || settings?.language === 'es')) {
          setLangState(settings.language)
          document.documentElement.lang = settings.language
        }
      } catch {
        // Default to 'es'
      }
    }
    void loadLang()

    const handleLangEvent = (event: Event) => {
      const next = (event as CustomEvent<AppLanguage>).detail
      if (next === 'es' || next === 'en') {
        setLangState(next)
        document.documentElement.lang = next
      }
    }
    window.addEventListener('mango-language-changed', handleLangEvent as EventListener)
    return () => {
      mounted = false
      window.removeEventListener('mango-language-changed', handleLangEvent as EventListener)
    }
  }, [])

  const setLang = useCallback(async (next: AppLanguage) => {
    setLangState(next)
    document.documentElement.lang = next
    window.dispatchEvent(new CustomEvent('mango-language-changed', { detail: next }))
    try {
      await window.api?.saveSettings?.({ language: next })
    } catch {
      // Ignore save error
    }
  }, [])

  const tr = useCallback((es: string, en: string) => (lang === 'en' ? en : es), [lang])

  return (
    <I18nContext.Provider value={{ lang, isEn: lang === 'en', setLang, tr }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}
