import { Button } from '../../components/ui/button.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocatedFishingMap } from '../../fishing-map/components/LocatedFishingMap.tsx'
import type { CatchLocation } from '../api/catchLogTypes.ts'

// 候選位置留在選點畫面，確認後才交還給魚獲表單。
export function CatchLocationPicker({ initialLocation, photoLocation, allowPhoto, readingPhoto, apiBaseUrl, onUnauthorized, onConfirm, onCancel }: {
  initialLocation: CatchLocation | null
  photoLocation: CatchLocation | null
  allowPhoto: boolean
  readingPhoto: boolean
  apiBaseUrl: string
  onUnauthorized: () => void
  onConfirm: (location: CatchLocation) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [candidate, setCandidate] = useState(initialLocation ?? (allowPhoto ? photoLocation : null))
  const touched = useRef(false)
  const [photoApplied, setPhotoApplied] = useState(Boolean(!initialLocation && allowPhoto && photoLocation))
  const [cameraLocation, setCameraLocation] = useState(candidate)
  const cameraTarget = useMemo(() => cameraLocation ? { location: cameraLocation, widthMeters: 1000 } : null, [cameraLocation])
  useEffect(() => {
    if (touched.current || initialLocation || !allowPhoto || !photoLocation) return
    setCandidate(photoLocation)
    setCameraLocation(photoLocation)
    setPhotoApplied(true)
  }, [initialLocation, allowPhoto, photoLocation])

  // 使用者開始操作後，照片解析晚到也保留當前位置。
  function markTouched() { touched.current = true }

  // 圖上點選只改候選值，確認後才傳回表單。
  function select(location: CatchLocation) { markTouched(); setCandidate(location); setPhotoApplied(false) }

  return <div className="catch-location-picker">
    <p>{t('fishingMap.pickerHint')}</p>
    {photoApplied && <p role="status">{t('fishingMap.photoLocation')}</p>}
    {readingPhoto && !candidate ? <p role="status">{t('fishingMap.readingGps')}</p>
      : <LocatedFishingMap label={t('fishingMap.choose')} cameraTarget={cameraTarget}
        apiBaseUrl={apiBaseUrl} onUnauthorized={onUnauthorized} onInteraction={markTouched}
        pins={candidate ? [{ id: 'candidate', location: candidate }] : []} onPick={select} />}
    <p className="fishing-map-coordinates" aria-live="polite">
      {candidate ? t('fishingMap.coordinates', {
        latitude: candidate.latitude.toFixed(5), longitude: candidate.longitude.toFixed(5),
      }) : t('fishingMap.noSelection')}
    </p>
    <div className="catch-location-actions">
      <Button type="button" variant="outline" onClick={onCancel}>{t('catchLogs.cancel')}</Button>
      <Button type="button" variant="secondary" disabled={!candidate}
        onClick={() => { if (candidate) onConfirm(candidate) }}>{t('fishingMap.confirm')}</Button>
    </div>
  </div>
}
