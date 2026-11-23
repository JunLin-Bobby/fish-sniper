import { createContext, useContext, type ReactNode } from 'react'
import { readMapCamera, writeMapCamera } from './lib/mapCameraStorage.ts'
import type { MapCamera } from './lib/viewport.ts'

const MapSessionContext = createContext<{
  read: () => MapCamera | null
  save: (camera: MapCamera) => void
}>({ read: () => null, save: () => {} })

// 回顧與選點共用目前帳號的上次視野，跨帳號以不同 key 存取。
export function MapSessionProvider({ owner, children }: { owner: string | undefined; children: ReactNode }) {
  return <MapSessionContext.Provider value={{
    read: () => readMapCamera(owner), save: camera => writeMapCamera(owner, camera),
  }}>{children}</MapSessionContext.Provider>
}

// 地圖元件透過當前登入帳號保存與讀回視野。
export function useMapSession() { return useContext(MapSessionContext) }
