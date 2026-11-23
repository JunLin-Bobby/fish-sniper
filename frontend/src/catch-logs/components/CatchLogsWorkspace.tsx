import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError, NetworkRequestError, RequestTimeoutError } from '../../api/http.ts'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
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

  // 相同卡片模型供首頁與完整列表使用。
  function card(record: CatchLog) {
    return <button className="catch-card" key={record.id} onClick={() => openDetail(record.id)}>
      <CatchThumbnail key={`${record.id}-${revision}`} apiBaseUrl={props.apiBaseUrl} id={record.id} onUnauthorized={props.onUnauthorized} />
      <div className="catch-copy"><h3>{fishSpeciesName(record.species, i18n.language, t('fishSpecies.unspecified'))}</h3><time dateTime={record.caught_at}>{formatCaughtAt(record.caught_at, i18n.language)}</time><div className="catch-meta"><span>{record.fishing_method ? t(`catchLogs.methods.${record.fishing_method}`) : '—'}</span><strong>{record.length_cm ?? '—'} <small>cm</small></strong></div></div>
    </button>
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
        <button type="button" className="fs-button" disabled={busy} onClick={reloadDetail}>{t('catchLogs.reading.reload')}</button>
      </div>}
      {record && (confirmDelete ? (
        <>
          <p>{t('catchLogs.deleteConfirm')}</p>
          <div className="catch-detail-footer-actions">
            <button
              type="button" ref={cancelDelete} className="fs-button" disabled={busy}
              onClick={() => { setConfirmDelete(false); setError(null); requestAnimationFrame(() => deleteButton.current?.focus()) }}
            >
              {t('catchLogs.cancel')}
            </button>
            <button type="button" className="fs-button catch-detail-danger" disabled={busy} onClick={() => void remove()}>
              {t(busy ? 'catchLogs.deleting' : 'catchLogs.confirmDelete')}
            </button>
          </div>
        </>
      ) : (
        <div className="catch-detail-footer-actions">
          <button
            type="button" ref={deleteButton} className="fs-button catch-detail-danger" disabled={busy}
            onClick={() => { setError(null); setConfirmDelete(true) }}
          >
            {t('catchLogs.delete')}
          </button>
          <button
            type="button" className="fs-button green" disabled={busy}
            onClick={() => { setError(null); setView({ mode: 'edit', record }) }}
          >
            {t('catchLogs.edit')}
          </button>
        </div>
      ))}
    </div>
  )
  return <>
    <section className={section === 'home' ? 'fs-panel recent-catches' : 'catch-workspace'} hidden={!['home', 'logs'].includes(section)}>
      <div className="section-heading">{section === 'home' ? <h2>{t('v22.recent')}</h2> : <><h1>{t('v22.nav.logs')}</h1><small>{t('v22.private')}</small></>}{section === 'home' && <a href="#logs">{t('v22.allLogs')} →</a>}</div>
      {section === 'logs' && <div className="catch-toolbar"><div className="filter-buttons">{[false, true].map(value => <button className="fs-button" key={String(value)} aria-pressed={week === value} onClick={() => { setWeek(value); setRange(recentCatchRange()); list.setOffset(0) }}>{t(value ? 'v22.week' : 'v22.all')}</button>)}</div><input type="search" aria-label={t('v22.search')} placeholder={t('v22.search')} value={query} maxLength={200} onChange={event => setQuery(event.target.value)} /></div>}
      {source.page.status === 'loading' ? <p role="status">{t('catchLogs.loading')}</p> : source.page.status === 'error' ? <div role="alert"><p>{t('catchLogs.loadFailed')}</p><button className="fs-button" onClick={source.refresh}>{t('catchLogs.retry')}</button></div> : !source.page.data?.items.length ? <div className="workspace-empty"><p>{t(section === 'logs' && (search || week) ? 'v22.noMatches' : 'catchLogs.empty')}</p>{section === 'logs' && (query || week) ? <button className="fs-button" onClick={() => { setQuery(''); setWeek(false); list.setOffset(0) }}>{t('v22.clear')}</button> : <button className="fs-button primary" disabled={submission.unresolved} onClick={() => setView({ mode: 'create' })}>{t('catchLogs.add')}</button>}</div> : <div className={section === 'home' ? 'recent-list' : 'catch-grid'}>{(['home', 'logs'].includes(section) ? source.page.data.items : []).map(card)}</div>}
      {section === 'logs' && <div className="pagination"><button className="fs-button" disabled={list.offset === 0 || list.page.status !== 'ready'} onClick={() => list.setOffset(Math.max(0, list.offset - list.pageSize))}>{t('catchLogs.previous')}</button><span>{t('catchLogs.page', { page: Math.floor(list.offset / list.pageSize) + 1 })}</span><button className="fs-button" disabled={!list.page.data?.has_more || list.page.status !== 'ready'} onClick={() => list.setOffset(list.offset + list.pageSize)}>{t('catchLogs.next')}</button></div>}
    </section>
    {submission.phase !== 'idle' && (
      <div className="submission-notice" role={submission.phase === 'failed' ? 'alert' : 'status'}>
        <span>{t(submission.phase === 'success' ? 'catchLogs.saved'
          : submission.phase === 'failed' ? 'catchLogs.uploadFailed'
          : submission.phase === 'sending' ? 'catchLogs.saving' : 'v22.waiting')}</span>
        {submission.unresolved && (
          <button className="fs-button" onClick={() => setView({ mode: 'waiting' })}>{t('v22.progress')}</button>
        )}
        {submission.phase === 'success' && submission.logId && (
          <button className="fs-button" onClick={() => openDetail(submission.logId!)}>{t('v22.viewCatch')}</button>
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
      {(view.mode === 'create' || view.mode === 'waiting') && submission.unresolved ? <div className="workspace-empty"><p role="status">{t(submission.phase === 'sending' ? 'catchLogs.saving' : 'v22.waiting')}</p>{submission.phase !== 'sending' && <button className="fs-button" onClick={() => setView({ mode: 'closed' })}>{t('v22.hide')}</button>}</div>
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
        : <div role="status"><p>{t(detail.status === 'error' ? detail.missing ? 'catchLogs.notFound' : 'catchLogs.loadFailed' : 'catchLogs.loading')}</p>{detail.status === 'error' && <button className="fs-button" onClick={retry}>{t('catchLogs.retry')}</button>}</div>}
    </WorkspaceDialog>}
  </>
}
