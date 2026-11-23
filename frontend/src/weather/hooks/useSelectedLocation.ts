import { useState } from 'react'
import { useDeviceLocation } from '../../location/DeviceLocationProvider.tsx'
import type { SelectedLocation } from '../api/weatherTypes.ts'

export type LocationStatus = 'requesting' | 'ready' | 'needs_selection' | 'unsupported'

// 天氣手選地點優先，裝置定位與地圖共用授權及請求。
export function useSelectedLocation() {
  const device = useDeviceLocation()
  const [manual, setManual] = useState<SelectedLocation | null>(null)
  const location = manual ?? (device.position ? { ...device.position, name: '' } : null)
  const status: LocationStatus = device.status === 'requesting' ? 'requesting'
    : location ? 'ready' : device.status === 'unsupported' ? 'unsupported' : 'needs_selection'

  // 使用者主動返回裝置位置時，才清除天氣的手動地點。
  function requestBrowserLocation() {
    setManual(null)
    void device.request()
  }
  return { location, status, requestBrowserLocation, selectLocation: setManual }
}
