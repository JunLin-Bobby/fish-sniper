import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { CatchLocation } from '../catch-logs/api/catchLogTypes.ts'

export type DevicePosition = CatchLocation & { accuracy: number }
export type DeviceLocationStatus = 'checking' | 'prompt' | 'requesting' | 'ready' | 'denied' | 'timeout' | 'unavailable' | 'unsupported'
type DeviceLocationState = { status: DeviceLocationStatus; position: DevicePosition | null }
type DeviceLocation = DeviceLocationState & { request: () => Promise<DevicePosition | null> }
const LocationContext = createContext<DeviceLocation | null>(null)

// 每個登入工作區共用一次裝置定位請求，尚未授權時等待使用者啟動。
export function DeviceLocationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DeviceLocationState>({ status: 'checking', position: null })
  const generation = useRef(0)
  const pending = useRef<Promise<DevicePosition | null> | null>(null)
  const mounted = useRef(false)

  const request = useCallback((): Promise<DevicePosition | null> => {
    if (pending.current) return pending.current
    if (!navigator.geolocation) {
      setState({ status: 'unsupported', position: null })
      return Promise.resolve(null)
    }
    const epoch = ++generation.current
    setState(previous => ({ ...previous, status: 'requesting' }))
    pending.current = new Promise<DevicePosition | null>(resolve => {
      // 逾期或舊工作區的定位回應只能結束原請求。
      function finish(position: DevicePosition | null, status: DeviceLocationStatus) {
        if (mounted.current && epoch === generation.current) {
          setState({ position, status })
          resolve(position)
        } else resolve(null)
      }
      try {
        navigator.geolocation.getCurrentPosition(result => {
          const { latitude, longitude, accuracy } = result.coords
          const valid = Number.isFinite(latitude) && Math.abs(latitude) <= 90
            && Number.isFinite(longitude) && Math.abs(longitude) <= 180
            && Number.isFinite(accuracy) && accuracy >= 0
          finish(valid ? { latitude, longitude, accuracy } : null, valid ? 'ready' : 'unavailable')
        }, error => finish(null, error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable'),
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 })
      } catch { finish(null, 'unavailable') }
    }).finally(() => { if (epoch === generation.current) pending.current = null })
    return pending.current
  }, [])

  useEffect(() => {
    mounted.current = true
    let active = true
    let permission: PermissionStatus | undefined
    // 查詢權限本身不觸發提示。已授權時才自動定位。
    function syncPermission() {
      if (!active) return
      if (permission?.state === 'granted') void request()
      else {
        generation.current++
        pending.current = null
        setState({ status: permission?.state === 'denied' ? 'denied' : 'prompt', position: null })
      }
    }
    if (!navigator.geolocation) setState({ status: 'unsupported', position: null })
    else if (navigator.permissions?.query) {
      void navigator.permissions.query({ name: 'geolocation' }).then(result => {
        if (!active) return
        permission = result
        permission.addEventListener('change', syncPermission)
        syncPermission()
      }).catch(() => { if (active) setState({ status: 'prompt', position: null }) })
    } else setState({ status: 'prompt', position: null })
    return () => {
      active = false
      mounted.current = false
      generation.current++
      pending.current = null
      permission?.removeEventListener('change', syncPermission)
    }
  }, [request])

  return <LocationContext.Provider value={{ ...state, request }}>{children}</LocationContext.Provider>
}

// 天氣與地圖使用相同的裝置座標，手動選擇仍由各功能管理。
export function useDeviceLocation() {
  const location = useContext(LocationContext)
  if (!location) throw new Error('Device location provider is required.')
  return location
}
