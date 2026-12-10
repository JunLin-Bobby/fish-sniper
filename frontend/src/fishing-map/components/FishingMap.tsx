import { Button } from '../../components/ui/button.tsx'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { Map as MapboxMap, Marker } from 'mapbox-gl/esm'
import 'mapbox-gl/mapbox-gl.css'
import type { CatchLocation, MapBounds } from '../../catch-logs/api/catchLogTypes.ts'
import { readMapboxPublicConfig } from '../../config/env.ts'
import { accuracyRing, cameraZoom, mapLocation, normalizeMapBounds, type MapCamera } from '../lib/viewport.ts'
import '../fishingMap.css'

type MapPin = { id: string; location: CatchLocation; label?: string }
type MapInstance = { map: MapboxMap; Marker: typeof Marker }

// 使用 Mapbox 定位外層元素，讓 React 保留圖釘按鈕、焦點與選取狀態。
function FishingMapPin({ instance, pin, selected, onSelect }: {
  instance: MapInstance
  pin: MapPin
  selected: boolean
  onSelect?: (id: string) => void
}) {
  const [element] = useState(() => document.createElement('div'))
  const { longitude, latitude } = pin.location
  const interactive = Boolean(onSelect)
  useEffect(() => {
    const marker = new instance.Marker({ element, anchor: 'bottom' })
      .setLngLat([longitude, latitude]).addTo(instance.map)
    element.removeAttribute('role')
    element.removeAttribute('aria-label')
    element.style.pointerEvents = interactive ? '' : 'none'
    return () => { marker.remove() }
  }, [instance, element, longitude, latitude, interactive])
  const icon = <svg viewBox="0 0 28 34" aria-hidden="true">
    <path d="M14 33C11 30 2 21 2 14a12 12 0 1 1 24 0c0 7-9 16-12 19Z" />
    <circle cx="14" cy="14" r="4" />
  </svg>

  return createPortal(onSelect
    ? <button type="button" className="fishing-map-pin" aria-label={pin.label}
        aria-pressed={selected} onClick={event => { event.stopPropagation(); onSelect(pin.id) }}>{icon}</button>
    : <span className="fishing-map-pin fishing-map-pin--draft" aria-hidden="true">{icon}</span>, element)
}

// 地圖工作區與選點共用載入、相機、語言及清理邏輯。
export function FishingMap({ label, camera, pins, selectedId, onViewportChange, onCameraChange, onInteraction, onSelect, onPick }: {
  label: string
  camera: MapCamera
  onCameraChange?: (camera: MapCamera) => void
  onInteraction?: () => void
  pins: readonly MapPin[]
  selectedId?: string | null
  onViewportChange?: (bounds: MapBounds | null) => void
  onSelect?: (id: string) => void
  onPick?: (location: CatchLocation) => void
}) {
  const { t, i18n } = useTranslation()
  const language = i18n.language === 'en' ? 'en' : 'zh-Hant'
  const { accessToken, style } = readMapboxPublicConfig()
  const container = useRef<HTMLDivElement>(null)
  const standardStyle = style === 'mapbox://styles/mapbox/standard'
  const [attempt, setAttempt] = useState(0)
  const [instance, setInstance] = useState<MapInstance | null>(null)
  const [failed, setFailed] = useState(false)
  const [center, setCenter] = useState<CatchLocation | null>(null)
  const picking = Boolean(onPick)
  const initialOptions = useEffectEvent(() => ({
    camera,
    language,
  }))

  // 將 SDK 視野轉為後端座標範圍，鍵盤可用目前地圖中心作為候選位置。
  const reportViewport = useEffectEvent((map: MapboxMap) => {
    const bounds = map.getBounds()
    if (onViewportChange && bounds) {
      onViewportChange(normalizeMapBounds({
        west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth(),
      }))
    }
    const current = map.getCenter()
    onCameraChange?.({ location: mapLocation(current.lng, current.lat), zoom: map.getZoom() })
    if (picking) {
      const { lng, lat } = map.getCenter()
      setCenter(mapLocation(lng, lat))
    }
  })
  const reportPick = useEffectEvent((lng: number, lat: number) => onPick?.(mapLocation(lng, lat)))
  const reportInteraction = useEffectEvent(() => onInteraction?.())
  const reportFailure = useEffectEvent(() => onViewportChange?.(null))

  useEffect(() => {
    if (!accessToken || !container.current) return
    const element = container.current
    let mounted = true
    let ready = false
    let map: MapboxMap | undefined
    let observer: ResizeObserver | undefined

    // 底圖失敗與魚獲 API 失敗各自回報，也清掉已失效的視野。
    function showFailure() {
      if (!mounted) return
      clearTimeout(timeout)
      setInstance(null)
      setFailed(true)
      reportFailure()
    }
    const timeout = window.setTimeout(showFailure, 20_000)

    // 只在地圖或選點開啟時載入 WebGL 套件，避免延後其他工作區的首屏。
    async function start() {
      try {
        const sdk = await import('mapbox-gl/esm')
        if (!mounted) return
        const initial = initialOptions()
        // SDK 若在初始化期間失敗，重試時使用清空後的專用容器。
        element.replaceChildren()
        map = new sdk.Map({
          container: element,
          accessToken,
          style,
          center: [initial.camera.location.longitude, initial.camera.location.latitude],
          zoom: cameraZoom(initial.camera, element.clientWidth, element.clientHeight),
          bearing: 0,
          pitch: 0,
          language: initial.language,
          projection: 'mercator',
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          touchZoomRotate: { around: 'center' },
          config: standardStyle ? { basemap: { lightPreset: 'night' } } : undefined,
        })
        const activeMap = map
        activeMap.touchZoomRotate.disableRotation()
        activeMap.getCanvas().setAttribute('aria-label', label)
        activeMap.on('click', event => { reportInteraction(); reportPick(event.lngLat.lng, event.lngLat.lat) })
        activeMap.on('movestart', event => { if (event.originalEvent) reportInteraction() })
        activeMap.on('moveend', () => { if (ready) reportViewport(activeMap) })
        activeMap.on('error', event => {
          const status = (event.error as Error & { status?: number }).status
          if (!ready || status === 401 || status === 403) showFailure()
        })
        activeMap.on('webglcontextlost', showFailure)
        activeMap.once('load', () => {
          clearTimeout(timeout)
          ready = true
          setFailed(false)
          setInstance({ map: activeMap, Marker: sdk.Marker })
          reportViewport(activeMap)
        })
        observer = new ResizeObserver(() => activeMap.resize())
        observer.observe(element)
      } catch {
        showFailure()
      }
    }

    void start()
    return () => {
      mounted = false
      clearTimeout(timeout)
      observer?.disconnect()
      map?.remove()
    }
  }, [accessToken, style, attempt, standardStyle])


  useEffect(() => {
    instance?.map.setLanguage(language)
    instance?.map.getCanvas().setAttribute('aria-label', label)
  }, [instance, language, label])

  useEffect(() => {
    if (!instance) return
    const element = container.current!
    instance.map.jumpTo({
      center: [camera.location.longitude, camera.location.latitude],
      zoom: cameraZoom(camera, element.clientWidth, element.clientHeight), bearing: 0, pitch: 0,
    })
  }, [instance, camera])

  useEffect(() => {
    if (!instance) return
    const map = instance.map
    const source = 'fishsniper-device-accuracy'
    if (map.getLayer(source)) map.removeLayer(source)
    if (map.getSource(source)) map.removeSource(source)
    if (camera.accuracy === undefined) return
    map.addSource(source, {
      type: 'geojson',
      data: { type: 'Feature', properties: {}, geometry: {
        type: 'Polygon', coordinates: [accuracyRing(camera.location, camera.accuracy)],
      } },
    })
    map.addLayer({ id: source, type: 'fill', source, paint: { 'fill-color': '#38d6ff', 'fill-opacity': 0.16 } })
    return () => {
      // 地圖卸載由 SDK 一次釋放，仍存活時移除本次的誤差圖層。
      if (map.getStyle() && map.getLayer(source)) map.removeLayer(source)
      if (map.getStyle() && map.getSource(source)) map.removeSource(source)
    }
  }, [instance, camera])

  // 重新建立底圖實例，給失敗的網路或 WebGL 連線一次新的載入機會。
  function retry() {
    setFailed(false)
    setCenter(null)
    setAttempt(value => value + 1)
  }

  return <div className={picking ? 'fishing-map fishing-map--picker' : 'fishing-map'}>
    <div className="fishing-map-canvas" ref={container} />
    {instance && <>
      <div className="fishing-map-attribution-band" aria-hidden="true" />
      <div className="fishing-map-tools">
        <Button type="button" variant="outline" aria-label={t('v22.zoomIn')} onClick={() => { reportInteraction(); instance.map.zoomIn() }}>+</Button>
        <Button type="button" variant="outline" aria-label={t('v22.zoomOut')} onClick={() => { reportInteraction(); instance.map.zoomOut() }}>−</Button>
      </div>
      {picking && <div className="fishing-map-crosshair" aria-hidden="true" />}
      {onPick && center && <Button type="button" variant="outline" className="fishing-map-center" onClick={() => onPick(center)}>{t('fishingMap.useCenter')}</Button>}
      {pins.map(pin => <FishingMapPin key={pin.id} instance={instance} pin={pin} selected={pin.id === selectedId} onSelect={onSelect} />)}
    </>}
    {!instance && <div className="fishing-map-status" role={failed || !accessToken ? 'alert' : 'status'}>
      <p>{t(!accessToken ? 'fishingMap.unconfigured' : failed ? 'fishingMap.basemapFailed' : 'fishingMap.loadingBasemap')}</p>
      {failed && <Button type="button" variant="outline" onClick={retry}>{t('catchLogs.retry')}</Button>}
    </div>}
  </div>
}
