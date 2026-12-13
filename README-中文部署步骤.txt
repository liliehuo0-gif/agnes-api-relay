Agnes API 中继（Render 免费 Web Service）

文件：
- server.js
- package.json

安全说明：
- 本服务只允许访问固定的 https://apihub.agnes-ai.com/v1/images/generations，不接受任意目标 URL，不是开放代理。
- 所有转发请求必须带 x-relay-secret；Agnes Key 只在请求运行期间经过中继内存，不写入日志或磁盘。
- 请勿将 RELAY_SECRET 或 Agnes API Key 发布到公开仓库、聊天群或截图。

Render 设置：
- New > Web Service，连接放有这两个文件的 GitHub 仓库。
- Runtime / Language: Node
- Build Command: npm install
- Start Command: npm start
- Instance Type: Free
- Region: Singapore（如可选；否则选离 Japan 最近的可选区域）
- Environment: 添加 RELAY_SECRET，值为你自己生成的随机字符串，至少 32 个字符。

部署后检查：
打开 https://你的服务名.onrender.com/health
应看到 JSON 中 ok=true、service=agnes-image-api-relay、secretConfigured=true。

然后在 Cloudflare Pages 项目 a2020231058 的 Production Variables and Secrets 添加：
- AGNES_RELAY_URL（Text）：https://你的服务名.onrender.com（不要在末尾加 /）
- AGNES_RELAY_SECRET（Secret）：与 Render 的 RELAY_SECRET 完全相同
保留现有 DB 绑定和 ADMIN_PASSWORD、AUTH_SECRET、ENCRYPTION_KEY。
最后部署改造后的 Agnes Image Studio 完整 ZIP。
