# 朝花夕拾 · 夜读

数理金融与软件工程的课程复习工作台。总览、思维导图与原创算例公开；真实课件、逐句课堂文字和详细笔记在登录后阅读。保留夜读原有的书架、列表、数学排版和课程切换。

## 访问

[免登录体验课程导入](https://lcly2462525.github.io/zhaohua-study/#mount?demo=1) · [我的课程](https://lcly2462525.github.io/zhaohua-study/#mount)

选择「允许并选课」，导入西方艺术史或城市写作，即可核对大纲、浏览导图、练习并安排复习。演示使用虚构身份和原创教材，不连接学校系统。也可以手动创建课程，添加自己的 PDF、Markdown、TXT 或网页链接。

自己添加的课程、文件副本与练习记录保存在当前浏览器，清除站点数据会移除记录。访客与已登录账号的记录分开。[从 Canvas 导入](https://lcly2462525.github.io/zhaohua-study/#mount?canvas=1) 对访客开放。也可在已配置授权的本机模式直连 Canvas 目录。

## 从交大 Canvas 带入自己的资料

- 偶尔使用可在课程「文件」中勾选下载，多选时按住 ⌘（Windows 用 Ctrl），直接把 ZIP 或单个原件拖进导入页。浏览器在本机解包，无需上传。
- 桌面 Chrome 用户也可以下载[夜读扩展](https://lcly2462525.github.io/zhaohua-study/assets/night-canvas.zip)，解压后在 `chrome://extensions` 打开开发者模式，加载含 manifest.json 的目录。扩展未上架，可在 [canvas-extension](./canvas-extension) 核查源码。刷新已登录的交大 Canvas 课程文件页，勾选能下载的文件，点「导入夜读」并确认发送。请保留原标签页。新标签页中核对目录后保存。
- 扩展无需夜读绑定 jAccount。只对当前勾选的文件发起下载，利用浏览器现有 Canvas 登录状态，不读取或导出 Cookie。通过扩展中转到同一浏览器内新开的夜读公开站标签页。只在公开站的本机存储中保留确认导入的资料，不能跨设备同步。遇到过期、跨域下载限制或文件夹时请使用 ZIP。
- 支持 PDF 原排版、TXT、Markdown，DOCX 和 PPTX 可取回原件。每份最多 25 MB，每批最多 100 MB，扩展限 100 份，普通 ZIP 限 300 份可用资料。需要索引 Office 内容时请另存为 PDF 后导入。

- [数理金融总览](https://lcly2462525.github.io/zhaohua-study/#finance/overview)
- [课程首页](https://lcly2462525.github.io/zhaohua-study/#finance/home)
- [登录个人书库](https://lcly2462525.github.io/zhaohua-study/#account/login)

## 从课堂实录收录文字

进入[课堂文字导入](https://lcly2462525.github.io/zhaohua-study/#mount?captions=1)，也可以从「我的课程」选择「导入课堂文字」。

1. 桌面 Chrome 加载 1.1 版夜读扩展后，从交大 Canvas 的「课堂视频新版」打开一节课。点「课堂文字 → 夜读」和「收录本节」，核对课程、日期、段数与时间范围。可以用「切换节次」继续收录同一课程，单批最多 30 节。切换时请留在同一页，刷新会清空暂存。
2. 点击「送到夜读」，在新标签页选择新建或追加课程。可按日期整组选取，或逐节勾选。核对后保存到当前浏览器。
3. 已有 Course Buddy 归档时，可以直接选该课程的 transcripts 文件夹、TXT 或 ZIP。只导入形如 `[00:01:23] 课堂原文` 的时间稿。重复内容按文件哈希跳过，同名新版分开存放。

课堂实录的语音面板给出合并段，粒度可能比逐句归档粗。扩展只读取当前语音面板，不下载视频，不转录音频，不访问平台令牌。首尾时间是各段起点，无法据此保证整节完整。阅读器支持全文查找、按五或十分钟跳转，遇到同一天多节合稿中时间回到开头，会为各段单独列出时间轴。导入保留转录原文，不会自动生成经过核对的详细笔记。

## 个人书库

账号服务与文件位于个人 Cloudflare 账号，网页位于 GitHub Pages。已迁移的账号沿用原密码。登录表单支持浏览器密码管理器自动填写，可选择保持登录七天；修改密码会退出其他设备。恢复密码使用账号恢复码，恢复后旧码失效。旧账号可在登录后生成恢复码。

注册账号不会自动获得他人的归档权限。原始文件、完整笔记、密码、会话和密钥均不放进公开 GitHub 仓库。当前课程归档为迁移时的快照，网站本身不会自动同步新的 Canvas 资料。

## 运行和发布

使用 Node.js 22 或更新版本，依次运行 `npm ci`、`npm test` 和 `npm run build`。GitHub Pages 使用 `main` 分支中的 `docs/`。修改服务地址时编辑 `src/data/library-service.json`，并在后端的 `ALLOWED_ORIGINS` 中显式配置网页来源。

后端位于 `cloudflare/worker.js`，D1 保存账号、会话与密码恢复记录。课程文件使用 Workers Static Assets 的私有绑定，`run_worker_first` 必须为 `true`，每个文件请求均先验证登录及书库权限。没有公开文件目录或阅读码。测试包含直接访问资产路径被拒绝、账号隔离、文件完整性、退出登录、改密与恢复码失效。

本机迁移脚本 `cloudflare/prepare-library.py` 读取已有课程归档并生成忽略提交的 `cloudflare/.private/objects`；其中 `_library.json` 与哈希命名的文件随 Worker 原子发布。发布前核对每个文件的 SHA-256，运行测试，再使用 `wrangler deploy --config cloudflare/wrangler.jsonc`。秘密值通过 Wrangler secrets 配置，不写入配置文件。完整资料只部署到本人 Cloudflare，不能复制到 `public/` 或 `docs/`。
