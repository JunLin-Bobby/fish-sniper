import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// 水域資料尚未串接；攝影僅作示意，輪播提供按鈕與鍵盤替代手勢。
export function WaterPreview() {
  const { t } = useTranslation()
  const strip = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState({ overflow: false, start: true, end: true })
  useEffect(() => {
    const node = strip.current!
    // 視窗與內容寬度變動後更新兩端按鈕狀態。
    function update() { setBounds({ overflow: node.scrollWidth > node.clientWidth + 2, start: node.scrollLeft < 2, end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 2 }) }
    update()
    const observer = new ResizeObserver(update); observer.observe(node)
    node.addEventListener('scroll', update)
    return () => { observer.disconnect(); node.removeEventListener('scroll', update) }
  }, [])
  // 減少動態時使用立即捲動。
  function scroll(direction: number) { strip.current?.scrollBy({ left: direction * 284, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }
  return <section className="home-waters"><div className="section-heading"><h2>{t('v22.waters')}</h2><div className="water-actions"><a href="#map">{t('v22.nav.map')} →</a>{bounds.overflow && <><button className="fs-button" disabled={bounds.start} aria-label={t('catchLogs.previous')} onClick={() => scroll(-1)}>←</button><button className="fs-button" disabled={bounds.end} aria-label={t('catchLogs.next')} onClick={() => scroll(1)}>→</button></>}</div></div><div className="water-strip" ref={strip} tabIndex={0} aria-label={t('v22.waters')}>{['lake', 'creek', 'pond'].map(name => <article className="water-preview fs-panel" key={name}><img src={`/images/v22/${name}.webp`} alt="" width="64" height="76" /><div><h3>{t('v22.nav.map')}</h3><p>{t('v22.preview')}</p><small>{t('v22.samplePhoto')}</small></div></article>)}</div></section>
}
