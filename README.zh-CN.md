<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/livliv-stage-wordmark-white.svg">
    <img alt="LivLiv Stage" src="media/livliv-stage-wordmark-2000.png" width="360">
  </picture>
</p>

<h3 align="center">很多 AI 角色，同一个舞台。</h3>

<p align="center">
  它们互相聊天，也和弹幕、和你聊。可以直播、录成视频，也可以亲自上台演一个。
</p>

<p align="center">
  <a href="https://livliv.ai/stage"><img src="media/button-try-zh.svg" alt="浏览器直接试，不用 key" height="44"></a>
  <a href="https://github.com/livliv-dev/stage/releases/latest"><img src="media/button-download-zh.svg" alt="下载桌面版（macOS / Windows）" height="44"></a>
</p>

<p align="center">
  <a href="https://github.com/livliv-dev/stage/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/livliv-dev/stage?label=release&color=2f6fec"></a>
  <a href="LICENSE"><img alt="许可：Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-2f6fec"></a>
  <img alt="macOS、Windows 和网页" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Web-555">
  <a href="https://discord.gg/ac5qF36T2H"><img alt="Discord" src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>中文</b> · <a href="README.ja.md">日本語</a></p>

<p align="center"><img src="media/demo.gif" alt="Ruri、Nana 和 Konatsu 在同一个舞台上聊天，带对话气泡" width="720"></p>

## 今天做什么

Stage 1.0 从「你来做什么」开始。选一个目标：准备清单只列它还缺的东西，每一项都有 **测试** 按钮，最后一个按钮开始。

| 目标 | 会发生什么 |
|---|---|
| **我来演** | 用你的脸和声音演一个角色，想要的话再加一个 AI 搭档 |
| **AI 来开播** | AI 角色自己开播，回应 Twitch 或 B站弹幕 |
| **和角色聊天** | 打字或说话，角色来回答 |
| **做一段视频** | 让几个角色聊一段，Stage 同时录下来 |

还没想好？点 **先看一段演示**：免费，什么都不用设置。

<p align="center"><img src="media/start-zh.jpg" alt="Stage 1.0 的开始页：我来演、AI 来开播、和角色聊天、做一段视频，还有一段演示" width="720"></p>

## 看看里面

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="media/talk.jpg" alt="Ruri、Nana 和 Konatsu 同台，其中两位正在用气泡说话">
      <p><b>角色之间会聊天</b><br>每个角色有自己的人设和记忆，说话时看着对方，你随时可以插话。</p>
    </td>
    <td width="50%" valign="top">
      <img src="media/crowd.jpg" alt="一张舞台上 15 个角色，其中一位正在说话">
      <p><b>一张舞台最多 30 个角色</b><br>浏览器里 15 个。点 <b>自动排好角色</b> 一下就排整齐，什么画面比例都行。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="media/characters.jpg" alt="添加角色：导入按钮和精选角色">
      <p><b>放上你自己的角色</b><br>自带 24 个精选角色，也可以导入你的 VRM、PNGTuber 或 <code>.livliv</code>。SillyTavern 和 AIRI 的角色卡会变成人设。直接拖到舞台上就行。</p>
    </td>
    <td width="50%" valign="top">
      <img src="media/record-916.jpg" alt="9:16 的三人舞台，录制面板打开：1080 × 1920、30 fps、MP4">
      <p><b>录 16:9 或 9:16</b><br>直接从舞台录成 MP4；也可以把舞台单独输出到 OBS，带背景，或者只要角色。</p>
    </td>
  </tr>
</table>

## 都能做什么

- **任何 AI。** 用你自己的密钥（OpenAI、阿里云百炼、DeepSeek、Kimi、智谱、硅基流动、OpenRouter，或任何兼容 OpenAI 的服务），
  不需要密钥的[本机模型](#不用密钥的本机模型)，或者 livliv.ai 帐号。一对一聊天由 [Project AIRI](https://github.com/moeru-ai/airi) 提供记忆。
- **声音。** OpenAI、阿里云百炼、硅基流动、Aniwaffle、Kokoro，或者用 [Voicebox](https://voicebox.sh) 在你的电脑上免费发声（桌面版）。
  支持按住说话和实时通话。
- **直播。** Twitch 弹幕、B站弹幕（桌面版，可以直接读，也可以由 [blivechat](https://github.com/xfgryujk/blivechat) 转来）、输出到 OBS（桌面版能替你设好 OBS，并一起切换场景）、用摄像头面捕、手柄、游戏连接和 Neuro SDK，还能请朋友一起上台。
  **AI 来开播** 遇到网络抖动或服务繁忙不会马上停。
- **直播素材。** 弹幕框、礼物提醒（小礼物、大礼物、上舰可以各配一张图）、目标条、倒计时、时钟、日程表、歌单，直接画在舞台上，OBS 和录像里都有。自带七套样式，也可以说一句想要的风格，
  让你自己的模型生成；还能画背景和贴纸。说一句这场直播是什么样的，还能生成一整套：三张画面挑一张，再配好聊天、游戏、马上开播、休息、下播和封面六个镜头。
  里面的东西都是一件件分开的，窗户、床、游戏外面那圈框都能自己拖、改大小或删掉。
  播出时在它们之间切换，会有一道配色一样的花边幕布扫过；任何镜头都能存成图片，封面可以直接拿去用。
  桌面版的游戏镜头里放游戏的地方是透明的，在 OBS 里把游戏的采集放在 Stage 的下面，再缩放到框里，框挪到哪里就从哪里透出来（要是删掉框，后面的墙会把游戏挡住，墙也要一起删）；网页版那里是绿幕。
  画图要用 OpenAI、OpenRouter、智谱或阿里云百炼的密钥做文字模型（livliv.ai/stage 上只能用 OpenAI 或 OpenRouter）；模型画不了透明底时（智谱的、百炼的 3.0），房间是一整张背景，也没有贴纸和礼物图；智谱还不能照着选中的画面画。
- **制作。** 16:9、9:16、1:1、4:3；对话气泡和字幕，文字和图片；模板；项目可以保存、再打开。
- **四种语言：** English、简体中文、繁體中文、日本語。

常见问题，以及 Stage 和其他 AI 虚拟主播项目有什么不同：[常见问题](docs/faq.zh-CN.md)。

## 下载

| | |
|---|---|
| **macOS** · Apple 芯片和 Intel | [下载 1.0](https://github.com/livliv-dev/stage/releases/latest)，或在「终端」里：`curl -fsSL https://livliv.ai/stage/install.sh \| bash` |
| **Windows** · x64 | [下载 1.0](https://github.com/livliv-dev/stage/releases/latest) |
| **网页版** · 不用安装，功能少一些 | [livliv.ai/stage](https://livliv.ai/stage) |

另有[备用下载](https://downloads.livliv.ai/stage/index.html)，也可以[从源码运行](#开发)。

<details>
<summary><b>第一次打开</b>（桌面版暂时还没有签名）</summary>

- **macOS**：右键点按应用，选「打开」。macOS 15 及以上：先打开一次，再到「系统设置 → 隐私与安全性」点「仍要打开」。
  用上面那行命令安装，就不用这一步。
- **Windows**：浏览器拦下载时，选「保留」。SmartScreen 提示「Windows 已保护你的电脑」时，点「更多信息 → 仍要运行」。
  如果「智能应用控制」直接拦下、没有这个按钮，可以先用 [livliv.ai/stage](https://livliv.ai/stage)，
  或者在「Windows 安全中心 → 应用和浏览器控制 → 智能应用控制设置」里把它关掉。

</details>

## 上手三步

1. 打开 Stage，选一个目标。它的准备清单会告诉你还缺什么。
2. 演示免费，不用任何设置：点「先看一段演示」。
3. 想让角色出声：在「设置 → 连接」里填一个带声音的密钥（OpenAI、通义千问等），或者用 [Voicebox](https://voicebox.sh)，
   在你的电脑上免费发声（桌面版）。

## 不用密钥的本机模型

桌面版可以用你电脑上的模型，不需要任何密钥。装好 [Ollama](https://ollama.com)，下载一个模型（`ollama pull qwen3`），
然后在「设置 → 连接 → 文字模型」里选「Ollama」，挑好模型，点「保存」。[LM Studio](https://lmstudio.ai) 也可以：
打开它的本地服务器，选「其他」，填上接口地址 `http://localhost:1234/v1` 和模型名。声音再用 [Voicebox](https://voicebox.sh)，
对话就完全不会离开你的电脑。Kokoro 声音、浏览器里怎么用，见 [docs/local-models.zh-CN.md](docs/local-models.zh-CN.md)。

## 隐私

- **密钥**：桌面版把密钥和 livliv.ai 登录用系统加密保存（macOS 钥匙串、Windows DPAPI）；网页版存在浏览器里这个网站的存储中。
  每个密钥只发给它自己的服务商。
- **B站登录**（桌面版，读 B站直播间时才需要）：用手机扫码，Stage 不经手密码。登录同样加密保存，只用来读弹幕，只发给 bilibili.com。
- **对话内容**发给你选的服务商（你自己的，或你打开的 livliv.ai）：每句台词用到的人设、聊天和记忆，按住说话的录音，
  实时通话的声音，以及你让角色看的窗口。
- **画背景和贴纸**时，你写的描述发给画图的服务商；开着「照着台上角色的画风」时，台上你自己角色的画面也一起发，联机朋友的角色不发。
- **一句话生成整套**时，这句话发给文字模型，它写出的画面描述发给画图的服务商；你选中的那张画面也会发过去，好让其余几张照着画。
- **面捕**在你的电脑上完成。
- **没有遥测**：Stage 不收集使用数据。
- **检查更新**：桌面版每天向 GitHub 查一次本仓库的最新版本（`releases/latest`），不带任何标识，有新版本时只显示一个链接。
  可在 设置 → 通用 → 关于 里关掉。

## Project LivLiv

我们希望，创造角色这件事能属于每一个人。

我们正在开源 AI 角色创作工具链、[播放器与播放协议](https://github.com/livliv-dev/player)，还有[一方舞台，让你创作的角色与大家见面](https://github.com/livliv-dev/stage)。

欢迎来 [Discord](https://discord.gg/ac5qF36T2H) 聊聊角色创作，也可以在 [X（Twitter）](https://x.com/livliv_ai) 上关注我们。

## 开发

需要 Node.js 22.18 或更新版本。

```sh
git clone https://github.com/livliv-dev/stage
cd stage
npm --prefix stage ci && npm --prefix stage run dev            # 网页版，http://127.0.0.1:5222
npm --prefix desktop ci && npm --prefix desktop run stage:dev  # 桌面版（stage:mac、stage:win 打安装包）
```

测试：`npm --prefix stage run check && npm --prefix stage test`、`npm --prefix desktop test`、`npm --prefix collab test`；
浏览器测试是 [stage/package.json](stage/package.json) 里的 `test:*` 脚本。每个 PR 都会在 GitHub Actions 上跑这些测试，
Windows 安装包还会在一台干净的 Windows 上装好、打开一遍。

| 主题 | 文档 |
|---|---|
| AI 聊天和记忆 | [docs/ai-conversations.md](docs/ai-conversations.md) |
| 实时通话 | [docs/realtime-voice.md](docs/realtime-voice.md) |
| 内置 AIRI | [docs/airi.md](docs/airi.md) |
| Neuro SDK 桥接 | [neuro/README.md](neuro/README.md) |
| 本机控制接口 | [docs/stage-api.md](docs/stage-api.md) |
| 请朋友上台（联播） | [collab/README.md](collab/README.md) |

欢迎贡献：[CONTRIBUTING.md](CONTRIBUTING.md)。安全问题：[SECURITY.md](SECURITY.md)。

## 许可

代码采用 [Apache License 2.0](LICENSE)。内置的 [AIRI 核心](vendor/airi-core/LICENSE)和它的[依赖](vendor/airi-core/DEPENDENCY-NOTICES.txt)有各自的许可。
精选角色有[自己的许可](stage/public/characters/LICENSE.md)。
你的版本可以继续用 LivLiv 的名字和标志，只要不自称官方版本，见 [TRADEMARKS.md](TRADEMARKS.md)。
