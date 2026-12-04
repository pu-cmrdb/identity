# Identity

行雲者研發基地身份認證與存取管理系統（IAM）。處理帳號登入、OAuth2 授權與 Passkey 驗證。

## 技術棧

- 框架：[Next.js](https://nextjs.org/) 16（App Router）
- 語言：TypeScript 7
- 認證：[Better Auth](https://www.better-auth.com/)（含 Passkey、OAuth Provider、稽核日誌）
- API：[tRPC](https://trpc.io/) v11 + TanStack Query
- 資料庫：SQLite（[libsql](https://github.com/tursodatabase/libsql)）+ [Drizzle ORM](https://orm.drizzle.team/)
- UI：Tailwind CSS v4、Radix UI、shadcn/ui
- 執行環境：[Bun](https://bun.sh/)

## 本機開發

### 需求

- [Bun](https://bun.sh/)（使用專案指定的 Bun 版本）
- Docker（只在要測試郵件時需要；也可以使用其他 SMTP 伺服器）

### 1. 安裝套件並建立設定檔

```bash
bun install
cp .env.example .env
```

在 `.env` 設定 `BETTER_AUTH_SECRET`。可用以下指令產生隨機金鑰，再將輸出貼入 `.env`：

```bash
openssl rand -base64 32
```

### 2. 啟動本機郵件收件匣（建議）

開發環境可用 Mailpit 接收測試郵件，不需要真實郵件帳號或 SMTP 憑證：

```bash
docker run --rm --name identity-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
```

`.env.example` 的 SMTP 設定已指向 `localhost:1025`。在瀏覽器開啟 [http://localhost:8025](http://localhost:8025) 查看 OTP 驗證碼及新裝置登入通知。若不啟動 Mailpit，伺服器仍可啟動，但觸發寄信功能時會因 SMTP 無法連線而失敗。

### 3. 初始化資料庫

```bash
bun run drizzle:migrate
bun run db:seed
```

### 4. 啟動並使用

```bash
bun dev
```

開啟 [http://localhost:3000](http://localhost:3000)。登入頁可使用管理員帳號及密碼登入；OTP 郵件會出現在 Mailpit。若需要重新建立本機資料庫，先停止開發伺服器，再刪除 `data/db.sqlite` 並重新執行遷移及 seed。

### 常用開發指令

```bash
bun run check            # Biome + TypeScript 型別檢查
bun run typegen          # 產生 Next.js PageProps、LayoutProps 等型別
bun run drizzle:studio   # 開啟 Drizzle Studio
```

## 開發

```bash
bun run dev              # 啟動開發伺服器（Turbopack，port 3000）
bun run check            # ESLint + TypeScript 型別檢查
bun run typegen          # 產生 Next.js PageProps、LayoutProps 等型別
bun run drizzle:studio   # 開啟 Drizzle Studio
```

## 建置

```bash
bun run build   # 正式環境建置
bun run start   # 啟動正式伺服器
```

`bun run start` 會透過啟動器執行 `.next/standalone/server.js`，並將相對的 SQLite
路徑解析到專案根目錄的 `data` 資料夾，因此不會因 standalone runtime 改變工作目錄
而建立 `.next/standalone/data/db.sqlite` 空資料庫。

## 正式環境部署（Docker）

### 首次部署

```bash
git clone https://github.com/pu-cmrdb/identity.git && cd identity

# 設定環境變數
cp .env.example .env
# 填入所有值（DATABASE_URL 預設已正確，無需修改）

# 在主機上執行資料庫遷移
bun install
bunx drizzle-kit migrate

# 啟動容器
docker compose up -d --build
```

容器內的資料庫路徑固定為 `/app/data/db.sqlite`，並透過 `./data:/app/data` 持久化。

### 後續更新

```bash
git pull

# 若有 schema 異動，先執行遷移
bun install
bunx drizzle-kit migrate

docker compose up -d --build
```

### 常用指令

```bash
docker compose logs -f identity   # 查看 logs
docker compose restart identity   # 重啟（不重新建置）
docker compose down               # 停止
```

## OAuth 客戶端與服務 API

登入後，每位使用者都可在「應用程式」建立 OAuth 客戶端。Public 客戶端適合手機或純瀏覽器應用程式，使用授權碼與 S256 PKCE，沒有 Secret 或服務 Token。Confidential 客戶端的 Secret 只在建立或輪替時顯示一次，必須存放於後端；同一客戶端可使用授權碼登入與 `client_credentials` 呼叫 API。所有客戶端的登入權限預設為 `openid profile email`，可在詳細資料頁另外啟用 `offline_access`。

Confidential 客戶端建立時尚無服務權限或資源連結。擁有者可在詳細資料頁選擇 `users:read`，管理員還可選擇 IAM 管理權限。服務權限與登入權限分開設定；Public 客戶端無法啟用服務權限。API 管理操作仍須檢查當前管理員身分。

後端取得服務 Token 時，向 `/api/auth/oauth2/token` 發送 `grant_type=client_credentials`、`scope=users:read` 及 `resource=https://app.cmrdb.cs.pu.edu.tw`，並使用 HTTP Basic 傳送 Client ID 與 Secret。請在 Token 到期前重新取得，不要將 Secret 或 Token 放入前端。省略 `resource` 會得到無法用於 `/api/users` 的不透明 Token。

`GET /api/users` 僅接受有 `users:read`、正確 audience 與服務用途標記的 JWT。回應只含使用者的 ID、名稱、顯示名稱、使用者名稱與頭像。`cursor` 是從 0 開始的資料偏移量，`limit` 預設 10、最大 100；`meta.nextCursor` 為下一頁偏移量，為 `null` 時表示已到最後一頁。

## 授權

本專案為行雲者研發基地團隊內部私有專案，未經授權不得對外散布或使用。

## 貢獻

詳見 [CONTRIBUTING.md](./CONTRIBUTING.md)。
