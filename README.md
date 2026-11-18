# PLaMo 3 Translate (local) for expanded reasoning

DSH の「思考（reasoning）」を展開したときのテキストを、**このマシン上で動く PLaMo 3 Translate** で翻訳する
バンドルです。テキストは端末外に出ません。

- 推論サーバ: `F:\llm_servers`（OpenAI 互換 `/v1`、vLLM + `pfnet/plamo-3-translate-0.8b-W4A16`）
- バンドル: このリポジトリ（`@local/dsh-plamo-cot-translation`）

元にしているのは DSH `0.2.2-rc.3` の `@deepseek-ai/dsh-experimental-cot-translation-bundle` と
その 2 依存パッケージです。元の 4 プロバイダ（google / bing / deepseek-account / deepseek-official）は
PLaMo 1 本に整理し、推論サーバへ PFML3 プロンプトで直接投げる実装に置き換えています。

## 構成

```
.
├─ cordis.patch.yml          # plamo-translator / plamo-cot-translation の 2 row
├─ src/
│  ├─ translator/            # Host: ctx.plamoTranslator サービス（plamo プロバイダ）
│  │  ├─ index.ts            #   設定・ルーティング・Session 永続化の入口
│  │  ├─ endpoint.ts         #   接続先検証（Host 設定と設定画面で共有）
│  │  ├─ plamo.ts            #   PFML3 組み立て・/v1/completions・応答検証
│  │  ├─ languages.ts        #   BCP 47 → PLaMo の言語コード
│  │  ├─ storage.ts          #   Session への耐久記録とキャッシュ（upstream 由来）
│  │  └─ error.ts, types.ts
│  ├─ cot.ts                 # Host: ctx.plamoCotTranslation（ブラウザ向け Remote）
│  ├─ client/                # ブラウザ: 推論本文の翻訳トグルと設定画面
│  │  ├─ settings.ts         #   設定画面の下書き・保存・リセット
│  │  └─ TranslationSettings.tsx
│  └─ typert/                # 生成物（下記「Typert 生成物」）
├─ test/logic.test.mjs       # PFML3・言語コード・終端トークン・接続先のテスト
└─ scripts/build.mjs         # lib/ と test-build/ を生成
```

## 前提

推論サーバが起動していること。

```powershell
wsl -d Ubuntu -- bash /mnt/f/llm_servers/scripts/start.ps1   # 起動と疎通待ち
wsl -d Ubuntu -- bash /mnt/f/llm_servers/scripts/health.sh   # 翻訳までの確認
```

サーバが落ちていると翻訳は失敗し、原文がそのまま表示されます（他のプロバイダへ自動で逃げません）。

## 設定

設定は GUI の「プラグイン」→「PLaMo 3 Translate (ローカル)」のページで行います。変更はプロファイルの
`cordis.patch.yml` に保存され、再起動なしで次のリクエストから反映されます。

| 項目 | 既定 | 意味 |
|---|---|---|
| エンドポイント | `http://127.0.0.1:8000/v1` | OpenAI 互換の base URL |
| モデル名 | `plamo-3-translate` | `--served-model-name` と一致させる |
| BOS トークンを付与する | `true` | vLLM は `true`、llama.cpp など BOS 自動付与のサーバは `false` |
| 翻訳先の言語 | `auto` | `auto` は UI の言語。`ja` などの固定も可 |

変更した項目は「上書き済み」になり、「デフォルトに戻す」でバンドル既定値に戻せます。ホーム側の
`cordis.patch.yml` が同じキーを固定していると保存できないため、その指定は外してください。

接続の微調整（タイムアウト、最大出力トークン、リクエスト文字数など）は `cordis.patch.yml` の `plamo-translator` 行で
指定します。

| キー | 既定 | 意味 |
|---|---|---|
| `provider` | `plamo` | 翻訳プロバイダ（`plamo` のみ） |
| `plamoTimeoutMs` | `30000` | 1 段落の上限 |
| `plamoMaxOutputTokens` | `2048` | `max_tokens` |
| `probeTimeoutMs` | `2000` | 起動確認（`/models`）の上限 |
| `maxTextChars` | `4000` | 1 リクエストの最大 UTF-16 文字数（段落分割の境界） |

## ビルドとテスト

```powershell
npm install --legacy-peer-deps
npm run build     # lib/ と test-build/ を生成
npm test          # 翻訳ロジックとクライアント（翻訳 UI・設定画面）の配線
```

`npm test` は 5 種類（計 26 件）を確認します。
- `test/logic.test.mjs` — PFML3 の組み立て、BCP 47 の正規化、終端トークンの除去、接続先の検証
- `test/request.test.mjs` — 失敗時の分類（空応答・上限到達・HTTP エラー・応答サイズ・到達不能）と、
  到達不能でも別プロバイダへ流れないこと
- `test/client-mount.test.mjs` — ビルド済み `lib/client.js` を DSH のクライアントモジュールローダー
  形式（`window.__ModuleLoader__.load`）で読み込み、Remote のマウント、
  `conversation.chat.reasoning.body` と `plugins.bundle.config` への登録が成立すること
- `test/client-render.test.mjs` — jsdom 上で実コンポーネントを描画し、完了した段落が
  順に翻訳要求され、訳文が DOM に反映されること
- `test/client-settings.test.mjs` — jsdom 上で設定画面を描画し、下書きの保存・不正な接続先の拒否・
  上書きのリセットが成立すること

稼働中のサーバに対して、**この実装が組み立てた PFML3 をそのまま投げる**確認は次で行えます。

```powershell
node scripts/live-check.mjs   # en→ja / ja→en / en→zh-CN / en-US→ja-JP の 4 例
```

`lib/` は生成物です。`src/` を変えたら `npm run build` を実行してください。

## Typert 生成物

`src/typert/*.js` は DSH の Typert ジェネレーターが生成した成果物を、このフォークの単一プロバイダに
合わせて書き換えたものです（`scripts/migrate-typert.mjs`、冪等）。DSH を更新して新しい生成物を取り込む
ときは、`src/typert/` を差し替えてから `node scripts/migrate-typert.mjs` を実行します。

## 既知の制約

- 翻訳は段落単位・逐次です（元実装と同じ）。長い推論では上から順に訳されます。
- コードブロックを含む段落もそのまま翻訳対象になります。
- ビルトインの `@deepseek-ai/dsh-experimental-cot-translation-bundle` と同時に有効にできます。
  推論本文の翻訳 UI は 1 つだけなので、両方有効なときはこのバンドルの UI が優先されます。
  ビルトイン側の UI を使う場合はこのバンドルを無効にしてください。
- ライセンス: バンドル本体は MIT（upstream 由来）。モデル重みは同梱せず、PLaMo Community License に
  従って `F:\llm_servers` 側で取得します。商用利用の条件は同ライセンスを確認してください。
