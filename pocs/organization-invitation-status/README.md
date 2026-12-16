# 組織設定 POC

1. 在 repo 根目錄執行 pnpm install --frozen-lockfile。
2. 以 VITE_USE_PREVIEW_MOCK=true 執行 pnpm dev。PowerShell 可先執行 $env:VITE_USE_PREVIEW_MOCK = 'true'。
3. 開啟 /admin/pocs/organization-invitation-status/index.html，預設本機 port 為 5173。

- 組織狀態與 Owner 邀請狀態各有一欄。點組織名稱可在該列下方查看成員與邀請。
- 搜尋「島嶼」、owner@island.example 或 owner@morning.example，分別查看組織名稱、成員 Email 和受邀 Email 的比對結果。
- 展開晨光學習社，點「模擬晨光 Owner 接受邀請」。受邀者會出現在組織成員，已接受的邀請會從列表與計數移除。重新載入可重設示範。
- 原型以記憶體內的合成資料模擬操作。此分支使用現有逐組織 API 支援 Email 搜尋。尚未衡量大量組織的搜尋效能或驗證正式環境資料。
