import { useEffect, useState } from 'react'
import { HttpStatusError } from '../../api/http.ts'
import { fetchCatchMapPage } from '../../catch-logs/api/catchLogApi.ts'
import type { CatchMapMarker, MapBounds } from '../../catch-logs/api/catchLogTypes.ts'

type MarkerState = {
  key: string
  status: 'ready' | 'error'
  items: CatchMapMarker[]
}

// 每次只接受目前視野的請求結果，離開工作區或切換視野時撤銷整輪分頁。
export function useCatchMapMarkers(apiBaseUrl: string, bounds: MapBounds | null, revision: number, onUnauthorized: () => void) {
  const [retryCount, setRetryCount] = useState(0)
  const [state, setState] = useState<MarkerState | null>(null)
  const boundsKey = bounds ? JSON.stringify(bounds) : ''
  const key = JSON.stringify([apiBaseUrl, boundsKey, revision, retryCount])

  useEffect(() => {
    if (!boundsKey) return
    const controller = new AbortController()
    const viewport: MapBounds = JSON.parse(boundsKey)

    // 依序讀取頁面。以 ID 去重，避免查詢期間新增的魚獲造成重複標記。
    async function load() {
      const markers = new Map<string, CatchMapMarker>()
      let offset = 0
      try {
        while (!controller.signal.aborted) {
          const page = await fetchCatchMapPage(apiBaseUrl, viewport, offset, controller.signal)
          if (controller.signal.aborted) return
          for (const marker of page.items) markers.set(marker.id, marker)
          if (!page.has_more) {
            setState({ key, status: 'ready', items: [...markers.values()] })
            return
          }
          offset += page.limit
        }
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof HttpStatusError && error.status === 401) onUnauthorized()
        else setState({ key, status: 'error', items: [] })
      }
    }

    void load()
    return () => controller.abort()
  }, [apiBaseUrl, boundsKey, key, onUnauthorized])

  const current = state?.key === key ? state : null
  return {
    items: current?.items ?? [],
    status: !bounds ? 'waiting' : current?.status ?? 'loading',
    retry: () => setRetryCount(value => value + 1),
  }
}
