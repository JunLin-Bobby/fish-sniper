import { Button } from '../../components/ui/button.tsx'
import { useEffect, useEffectEvent, useRef, useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeviceLocation } from '../../location/DeviceLocationProvider.tsx'
import { LocationPicker } from '../../weather/components/LocationPicker.tsx'
import { useMapSession } from '../MapSessionProvider.tsx'
import type { MapCamera } from '../lib/viewport.ts'
import { FishingMap } from './FishingMap.tsx'

type LocatedMapProps = Omit<ComponentProps<typeof FishingMap>, 'camera'> & {
  cameraTarget?: MapCamera | null
  apiBaseUrl: string
  onUnauthorized: () => void
}

// 位置確定前呈現迷霧入口，避免初始化全球底圖與全球標記請求。
export function LocatedFishingMap({ cameraTarget, apiBaseUrl, onUnauthorized, onViewportChange, onInteraction, ...mapProps }: LocatedMapProps) {
  const { t } = useTranslation()
  const device = useDeviceLocation()
  const session = useMapSession()
  const [camera, setCamera] = useState<MapCamera | null>(() => cameraTarget ?? (device.position
    ? { location: device.position, widthMeters: 5000, accuracy: device.position.accuracy } : null))
  const [manual, setManual] = useState(false)
  const version = useRef(0)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; version.current++ }
  }, [])

  useEffect(() => {
    if (cameraTarget) { version.current++; setCamera(cameraTarget) }
  }, [cameraTarget])

  useEffect(() => {
    if (!camera && !manual && device.position) {
      setCamera({ location: device.position, widthMeters: 5000, accuracy: device.position.accuracy })
    }
  }, [camera, manual, device.position])

  // 縮放或平移後記錄版本，晚到的定位結果不會把視野拉回。
  function interacted() { version.current++; onInteraction?.() }

  // 相機只在明確重新定位時更新，其他功能共享的座標不覆蓋正在瀏覽的位置。
  async function locate() {
    const requestVersion = ++version.current
    const position = await device.request()
    if (!mounted.current || version.current !== requestVersion || !position) return
    setCamera({ location: position, widthMeters: 5000, accuracy: position.accuracy })
    setManual(false)
  }

  // 上次視野按帳號保存，首次略過則沿用既有城市搜尋。
  function skip() {
    version.current++
    setManual(true)
    const saved = session.read()
    if (saved) setCamera(saved)
  }

  const reportViewport = useEffectEvent((bounds: Parameters<NonNullable<typeof onViewportChange>>[0]) => onViewportChange?.(bounds))
  useEffect(() => { if (!camera) reportViewport(null) }, [camera])
  const waiting = device.status === 'requesting' || device.status === 'checking'
  const message = ['denied', 'timeout', 'unavailable', 'unsupported'].includes(device.status)
    ? `fishingMap.position.${device.status}` : 'fishingMap.position.hint'

  if (!camera) return <div className={mapProps.onPick ? 'fishing-map-entry fishing-map-entry--picker' : 'fishing-map-entry'}>
    <div className="fishing-map-fog" aria-hidden="true" />
    <div className="fishing-map-entry-content">
      {manual ? <>
        <h3>{t('fishingMap.position.chooseRegion')}</h3>
        <LocationPicker apiBaseUrl={apiBaseUrl} location={null} status="needs_selection"
          hideCurrentLocation label={t('fishingMap.position.chooseRegion')}
          onUseCurrentLocation={() => void locate()} onUnauthorized={onUnauthorized}
          onSelectLocation={location => { version.current++; setCamera({ location, widthMeters: 5000 }); setManual(false) }} />
        <Button type="button" variant="outline" onClick={() => { setManual(false); version.current++ }}>{t('fishingMap.position.back')}</Button>
      </> : <>
        <h3>{t('fishingMap.position.title')}</h3>
        <p role="status">{t(waiting ? 'fishingMap.position.locating' : message)}</p>
        <Button type="button" disabled={waiting || device.status === 'unsupported'}
          onClick={() => void locate()}>{t(waiting ? 'fishingMap.position.locating' : 'fishingMap.position.getLocation')}</Button>
        <Button type="button" variant="outline" onClick={skip}>{t('fishingMap.position.skip')}</Button>
      </>}
    </div>
  </div>

  return <div className="located-fishing-map">
    <div className="fishing-map-location-action">
      <Button type="button" variant="outline" disabled={waiting || device.status === 'unsupported'} onClick={() => void locate()}>
        {t(waiting ? 'fishingMap.position.locating' : 'fishingMap.position.myLocation')}
      </Button>
      {device.status !== 'ready' && device.status !== 'prompt' && !waiting && <span role="status">{t(message)}</span>}
    </div>
    <FishingMap {...mapProps} camera={camera} onViewportChange={onViewportChange} onInteraction={interacted}
      onCameraChange={value => { session.save(value); mapProps.onCameraChange?.(value) }} />
  </div>
}
