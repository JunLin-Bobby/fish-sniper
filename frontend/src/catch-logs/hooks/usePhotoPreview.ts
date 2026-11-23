import { useEffect, useState } from 'react'
import { createLocalPhotoPreview } from '../lib/photoPreview.ts'

type PreviewState = { file: File | undefined; status: 'preparing' | 'ready' | 'error'; url: string | null }

// 預覽與上傳各自獨立；換圖／卸載時取消工作及釋放 URL，不顯示舊照片的晚到結果。
export function usePhotoPreview(file: File | undefined): PreviewState {
  const [state, setState] = useState<PreviewState>({ file, status: 'preparing', url: null })

  // 只持有當前顯示 URL，原始 File 仍由表單交給既有上傳 API。
  useEffect(() => {
    if (!file) return
    const controller = new AbortController()
    let url: string | null = null
    void createLocalPhotoPreview(file, controller.signal).then((value) => {
      if (controller.signal.aborted) { URL.revokeObjectURL(value); return }
      url = value
      setState({ file, status: 'ready', url })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ file, status: 'error', url: null })
    })
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [file])

  return state.file === file ? state : { file, status: 'preparing', url: null }
}
