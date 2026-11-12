// 以當地日曆日計算篩選邊界，夏令時間不以固定 24 小時推算。
export function recentCatchRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return { caught_from: start.toISOString(), caught_before: end.toISOString() }
}

