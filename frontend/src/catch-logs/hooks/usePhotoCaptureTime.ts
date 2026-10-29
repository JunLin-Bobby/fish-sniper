import { useEffect, useState } from 'react'
import { readPhotoCaptureTime, type PhotoCaptureTime } from '../lib/photoCaptureTime.ts'

type CaptureState = { file: File | undefined; status: PhotoCaptureTime['status'] | 'idle' | 'reading'; capturedAt: string | null }

// 只追蹤第一張原檔，隔離換圖／卸載後的晚到結果，不讓 metadata 失敗阻擋儲存。
export function usePhotoCaptureTime(file: File | undefined): CaptureState {
  const [state, setState] = useState<CaptureState>({ file: undefined, status: 'idle', capturedAt: null })

  // 本機 metadata 最多等待五秒；失敗不猜時間，也不讓稍後結果覆蓋使用者操作。
  useEffect(() => {
    if (!file) return
    let active = true
    const timeout = setTimeout(() => {
      active = false
      setState({ file, status: 'unavailable', capturedAt: null })
    }, 5_000)
    void readPhotoCaptureTime(file).then((result) => {
      if (!active) return
      clearTimeout(timeout)
      setState({ file, ...result })
    })
    return () => { active = false; clearTimeout(timeout) }
  }, [file])

  if (!file) return { file: undefined, status: 'idle', capturedAt: null }
  return state.file === file ? state : { file, status: 'reading', capturedAt: null }
}
