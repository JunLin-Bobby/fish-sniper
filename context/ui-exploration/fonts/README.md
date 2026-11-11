# 探索稿共用字型

2026-11-03，依兩張手機 App 截圖調整 v1–v3 的字感。
截圖只能作為視覺參考，未判定對方 App 的實際字型名稱。

## 目前搭配

- 中文：[源泉圓體 GenSen Rounded TW](https://github.com/ButTaiwan/gensen-font)，Regular／Bold。
- 英文：[Nunito Sans](https://github.com/google/fonts/tree/main/ofl/nunitosans)，使用可變字重。
- 標題採較飽滿字重，縮短過大的字距；主要手機正文調至 14px、表單輸入維持 16px。
- 三版共用 [typography.css](../typography.css)。v2 標題也改為圓順無襯線，v3 保留像素圖像與點陣背景。

## 資源與授權

`faces.css` 內嵌 WOFF2，直接開啟 HTML 也能載入；字型合計約 389 KiB，CSS 約 519 KiB。
保留目前三版使用的字元及常用標點。使用者另外輸入的字若不在字集中，瀏覽器會使用系統備援字型。
字型仍以 SIL OFL 1.1 授權散布，原授權見 [GenSen](OFL-GenSen.txt) 與 [Nunito Sans](OFL-NunitoSans.txt)。

本次來源檔案：

- [GenSen Rounded TW Regular](https://github.com/ButTaiwan/gensen-font/blob/master/otf/TW/GenSenRounded2TW-R.otf)
- [GenSen Rounded TW Bold](https://github.com/ButTaiwan/gensen-font/blob/master/otf/TW/GenSenRounded2TW-B.otf)
- [Nunito Sans Variable](https://github.com/google/fonts/blob/main/ofl/nunitosans/NunitoSans%5BYTLC%2Copsz%2Cwdth%2Cwght%5D.ttf)

下載後分別命名為 `gensen-regular.otf`、`gensen-bold.otf`、`nunito-sans.ttf`，放在暫存資料夾即可重建：

```sh
uv run --no-project --with fonttools --with brotli python context/ui-exploration/fonts/build-webfonts.py /tmp/fishsniper-font-source
```

修改草稿文字而增加字元時，重新產生 `faces.css`。工具不加入正式專案的依賴。

## 本次驗證

- Chrome 直接開啟 HTML，三版的 Regular、Bold 及英文可變字型皆成功載入。
- 瀏覽器實際繪製的中文為源泉圓體，英文為 Nunito Sans；可見文字沒有殘留舊襯線／等寬字體。
- 三版 × 五個工作區 × 中英文 × 320／390／1440px，再加三版表單，共檢視 93 個畫面狀態，無整頁橫向溢出或執行錯誤。
- 人工檢視手機中英文與桌面截圖。未以實機 Safari 或螢幕閱讀器驗證。
