import { getJson, patchJson } from '../../api/http.ts'

import type { CurrentUser } from './userTypes.ts'

// 讀取目前 Bearer token 所代表的 FishSniper 使用者資料。
export async function fetchCurrentUser(apiBaseUrl: string): Promise<CurrentUser> {
  return getJson<CurrentUser>({
    apiBaseUrl,
    path: '/api/v1/me',
  })
}

// 更新目前登入使用者的顯示名稱並回傳最新使用者資料。
export async function updateCurrentUserDisplayName(
  apiBaseUrl: string,
  displayName: string,
): Promise<CurrentUser> {
  return patchJson<CurrentUser>({
    apiBaseUrl,
    path: '/api/v1/me',
    body: { display_name: displayName },
  })
}
