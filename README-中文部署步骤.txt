Agnes Netlify API 中继部署包

一、上传到 GitHub
1. 将本文件夹中的 netlify.toml、netlify 文件夹、public 文件夹和本 README 上传到仓库根目录。
2. 保留目录结构：
   netlify.toml
   public/index.html
   netlify/functions/health.mjs
   netlify/functions/relay.mjs
3. 删除旧 Render 版本的 package.json 和 server.js。

二、部署到 Netlify
1. 从 Git 导入仓库。
2. Build command 留空。
3. Publish directory 填 public。
4. 部署后，在站点环境变量中添加 RELAY_SECRET，值为至少 32 个字符的随机字符串。
5. 保存后重新部署。
6. 打开 https://你的站点域名/health，确认 ok 为 true 且 secretConfigured 为 true。

三、调用方式
POST https://你的站点域名/v1/images/generations
请求头：
  x-relay-secret: 与 Netlify 环境变量 RELAY_SECRET 完全相同
  x-agnes-api-key: Agnes API Key
Content-Type: application/json

限制说明
- 本中继函数最多等待上游 55 秒。
- 请求体限制约 4.5 MiB；大参考图可能无法使用。
- Netlify 免费计划、验证要求和额度以账号实际显示为准；不保证平台不会要求额外验证。
- 此中继不能保证绕过 Agnes 上游自身的 Cloudflare 1015 限流。
