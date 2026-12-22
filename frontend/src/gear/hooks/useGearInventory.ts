import { useCallback, useEffect, useState } from 'react'
import { HttpStatusError, RequestAbortedError } from '../../api/http.ts'
import { fetchGearInventory } from '../api/gearApi.ts'
import type { GearInventory } from '../api/gearTypes.ts'

export type GearInventoryState = {
  status: 'loading' | 'ready' | 'error'
  data: GearInventory | null
  refresh: () => void
}

// 維護登入使用者的裝備與套裝快照，並在魚獲異動或帳號切換時安全重新載入。
export function useGearInventory(options: {
  apiBaseUrl: string
  ownerId: string | undefined
  revision: number
  onUnauthorized: () => void
}): GearInventoryState {
  const { apiBaseUrl, ownerId, revision, onUnauthorized } = options
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [data, setData] = useState<GearInventory | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  const refresh = useCallback(() => {
    setReloadTick(value => value + 1)
  }, [])

  useEffect(() => {
    if (!ownerId) {
      setData(null)
      setStatus('loading')
      return
    }
    const controller = new AbortController()
    setStatus(current => (current === 'ready' ? 'ready' : 'loading'))
    fetchGearInventory(apiBaseUrl, controller.signal)
      .then(inventory => {
        if (controller.signal.aborted) return
        setData(inventory)
        setStatus('ready')
      })
      .catch(error => {
        if (controller.signal.aborted || error instanceof RequestAbortedError) return
        if (error instanceof HttpStatusError && error.status === 401) {
          onUnauthorized()
          return
        }
        setStatus('error')
      })
    return () => controller.abort()
  }, [apiBaseUrl, ownerId, revision, reloadTick, onUnauthorized])

  return { status, data, refresh }
}
