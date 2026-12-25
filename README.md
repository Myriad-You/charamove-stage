<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/livliv-stage-wordmark-white.svg">
    <img alt="LivLiv Stage" src="media/livliv-stage-wordmark-2000.png" width="360">
  </picture>
</p>

<h3 align="center">Many AI characters. One stage.</h3>

<p align="center">
  They talk with each other, with your chat and with you. Stream it, record it, or step in and play one yourself.
</p>

<p align="center">
  <a href="https://livliv.ai/stage"><img src="media/button-try-en.svg" alt="Try it in your browser — no key" height="44"></a>
  <a href="https://github.com/livliv-dev/stage/releases/latest"><img src="media/button-download-en.svg" alt="Download for macOS / Windows" height="44"></a>
</p>

<p align="center">
  <a href="https://github.com/livliv-dev/stage/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/livliv-dev/stage?label=release&color=2f6fec"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-2f6fec"></a>
  <img alt="macOS, Windows and the web" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Web-555">
  <a href="https://discord.gg/ac5qF36T2H"><img alt="Discord" src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white"></a>
</p>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">中文</a> · <a href="README.ja.md">日本語</a></p>

<p align="center"><img src="media/demo.gif" alt="Ruri, Nana and Konatsu talking on one stage, with a speech bubble" width="720"></p>

## What are we making today?

Stage 1.0 starts from what you came to do. Pick a goal: its checklist shows only what it still needs, each item with a
**Test** button, and one button starts it.

| Goal | What happens |
|---|---|
| **I perform** | You play a character with your face and voice, with an AI partner if you like |
| **AI goes live** | Your AI character streams on its own and answers your Twitch or Bilibili chat |
| **Chat with a character** | Type or speak, and a character answers |
| **Make a video** | A few characters talk while Stage records it |

Not sure yet? **Watch a demo first**: free, with nothing to set up.

<p align="center"><img src="media/start-en.jpg" alt="Stage 1.0's start page: I perform, AI goes live, Chat with a character, Make a video, and a demo" width="720"></p>

## A closer look

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="media/talk.jpg" alt="Ruri, Nana and Konatsu on stage, two of them speaking in bubbles">
      <p><b>They talk to each other</b><br>Each has a persona and memories, looks at whoever it's talking to, and you can jump in any time.</p>
    </td>
    <td width="50%" valign="top">
      <img src="media/crowd.jpg" alt="Fifteen characters on one stage, one of them speaking">
      <p><b>Up to 30 on one stage</b><br>15 in the browser. <b>Arrange characters</b> lines them up in one click, in any canvas shape.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="media/characters.jpg" alt="Add a character: import buttons and the featured characters">
      <p><b>Bring your own</b><br>24 featured characters, or your own VRM, PNGTuber, <code>.livliv</code> or Charamove figure. SillyTavern and AIRI character cards become personas. Drop any of them onto the stage.</p>
    </td>
    <td width="50%" valign="top">
      <img src="media/record-916.jpg" alt="A 9:16 stage of three with the Record panel open: 1080 × 1920, 30 fps, MP4">
      <p><b>Record 16:9 or 9:16</b><br>An MP4 straight from the stage, or the stage alone in OBS, background and all or just the characters.</p>
    </td>
  </tr>
</table>

## Everything in it

- **Any AI.** Your own key (OpenAI, Alibaba Cloud Bailian, DeepSeek, Kimi, Zhipu, SiliconFlow, OpenRouter or any
  OpenAI-compatible service), a [local model](#local-models-no-key) with no key, or your livliv.ai account.
  [Project AIRI](https://github.com/moeru-ai/airi) gives a one-on-one chat its memory.
- **Voices.** OpenAI, Alibaba Cloud Bailian, SiliconFlow, Aniwaffle, Kokoro, or [Voicebox](https://voicebox.sh) for free voices on your
  computer (desktop app). Push to talk, and realtime voice calls.
- **Live.** Twitch chat, Bilibili chat (desktop app; by itself or through
  [blivechat](https://github.com/xfgryujk/blivechat)), OBS output (the desktop app can set OBS up and switch its
  scenes), face tracking with your camera, a gamepad, games and the Neuro SDK, and a friend on stage with you. **AI goes live** rides out network blips and busy services.
- **On-stream overlays.** Chat, gift alerts (with a picture each for small gifts, big ones and
  memberships), a goal bar, a countdown, a clock, a schedule and a song list, drawn on the stage, so OBS and your recordings
  show them too. Seven looks, or describe one and your own model makes it; it can draw a background or a sticker as well.
  Or say in one line what your stream is, and get a whole set: pick one of three backdrops, and six scenes are made
  to match — chat, a game, starting soon, a break, the end and a cover. Everything in them is a piece of its own — the
  window, the bed, the frame round the game — so drag it, resize it or take it out. While you are on air a scalloped curtain in the
  set's colours goes by between them, and any scene can be saved as a picture. In the desktop app the game scene is see-through where
  the game goes: put the game's capture under Stage's in OBS and size it to the frame, wherever you put that (take the frame out and the wall behind it covers the game: take that out too); on the web it is a green screen. Pictures need an OpenAI,
  OpenRouter, Zhipu or Alibaba Cloud Bailian key as your text model
  (on livliv.ai/stage, OpenAI or OpenRouter);
  with a model that can't leave the background out (Zhipu's, Bailian's 3.0) the room is one whole picture and a set has no
  stickers or gift pictures, and with Zhipu it isn't drawn after the backdrop you pick.
- **Make.** 16:9, 9:16, 1:1 and 4:3; speech bubbles and captions, text and images; templates; projects you save and open
  again.
- **In four languages:** English, 简体中文, 繁體中文 and 日本語.

Questions, and how Stage differs from other AI VTuber projects: [FAQ](docs/faq.md).

## Download

| | |
|---|---|
| **macOS** · Apple silicon and Intel | [Download 1.0](https://github.com/livliv-dev/stage/releases/latest), or in Terminal: `curl -fsSL https://livliv.ai/stage/install.sh \| bash` |
| **Windows** · x64 | [Download 1.0](https://github.com/livliv-dev/stage/releases/latest) |
| **Web** · nothing to install, fewer features | [livliv.ai/stage](https://livliv.ai/stage) |

Also: a [backup download](https://downloads.livliv.ai/stage/index.html), and [running it from source](#develop).

<details>
<summary><b>Opening it the first time</b> (the desktop app isn't signed yet)</summary>

- **macOS**: right-click the app and choose **Open**. On macOS 15 or later, try to open it once, then go to
  **System Settings → Privacy & Security** and click **Open Anyway**. The one-line install above skips this step.
- **Windows**: if the browser holds the download back, choose **Keep**. When SmartScreen says "Windows protected your
  PC", click **More info → Run anyway**. If Smart App Control blocks it with no such button, use
  [livliv.ai/stage](https://livliv.ai/stage), or turn Smart App Control off in
  **Windows Security → App & browser control → Smart App Control settings**.

</details>

## First steps

1. Open Stage and pick a goal. Its checklist shows what's still missing.
2. The demo is free and needs no setup: **Watch a demo first**.
3. For voices, add a key with voices (OpenAI, Qwen and more) in **Settings → Connect**, or use
   [Voicebox](https://voicebox.sh) for free voices on your computer (desktop app).

## Local models, no key

In the desktop app, a model on your own computer works with no key. Install [Ollama](https://ollama.com), get a model
(`ollama pull qwen3`), then in **Settings → Connect → Text model** choose **Ollama**, pick the model and **Save**.
[LM Studio](https://lmstudio.ai) works too: start its local server, choose **Other**, and enter `http://localhost:1234/v1`
and the model's name. Add [Voicebox](https://voicebox.sh) for the voices, and nothing in the conversation leaves your
computer. More, with Kokoro voices and the browser: [docs/local-models.md](docs/local-models.md).

## Privacy

- **Keys**: the desktop app keeps them, and your livliv.ai sign-in, encrypted by the system (Keychain on macOS, DPAPI
  on Windows). In a browser they stay in that browser's storage for the site. Each key goes only to its own provider.
- **Bilibili sign-in** (desktop app, only if you read a Bilibili room): you scan a QR code, so Stage never sees your
  password. It is kept encrypted the same way, used only to read chat and sent only to bilibili.com.
- **Your conversation** goes to the provider you chose (your own, or livliv.ai if you turn it on): the persona, chat
  and memories behind each line, push-to-talk audio, realtime-call audio, and any window you let a character see.
- **Drawing a background or sticker** sends your description to the provider that draws it and, with “Match the
  characters' drawing style” on, a picture of your own characters on the stage; never a friend's from a collab.
- **A whole set from one line** sends that line to your text model, and the pictures it describes to the provider that
  draws them, with the backdrop you picked, so the rest match it.
- **Face tracking** runs on your computer.
- **No telemetry**: Stage collects no usage data.
- **Update check**: once a day the desktop app asks GitHub for the latest release (`releases/latest` of this repo),
  with no identifiers, and only shows a link when a newer one is out. Turn it off in Settings → General → About.

## Project LivLiv

We want the art of creating characters to belong to everyone.

We're open-sourcing our AI tools for character creation, [the player and its playback protocol](https://github.com/livliv-dev/player),
and [a stage where your characters can meet an audience](https://github.com/livliv-dev/stage).

Come say hello on [Discord](https://discord.gg/ac5qF36T2H) and follow us on [X (Twitter)](https://x.com/livliv_ai).

## Develop

Node.js 22.18 or later.

```sh
git clone https://github.com/livliv-dev/stage
cd stage
npm --prefix stage ci && npm --prefix stage run dev            # the web app at http://127.0.0.1:5222
npm --prefix desktop ci && npm --prefix desktop run stage:dev  # the desktop app (stage:mac, stage:win build installers)
```

Tests: `npm --prefix stage run check && npm --prefix stage test`, `npm --prefix desktop test`, `npm --prefix collab test`;
the browser checks are the `test:*` scripts in [stage/package.json](stage/package.json), and GitHub Actions runs all of
these on every pull request, with the Windows installer installed and started on a clean Windows.

| Topic | Read |
|---|---|
| AI chat and memory | [docs/ai-conversations.md](docs/ai-conversations.md) (Chinese) |
| Realtime voice | [docs/realtime-voice.md](docs/realtime-voice.md) (Chinese) |
| Built-in AIRI | [docs/airi.md](docs/airi.md) (Chinese) |
| The Neuro SDK bridge | [neuro/README.md](neuro/README.md) |
| The local control API | [docs/stage-api.md](docs/stage-api.md) (Chinese) |
| A friend on stage | [collab/README.md](collab/README.md) (Chinese) |

Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

## License

Stage's code is under the [Apache License 2.0](LICENSE). The bundled [AIRI core](vendor/airi-core/LICENSE) and its
[dependencies](vendor/airi-core/DEPENDENCY-NOTICES.txt) carry their own licenses. The featured characters have
[their own licence](stage/public/characters/LICENSE.md). You may keep the LivLiv name and logo in your own versions,
as long as they don't claim to be the official one: [TRADEMARKS.md](TRADEMARKS.md).
