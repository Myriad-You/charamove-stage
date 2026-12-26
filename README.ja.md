<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/livliv-stage-wordmark-white.svg">
    <img alt="LivLiv Stage" src="media/livliv-stage-wordmark-2000.png" width="360">
  </picture>
</p>

<h3 align="center">たくさんの AI キャラクター、ひとつのステージ。</h3>

<p align="center">
  キャラクター同士で、配信のコメントと、そしてあなたと会話します。配信も録画もでき、自分で演じることもできます。
</p>

<p align="center">
  <a href="https://livliv.ai/stage"><img src="media/button-try-ja.svg" alt="ブラウザですぐ試す（キー不要）" height="44"></a>
  <a href="https://github.com/livliv-dev/stage/releases/latest"><img src="media/button-download-ja.svg" alt="デスクトップ版をダウンロード" height="44"></a>
</p>

<p align="center">
  <a href="https://github.com/livliv-dev/stage/releases/latest"><img alt="最新リリース" src="https://img.shields.io/github/v/release/livliv-dev/stage?label=release&color=2f6fec"></a>
  <a href="LICENSE"><img alt="ライセンス：Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-2f6fec"></a>
  <img alt="macOS、Windows、Web" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Web-555">
  <a href="https://discord.gg/ac5qF36T2H"><img alt="Discord" src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white"></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="README.zh-CN.md">中文</a> · <b>日本語</b></p>

<p align="center"><img src="media/demo.gif" alt="Ruri、Nana、Konatsu がひとつのステージで会話する様子（吹き出し付き）" width="720"></p>

## 今日は何をする？

Stage 1.0 は「何をしたいか」から始まります。やりたいことを選ぶと、準備リストにはまだ足りないものだけが並び、
それぞれに **テスト** ボタンがあります。最後はボタンひとつで開始です。

| やりたいこと | どうなるか |
|---|---|
| **自分で演じる** | 顔と声でキャラクターを演じます。AI パートナーも加えられます |
| **AI が配信** | AI キャラクターが自分で配信し、Twitch や bilibili のコメントに応えます |
| **キャラクターと話す** | 入力か声で話しかけると、キャラクターが答えます |
| **動画を作る** | 何人かのキャラクターが話すあいだ、Stage が録画します |

迷ったら **まずデモを見る**：無料で、設定もいりません。

<p align="center"><img src="media/start-ja.jpg" alt="Stage 1.0 のスタート画面：自分で演じる、AI が配信、キャラクターと話す、動画を作る、そしてデモ" width="720"></p>

## もっと見る

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="media/talk.jpg" alt="Ruri、Nana、Konatsu がステージに並び、2 人が吹き出しで話している">
      <p><b>キャラクター同士で話す</b><br>それぞれにキャラクター設定と記憶があり、話す相手のほうを向きます。あなたもいつでも割り込めます。</p>
    </td>
    <td width="50%" valign="top">
      <img src="media/crowd.jpg" alt="ひとつのステージに 15 人、そのうち 1 人が話している">
      <p><b>ひとつのステージに最大 30 人</b><br>ブラウザでは 15 人。<b>キャラクターを自動配置</b> でワンクリックで並びます。どの画面比率でも。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="media/characters.jpg" alt="キャラクターを追加：インポートのボタンと厳選キャラクター">
      <p><b>自分のキャラクターも</b><br>厳選キャラクター 24 人のほか、自分の VRM、PNGTuber、<code>.livliv</code> も使えます。SillyTavern と AIRI のキャラクターカードはキャラクター設定になります。ステージにドロップするだけです。</p>
    </td>
    <td width="50%" valign="top">
      <img src="media/record-916.jpg" alt="9:16 のステージに 3 人、録画パネルを開いたところ：1080 × 1920、30 fps、MP4">
      <p><b>16:9 でも 9:16 でも録画</b><br>ステージからそのまま MP4 に。OBS にはステージだけを出力できます。背景ごとでも、キャラクターだけでも。</p>
    </td>
  </tr>
</table>

## できること

- **どの AI でも。** 自分の API キー（OpenAI、Alibaba Cloud Model Studio、DeepSeek、Kimi、Zhipu、SiliconFlow、OpenRouter、
  または OpenAI 互換のサービス）、キー不要の[ローカルモデル](#キー不要のローカルモデル)、または livliv.ai アカウント。
  1 対 1 の会話では [Project AIRI](https://github.com/moeru-ai/airi) が記憶を受け持ちます。
- **声。** OpenAI、Alibaba Cloud Model Studio、SiliconFlow、Aniwaffle、Kokoro、または [Voicebox](https://voicebox.sh)
  でこのコンピューター上の無料の声（デスクトップ版）。押して話す、リアルタイム通話にも対応。
- **配信。** Twitch のコメント、bilibili のコメント（デスクトップ版。直接、または [blivechat](https://github.com/xfgryujk/blivechat) 経由）、OBS 出力（デスクトップ版は OBS の設定とシーン切り替えも）、カメラでのフェイストラッキング、ゲームパッド、ゲーム接続と Neuro SDK、
  友だちと一緒にステージへ。**AI が配信** は、ネットワークの瞬断やサービスの混雑ですぐには止まりません。
- **配信素材。** コメント欄、ギフト通知（小さなギフト・大きなギフト・メンバー加入ごとに画像を付けられます）、目標バー、カウントダウン、時計、配信予定、セットリストをステージに直接表示。OBS にも録画にも映ります。
  スタイルは 7 種類。好みを言葉で伝えれば自分のモデルが作り、背景やステッカーも描けます。配信をひとことで伝えれば一式も作れます：
  背景 3 枚から 1 枚選ぶと、それに合わせて雑談・ゲーム・まもなく開始・休憩・終了・カバーの 6 シーンができます。
  窓もベッドもゲームの枠も 1 つずつ別の部品なので、自由に動かしたり、大きさを変えたり、消したりできます。
  配信中にシーンを切り替えると、同じ配色のフリルの幕が横切ります。どのシーンも画像として保存でき、カバーはそのまま使えます。
  デスクトップ版のゲームシーンはゲームを映す部分が透明なので、OBS でゲームのキャプチャを Stage の下に置き、枠に合わせて大きさを調整します（枠はどこに動かしてもかまいません。枠を消すと後ろの壁がゲームを隠すので、壁も一緒に消してください）。Web 版ではそこがグリーンバックになります。
  画像を描くには、テキストモデルに OpenAI、OpenRouter、Zhipu、Alibaba Cloud Bailian のいずれかのキーが必要です（livliv.ai/stage では OpenAI か OpenRouter）。背景を透明にできないモデル（Zhipu のもの、Bailian の 3.0）では部屋が 1 枚の背景になり、ステッカーとギフト画像もありません。Zhipu は選んだ背景に合わせて描くこともできません。
- **制作。** 16:9、9:16、1:1、4:3。吹き出しと字幕、テキストと画像。テンプレート。プロジェクトの保存と再読み込み。
- **4 言語：** English、简体中文、繁體中文、日本語。

よくある質問と、ほかの AI VTuber プロジェクトとの違い：[よくある質問](docs/faq.ja.md)。

## ダウンロード

| | |
|---|---|
| **macOS** · Apple シリコンと Intel | [1.0 をダウンロード](https://github.com/livliv-dev/stage/releases/latest)、またはターミナルで：`curl -fsSL https://livliv.ai/stage/install.sh \| bash` |
| **Windows** · x64 | [1.0 をダウンロード](https://github.com/livliv-dev/stage/releases/latest) |
| **Web** · インストール不要、機能は少なめ | [livliv.ai/stage](https://livliv.ai/stage) |

[予備のダウンロード](https://downloads.livliv.ai/stage/index.html)もあります。[ソースから動かす](#開発)こともできます。

<details>
<summary><b>初めて開くとき</b>（デスクトップ版はまだ署名していません）</summary>

- **macOS**：アプリを右クリックして「開く」を選びます。macOS 15 以降は、
  一度開こうとしてから「システム設定 → プライバシーとセキュリティ」で「このまま開く」をクリックします。
  上の 1 行でインストールすれば、この手順はいりません。
- **Windows**：ブラウザがダウンロードを止めたら「保存」を選びます。SmartScreen の「Windows によって PC が保護されました」が出たら、
  「詳細情報 → 実行」をクリックします。スマート アプリ コントロールにブロックされてこのボタンがない場合は、
  [livliv.ai/stage](https://livliv.ai/stage) を使うか、「Windows セキュリティ → アプリとブラウザー コントロール →
  スマート アプリ コントロールの設定」でオフにしてください。

</details>

## はじめの 3 ステップ

1. Stage を開いて、やりたいことを選びます。準備リストに、足りないものが表示されます。
2. デモは無料で、設定もいりません：「まずデモを見る」。
3. 声を出すには、「設定 → 接続」で声のあるサービスのキー（OpenAI、Qwen など）を入れるか、
   [Voicebox](https://voicebox.sh) でこのコンピューター上の無料の声を使います（デスクトップ版）。

## キー不要のローカルモデル

デスクトップ版は、自分のコンピューター上のモデルでも動きます。API キーはいりません。
[Ollama](https://ollama.com) を入れてモデルを取得し（`ollama pull qwen3`）、「設定 → 接続 → テキストモデル」で「Ollama」を選び、モデルを選んで「保存」します。
[LM Studio](https://lmstudio.ai) も使えます：ローカルサーバーを起動し、「その他」を選んで、APIエンドポイント
`http://localhost:1234/v1` とモデル名を入力します。声も [Voicebox](https://voicebox.sh) にすれば、会話はこのコンピューターの外に出ません。
Kokoro の声やブラウザでの使い方は [docs/local-models.ja.md](docs/local-models.ja.md) へ。

## プライバシー

- **キー**：デスクトップ版は、キーと livliv.ai のログインをシステムの暗号化（macOS のキーチェーン、Windows の DPAPI）で保存します。
  ブラウザでは、そのサイト用のブラウザのストレージに保存されます。キーはそれぞれのサービスにだけ送られます。
- **bilibili のログイン**（デスクトップ版、bilibili のルームを読むときだけ）：QR コードをスキャンするので、Stage がパスワードを扱うことはありません。同じく暗号化して保存し、コメントを読むためだけに使い、bilibili.com にだけ送ります。
- **会話の内容**は、選んだサービス（自分のサービス、またはオンにした livliv.ai）に送られます：各セリフのためのキャラクター設定・会話・記憶、
  押して話す音声、リアルタイム通話の音声、キャラクターに見せたウィンドウ。
- **背景やステッカーを描く**ときは、書いた説明が描画サービスに送られます。「ステージのキャラの画風に合わせる」がオンなら、ステージにいる
  自分のキャラの画像も送られます。コラボ相手のキャラは送りません。
- **ひとことでセット一式**を作るときは、そのひとことがテキストモデルに、モデルが書いた画像の説明が描画サービスに送られます。
  選んだ背景も一緒に送られ、残りの画像はそれに合わせて描かれます。
- **フェイストラッキング**はこのコンピューターの中で処理します。
- **テレメトリーなし**：Stage は利用データを集めません。
- **アップデートの確認**：デスクトップ版は 1 日 1 回、GitHub にこのリポジトリの最新リリース（`releases/latest`）を問い合わせます。
  識別情報は送らず、新しい版があるときにリンクを表示するだけです。設定 → 一般 → 概要 でオフにできます。

## Project LivLiv

誰もが、思い描いたキャラクターをかたちにできるように。それが私たちの願いです。

AI を使ったキャラクター制作のツール群、[プレイヤーとその再生プロトコル](https://github.com/livliv-dev/player)、そして[キャラクターをお披露目できる舞台](https://github.com/livliv-dev/stage)をオープンソース化しています。

ぜひ [Discord](https://discord.gg/ac5qF36T2H) に遊びに来てください。[X（Twitter）](https://x.com/livliv_ai) でも LivLiv をフォローしてもらえたらうれしいです。

## 開発

Node.js 22.18 以降が必要です。

```sh
git clone https://github.com/livliv-dev/stage
cd stage
npm --prefix stage ci && npm --prefix stage run dev            # Web 版、http://127.0.0.1:5222
npm --prefix desktop ci && npm --prefix desktop run stage:dev  # デスクトップ版（stage:mac と stage:win でインストーラーを作成）
```

テスト：`npm --prefix stage run check && npm --prefix stage test`、`npm --prefix desktop test`、`npm --prefix collab test`。
ブラウザのテストは [stage/package.json](stage/package.json) の `test:*` スクリプトです。プルリクエストごとに GitHub Actions がこれらを実行し、
Windows のインストーラーもまっさらな Windows にインストールして起動します。

| トピック | ドキュメント |
|---|---|
| AI チャットと記憶 | [docs/ai-conversations.md](docs/ai-conversations.md)（中国語） |
| リアルタイム通話 | [docs/realtime-voice.md](docs/realtime-voice.md)（中国語） |
| 内蔵の AIRI | [docs/airi.md](docs/airi.md)（中国語） |
| Neuro SDK ブリッジ | [neuro/README.md](neuro/README.md) |
| ローカル制御 API | [docs/stage-api.md](docs/stage-api.md)（中国語） |
| フレンドコラボ | [collab/README.md](collab/README.md)（中国語） |

コントリビュートは [CONTRIBUTING.md](CONTRIBUTING.md)、セキュリティの報告は [SECURITY.md](SECURITY.md) へ。

## ライセンス

コードは [Apache License 2.0](LICENSE) で公開しています。同梱の [AIRI コア](vendor/airi-core/LICENSE)と[その依存パッケージ](vendor/airi-core/DEPENDENCY-NOTICES.txt)には、
それぞれのライセンスがあります。厳選キャラクターには[独自のライセンス](stage/public/characters/LICENSE.md)があります。
LivLiv の名前とロゴは、公式版を名乗らない限り、あなたのバージョンでもそのまま使えます：[TRADEMARKS.md](TRADEMARKS.md)。
