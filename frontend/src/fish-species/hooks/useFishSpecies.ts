import { useCallback, useEffect, useState } from 'react'
import { HttpStatusError } from '../../api/http.ts'
import { fetchFishSpecies, type FishSpecies } from '../api/fishSpeciesApi.ts'

// 每次開表單讀取目錄；重試及關閉時中止舊請求，不讓晚到結果覆蓋當前畫面。
export function useFishSpecies(apiBaseUrl: string, onUnauthorized: () => void) {
  const [items, setItems] = useState<FishSpecies[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [revision, setRevision] = useState(0)

  // 重試只載入目錄，不修改表單內已選的魚種或其他欄位。
  const retry = useCallback(() => setRevision((value) => value + 1), [])

  // 由新 AbortController 隔離每次載入，401 仍交由既有登入流程處理。
  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')

    // 載入失敗保留其他表單欄位供重試；尚未選擇魚種時不能提交空值。
    async function load(): Promise<void> {
      try {
        const result = await fetchFishSpecies(apiBaseUrl, controller.signal)
        if (!controller.signal.aborted) { setItems(result); setStatus('ready') }
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof HttpStatusError && error.status === 401) onUnauthorized()
        else setStatus('error')
      }
    }

    // StrictMode 立即卸載的第一次 effect 不送請求，避免開表單就重複載入。
    queueMicrotask(() => { if (!controller.signal.aborted) void load() })
    return () => controller.abort()
  }, [apiBaseUrl, onUnauthorized, revision])

  return { items, status, retry }
}
