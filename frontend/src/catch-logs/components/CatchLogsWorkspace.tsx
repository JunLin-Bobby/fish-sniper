import { Button } from '../../components/ui/button.tsx'
import { Input } from '../../components/ui/input.tsx'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError, NetworkRequestError, RequestTimeoutError } from '../../api/http.ts'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'
import { WorkspaceDialog } from '../../dashboard/components/WorkspaceDialog.tsx'
import { deleteCatchLog, deleteCatchPhoto, updateCatchLog } from '../api/catchLogApi.ts'
import type { CatchLogSubmission } from '../hooks/useCatchLogSubmission.ts'
import type { CatchLocation, CatchLog, CatchLogInput } from '../api/catchLogTypes.ts'
import { useCatchLogDetail, useCatchLogs } from '../hooks/useCatchLogs.ts'
import { recentCatchRange } from '../lib/catchLogFilters.ts'
import { formatCaughtAt } from '../lib/catchLogPresentation.ts'
import { CatchLogDetails } from './CatchLogDetails.tsx'
import { CatchLogForm } from './CatchLogForm.tsx'
import { CatchThumbnail } from './CatchThumbnail.tsx'

type View = { mode: 'closed' | 'create' | 'waiting' } | { mode: 'detail'; id: string } | { mode: 'edit'; record: CatchLog }

// 工作區保持掛載，讓搜尋、分頁與全域新增流程不因切頁消失。
export function CatchLogsWorkspace(props: {
  apiBaseUrl: string
  onUnauthorized: () => void
  submission: CatchLogSubmission
  section?: string
  createRequest?: number
  detailRequest?: { id: string } | null
  onModalChange?: (open: boolean) => void
  onCatchChange?: () => void
  onShowOnMap?: (id: string, location: CatchLocation) => void
}) {
  const { t, i18n } = useTranslation()
  const section = props.section ?? 'logs'
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [week, setWeek] = useState(false)
  const [range, setRange] = useState(() => recentCatchRange())
  const list = useCatchLogs(props.apiBaseUrl, props.onUnauthorized, { q: search, ...(week ? range : {}) })
  const recent = useCatchLogs(props.apiBaseUrl, props.onUnauthorized, { limit: 3 })
  const [view, setView] = useState<View>({ mode: 'closed' })
  const viewRef = useRef(view); viewRef.current = view
  const handled = useRef(-1)
  const createHandled = useRef(0)
  const detailHandled = useRef(props.detailRequest)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [photoExpanded, setPhotoExpanded] = useState(false)
  const [formFooter, setFormFooter] = useState<HTMLDivElement | null>(null)
  const [pickingLocation, setPickingLocation] = useState(false)
  const cancelDelete = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const lock = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const detailId = view.mode === 'detail' ? view.id : view.mode === 'edit' ? view.record.id : null
  const { detail, retry, accept } = useCatchLogDetail(props.apiBaseUrl, detailId, props.onUnauthorized)
  const record = view.mode === 'detail' && detail.status === 'ready' && detail.data?.id === view.id ? detail.data : null
  const recordLocation = record?.location
  const submission = props.submission
  const modal = view.mode !== 'closed'
  useEffect(() => { if (confirmDelete) cancelDelete.current?.focus() }, [confirmDelete])
  useEffect(() => { props.onModalChange?.(modal) }, [modal, props.onModalChange])
  useEffect(() => {
    const timer = setTimeout(() => { list.setOffset(0); setSearch(query.trim()) }, 250)
    return () => clearTimeout(timer)
  }, [query])
  useEffect(() => {
    if (props.createRequest && props.createRequest !== createHandled.current) {
      createHandled.current = props.createRequest
      setError(null); setView({ mode: submission.unresolved ? 'waiting' : 'create' })
    }
  }, [props.createRequest, submission.unresolved])
  useEffect(() => {
    if (props.detailRequest && props.detailRequest !== detailHandled.current) {
      detailHandled.current = props.detailRequest
      openDetail(props.detailRequest.id)
    }
  }, [props.detailRequest])
  useEffect(() => {
    if (submission.revision === handled.current) return
    handled.current = submission.revision
    if (submission.phase === 'success' && submission.logId) {
      list.refresh(); recent.refresh(); setRevision(value => value + 1)
      props.onCatchChange?.()
      if (['create', 'waiting'].includes(viewRef.current.mode)) openDetail(submission.logId)
    } else if (submission.phase === 'failed' && ['create', 'waiting'].includes(viewRef.current.mode)) setView({ mode: 'closed' })
  }, [submission.phase, submission.revision, submission.logId, list.refresh, recent.refresh])
  // 寫入失敗留在原畫面，401 交給既有登入流程。
  function report(failure: unknown) {
    if (failure instanceof HttpStatusError && failure.status === 401) props.onUnauthorized()
    else setError(failure instanceof HttpStatusError && failure.status === 404 ? 'catchLogs.notFound' : 'catchLogs.actionFailed')
  }

  // 所有入口共用詳情狀態，切換紀錄時清除前一次的確認與錯誤。
  function openDetail(id: string) {
    setConfirmDelete(false)
    setPhotoExpanded(false)
    setPickingLocation(false)
    setError(null)
    setView({ mode: 'detail', id })
  }

  // 所有列表與縮圖共用同一次變更通知。
  function refresh() {
    list.refresh()
    recent.refresh()
    setRevision(value => value + 1)
  }

  // 編輯、刪除與照片寫入共用鎖，避免同一筆紀錄收到互相衝突的請求。
  async function write(operation: () => Promise<void>): Promise<boolean> {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      await operation()
      return true
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  // 儲存後直接顯示伺服器回傳的紀錄。
  async function save(input: CatchLogInput, files: File[]) {
    if (view.mode === 'create') { await submission.submit(input, files); return }
    if (view.mode !== 'edit') return
    try {
      await write(async () => {
        setError(null)
        const updated = await updateCatchLog(props.apiBaseUrl, view.record.id, input)
        accept(updated)
        refresh()
        props.onCatchChange?.()
        openDetail(updated.id)
      })
    } catch (failure) { report(failure) }
  }

  // 確認刪除後才移除目前紀錄，空頁由列表 hook 回退。
  async function remove() {
    if (!record) return
    try {
      await write(async () => {
        setError(null)
        await deleteCatchLog(props.apiBaseUrl, record.id)
        list.forget(record.id)
        recent.forget(record.id)
        refresh()
        props.onCatchChange?.()
        setView({ mode: 'closed' })
      })
    } catch (failure) {
      if (failure instanceof HttpStatusError && failure.status === 401) props.onUnauthorized()
      else setError(failure instanceof RequestTimeoutError ? 'catchLogs.actionTimeout'
        : failure instanceof NetworkRequestError ? 'catchLogs.actionNetwork' : 'catchLogs.reading.deleteFailed')
    }
  }

  // 套用時間時保留目前照片與正文的捲動位置。
  function applyPhotoTime(caughtAt: string) {
    if (!record) return Promise.resolve(false)
    return write(async () => {
      const updated = await updateCatchLog(props.apiBaseUrl, record.id, { caught_at: caughtAt })
      accept(updated)
      refresh()
      props.onCatchChange?.()
    })
  }

  // 照片刪除成功後同步重新讀取首頁與列表的縮圖。
  function removePhoto(photoId: string) {
    if (!detailId) return Promise.resolve(false)
    return write(async () => {
      await deleteCatchPhoto(props.apiBaseUrl, detailId, photoId)
      refresh()
    })
  }

  // 重讀前解除確認，讓新讀取結果決定是否仍可刪除。
  function reloadDetail() {
    setConfirmDelete(false)
    setError(null)
    retry()
    refresh()
  }

  // 相同 3:4 直式卡片模型供首頁最近魚獲與完整列表使用。
  function card(record: CatchLog) {
    const speciesLabel = fishSpeciesName(record.species, i18n.language, t('fishSpecies.unspecified'))
    const methodLabel = record.fishing_method ? t(`catchLogs.methods.${record.fishing_method}`) : '—'
    return (
      <button type="button" className="catch-card portrait-card" key={record.id} onClick={() => openDetail(record.id)}>
        <CatchThumbnail key={`${record.id}-${revision}`} apiBaseUrl={props.apiBaseUrl} id={record.id} onUnauthorized={props.onUnauthorized} />
        <div className="portrait-top-badges">
          <span className="photo-glass-chip">{methodLabel}</span>
        </div>
        <div className="portrait-glass-footer">
          <div className="portrait-footer-row">
            <h3>{speciesLabel}</h3>
            <strong className="portrait-size">{record.length_cm != null ? `${record.length_cm} cm` : '—'}</strong>
          </div>
          <time className="portrait-meta" dateTime={record.caught_at}>{formatCaughtAt(record.caught_at, i18n.language)}</time>
        </div>
      </button>
    )
  }
  const source = section === 'home' ? recent : list
  const dialogTitle = t(pickingLocation ? 'fishingMap.choose' : photoExpanded ? 'catchLogs.reading.fullPhoto'
      : view.mode === 'create' ? 'catchLogs.add'
      : view.mode === 'edit' ? 'catchLogs.edit'
      : view.mode === 'waiting' ? 'v22.progress' : 'catchLogs.details')
  const showForm = view.mode === 'edit' || (view.mode === 'create' && !submission.unresolved)
  const detailFooter = view.mode === 'detail' && (
    <div className="catch-detail-footer">
      {error && <div role="alert" className="catch-detail-error">
        <p>{t(error)}</p>
        <Button type="button" variant="outline" disabled={busy} onClick={reloadDetail}>{t('catchLogs.reading.reload')}</Button>
      </div>}
      {record && (confirmDelete ? (
        <>
          <p>{t('catchLogs.deleteConfirm')}</p>
          <div className="catch-detail-footer-actions">
            <Button
              type="button" ref={cancelDelete} variant="outline" disabled={busy}
              onClick={() => { setConfirmDelete(false); setError(null); requestAnimationFrame(() => deleteButton.current?.focus()) }}
            >
              {t('catchLogs.cancel')}
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>
              {t(busy ? 'catchLogs.deleting' : 'catchLogs.confirmDelete')}
            </Button>
          </div>
        </>
      ) : (
        <div className="catch-detail-footer-actions">
          <Button
            type="button" ref={deleteButton} variant="destructive" disabled={busy}
            onClick={() => { setError(null); setConfirmDelete(true) }}
          >
            {t('catchLogs.delete')}
          </Button>
          <Button
            type="button" variant="secondary" disabled={busy}
            onClick={() => { setError(null); setView({ mode: 'edit', record }) }}
          >
            {t('catchLogs.edit')}
          </Button>
        </div>
      ))}
    </div>
  )
  return <>
    <section className={section === 'home' ? 'recent-catches' : 'catch-workspace'} hidden={!['home', 'logs'].includes(section)}>
      {section === 'home' ? (
        <div className="section-heading">
          <h2>{t('v22.recent')}</h2>
          <a href="#logs">{t('v22.allLogs')} →</a>
        </div>
      ) : (
        <div className="workspace-header">
          <div className="workspace-header-title">
            <h1>{t('v22.nav.logs')}</h1>
            <span className="private-pill"><WorkspaceIcon name="lock" />{t('v22.private')}</span>
          </div>
          <div className="catch-toolbar">
            <div className="filter-buttons" role="group" aria-label={t('v22.nav.logs')}>
              {[false, true].map(value => (
                <button
                  type="button"
                  key={String(value)}
                  aria-pressed={week === value}
                  onClick={() => { setWeek(value); setRange(recentCatchRange()); list.setOffset(0) }}
                >
                  {t(value ? 'v22.week' : 'v22.all')}
                </button>
              ))}
            </div>
            <label className="search-capsule">
              <WorkspaceIcon name="search" />
              <Input
                type="search"
                aria-label={t('v22.search')}
                placeholder={t('v22.search')}
                value={query}
                maxLength={200}
                onChange={event => setQuery(event.target.value)}
                className="search-capsule-input"
              />
            </label>
          </div>
        </div>
      )}
      {source.page.status === 'loading' ? (
        <p className="workspace-status" role="status">{t('catchLogs.loading')}</p>
      ) : source.page.status === 'error' ? (
        <div className="workspace-empty" role="alert">
          <p>{t('catchLogs.loadFailed')}</p>
          <Button variant="outline" onClick={source.refresh}>{t('catchLogs.retry')}</Button>
        </div>
      ) : !source.page.data?.items.length ? (
        <div className="workspace-empty">
          <p>{t(section === 'logs' && (search || week) ? 'v22.noMatches' : 'catchLogs.empty')}</p>
          {section === 'logs' && (query || week) ? (
            <Button variant="outline" onClick={() => { setQuery(''); setWeek(false); list.setOffset(0) }}>{t('v22.clear')}</Button>
          ) : (
            <Button disabled={submission.unresolved} onClick={() => setView({ mode: 'create' })}>{t('catchLogs.add')}</Button>
          )}
        </div>
      ) : (
        <div className={section === 'home' ? 'recent-list portrait-catch-strip' : 'catch-grid'}>
          {(['home', 'logs'].includes(section) ? source.page.data.items : []).map(card)}
        </div>
      )}
      {section === 'logs' && (
        <div className="pagination">
          <Button variant="outline" disabled={list.offset === 0 || list.page.status !== 'ready'} onClick={() => list.setOffset(Math.max(0, list.offset - list.pageSize))}>{t('catchLogs.previous')}</Button>
          <span>{t('catchLogs.page', { page: Math.floor(list.offset / list.pageSize) + 1 })}</span>
          <Button variant="outline" disabled={!list.page.data?.has_more || list.page.status !== 'ready'} onClick={() => list.setOffset(list.offset + list.pageSize)}>{t('catchLogs.next')}</Button>
        </div>
      )}
    </section>
    {submission.phase !== 'idle' && (
      <div className="submission-notice" role={submission.phase === 'failed' ? 'alert' : 'status'}>
        <span>{t(submission.phase === 'success' ? 'catchLogs.saved'
          : submission.phase === 'failed' ? 'catchLogs.uploadFailed'
          : submission.phase === 'sending' ? 'catchLogs.saving' : 'v22.waiting')}</span>
        {submission.unresolved && (
          <Button variant="outline" onClick={() => setView({ mode: 'waiting' })}>{t('v22.progress')}</Button>
        )}
        {submission.phase === 'success' && submission.logId && (
          <Button variant="outline" onClick={() => openDetail(submission.logId!)}>{t('v22.viewCatch')}</Button>
        )}
      </div>
    )}
    {modal && <WorkspaceDialog
      title={dialogTitle}
      variant="catch-detail"
      closeLabel={pickingLocation ? t('fishingMap.backToForm') : photoExpanded ? t(view.mode === 'detail' ? 'catchLogs.reading.backToDetails' : 'fishingMap.backToForm') : undefined}
      contentKey={view.mode === 'detail' ? view.id : view.mode === 'edit' ? 'edit' : 'create'}
      footer={showForm ? <div ref={setFormFooter} /> : record ? detailFooter : undefined}
      footerHidden={photoExpanded || pickingLocation}
      locked={busy || submission.phase === 'sending'}
      onClose={() => {
        if (pickingLocation) setPickingLocation(false)
        else if (photoExpanded) setPhotoExpanded(false)
        else setView({ mode: 'closed' })
      }}
    >
      {(view.mode === 'create' || view.mode === 'waiting') && submission.unresolved ? <div className="workspace-empty"><p role="status">{t(submission.phase === 'sending' ? 'catchLogs.saving' : 'v22.waiting')}</p>{submission.phase !== 'sending' && <Button variant="outline" onClick={() => setView({ mode: 'closed' })}>{t('v22.hide')}</Button>}</div>
        : view.mode === 'create' || view.mode === 'edit' ? <CatchLogForm
          key={view.mode === 'edit' ? view.record.id : `new-${submission.revision}`}
          apiBaseUrl={props.apiBaseUrl}
          onUnauthorized={props.onUnauthorized}
          record={view.mode === 'edit' ? view.record : undefined}
          busy={busy}
          error={error ? t(error) : null}
          onSubmit={save}
          footer={formFooter}
          photoExpanded={photoExpanded}
          onExpandPhoto={() => setPhotoExpanded(true)}
          onDeletePhoto={removePhoto}
          pickingLocation={pickingLocation}
          onPickingLocationChange={setPickingLocation}
          onCancel={() => {
            if (view.mode === 'edit') openDetail(view.record.id)
            else setView({ mode: 'closed' })
          }}
        />
        : record ? <CatchLogDetails
          key={record.id}
          record={record}
          apiBaseUrl={props.apiBaseUrl}
          onUnauthorized={props.onUnauthorized}
          onApplyPhotoTime={applyPhotoTime}
          onDeletePhoto={removePhoto}
          busy={busy || confirmDelete}
          photoExpanded={photoExpanded}
          onExpandPhoto={() => setPhotoExpanded(true)}
          onShowOnMap={recordLocation && props.onShowOnMap ? () => {
            props.onShowOnMap?.(record.id, recordLocation)
            setView({ mode: 'closed' })
          } : undefined}
        />
        : <div role="status"><p>{t(detail.status === 'error' ? detail.missing ? 'catchLogs.notFound' : 'catchLogs.loadFailed' : 'catchLogs.loading')}</p>{detail.status === 'error' && <Button variant="outline" onClick={retry}>{t('catchLogs.retry')}</Button>}</div>}
    </WorkspaceDialog>}
  </>
}
