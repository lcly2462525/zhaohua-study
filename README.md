# 朝花夕拾 · 夜读

数理金融与软件工程的课程复习工作台。总览、思维导图与原创算例公开；真实课件、逐句课堂文字和详细笔记在登录后阅读。保留夜读原有的书架、列表、数学排版和课程切换。

## 访问

[免登录体验课程导入](https://lcly2462525.github.io/zhaohua-study/#mount?demo=1) · [我的课程](https://lcly2462525.github.io/zhaohua-study/#mount)

选择「允许并选课」，导入西方艺术史或城市写作，即可核对大纲、浏览导图、练习并安排复习。演示使用虚构身份和原创教材，不连接学校系统。也可以手动创建课程，添加自己的 PDF、Markdown、TXT 或网页链接。

自己添加的课程、文件副本与练习记录保存在当前浏览器，清除站点数据会移除记录。访客与已登录账号的记录分开。真实 Canvas 导入只在已配置授权的本机模式下提供。

- [数理金融总览](https://lcly2462525.github.io/zhaohua-study/#finance/overview)
- [课程首页](https://lcly2462525.github.io/zhaohua-study/#finance/home)
- [登录个人书库](https://lcly2462525.github.io/zhaohua-study/#account/login)

## 个人书库

账号服务与文件位于个人 Cloudflare 账号，网页位于 GitHub Pages。已迁移的账号沿用原密码。登录表单支持浏览器密码管理器自动填写，可选择保持登录七天；修改密码会退出其他设备。恢复密码使用账号恢复码，恢复后旧码失效。旧账号可在登录后生成恢复码。

注册账号不会自动获得他人的归档权限。原始文件、完整笔记、密码、会话和密钥均不放进公开 GitHub 仓库。当前课程归档为迁移时的快照，网站本身不会自动同步新的 Canvas 资料。

## 运行和发布

使用 Node.js 22 或更新版本，依次运行 `npm ci`、`npm test` 和 `npm run build`。GitHub Pages 使用 `main` 分支中的 `docs/`。修改服务地址时编辑 `src/data/library-service.json`，并在后端的 `ALLOWED_ORIGINS` 中显式配置网页来源。

后端位于 `cloudflare/worker.js`，D1 保存账号、会话与密码恢复记录。课程文件使用 Workers Static Assets 的私有绑定，`run_worker_first` 必须为 `true`，每个文件请求均先验证登录及书库权限。没有公开文件目录或阅读码。测试包含直接访问资产路径被拒绝、账号隔离、文件完整性、退出登录、改密与恢复码失效。

本机迁移脚本 `cloudflare/prepare-library.py` 读取已有课程归档并生成忽略提交的 `cloudflare/.private/objects`；其中 `_library.json` 与哈希命名的文件随 Worker 原子发布。发布前核对每个文件的 SHA-256，运行测试，再使用 `wrangler deploy --config cloudflare/wrangler.jsonc`。秘密值通过 Wrangler secrets 配置，不写入配置文件。完整资料只部署到本人 Cloudflare，不能复制到 `public/` 或 `docs/`。
