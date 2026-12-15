# PLaMo 3 Translate (local) for expanded reasoning

[![CI](https://github.com/minetake01/dsh-plamo-cot-translation/actions/workflows/ci.yml/badge.svg)](https://github.com/minetake01/dsh-plamo-cot-translation/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/minetake01/dsh-plamo-cot-translation)](https://github.com/minetake01/dsh-plamo-cot-translation/releases)
[![License: MIT](https://img.shields.io/github/license/minetake01/dsh-plamo-cot-translation)](LICENSE)

DSH の「思考（reasoning）」を展開したときのテキストを、**このマシン上で動く PLaMo 3 Translate** で翻訳する
バンドルです。テキストは端末外に出ません。

元にしているのは DSH `0.3.0-rc.2` の `@deepseek-ai/dsh-experimental-cot-translation-bundle` と
その 2 依存パッケージです。元の 4 プロバイダ（google / bing / deepseek-account / deepseek-official）は
PLaMo 1 本に整理し、推論サーバへ PFML3 プロンプトで直接投げる実装に置き換えています。

## 構成

```
.
├─ .github/workflows/       # CI（build + test）とリリース（tag → GitHub Release）
├─ cordis.patch.yml         # plamo-translator / plamo-cot-translation の 2 row
├─ src/
│  ├─ translator/           # Host: ctx.plamoTranslator サービス（plamo プロバイダ）
│  │  ├─ index.ts           #   設定・ルーティング・Session 永続化の入口
│  │  ├─ limiter.ts         #   同時翻訳数の上限（並列リクエストの入場制御）
│  │  ├─ endpoint.ts        #   接続先検証（Host 設定と設定画面で共有）
│  │  ├─ plamo.ts           #   PFML3 組み立て・/v1/completions・応答検証
│  │  ├─ languages.ts       #   BCP 47 → PLaMo の言語コード
│  │  ├─ storage.ts         #   Session への耐久記録とキャッシュ（upstream 由来）
│  │  └─ error.ts, types.ts
│  ├─ cot.ts                # Host: ctx.plamoCotTranslation（ブラウザ向け Remote）
│  ├─ client/               # ブラウザ: 推論本文の翻訳トグルと設定画面
│  │  ├─ settings.ts        #   設定画面の下書き・保存・リセット
│  │  └─ TranslationSettings.tsx
│  └─ typert/               # 生成物（下記「Typert 生成物」）
├─ test/                    # ロジック・要求・クライアント配線・描画・設定画面のテスト
├─ scripts/                 # ビルド、Typert 移行、実サーバ確認
├─ docs/DETAIL.md           # プラグイン詳細ページに出す説明
├─ locale/                  # en / ja の表示文言
├─ LICENSE
└─ package.json
```

## インストール

このバンドルは npm には公開していません（`private`）。配布物は GitHub Release の tarball です。
どちらの方法でも、最後にディレクトリの絶対パスを DSH の Plugin Manager、または `plugin_manager` の
`install_bundle`（`target` にディレクトリ）へ渡してインストールします。

### リリースの tarball から

```bash
gh release download --repo minetake01/dsh-plamo-cot-translation --pattern '*.tgz'
tar -xzf dsh-plamo-cot-translation-*.tgz
```

展開した `package` ディレクトリを指定します。`lib/` は同梱済みなのでビルドは不要です。

### ソースから

```bash
git clone https://github.com/minetake01/dsh-plamo-cot-translation.git
cd dsh-plamo-cot-translation
npm ci --legacy-peer-deps
npm run build
```

このディレクトリを指定します。

## 前提

DSH 本体は `^0.3.0-rc.2` が対象です（`package.json` の `engines.dsh` で宣言）。0.2 系では Session へ
翻訳記録を書く API の配置が違うため、導入しても Host 側の読み込みで失敗します。

OpenAI 互換の `/v1` を提供する PLaMo 3 Translate の推論サーバが、このマシンで動いていること
（例: vLLM + `pfnet/plamo-3-translate-0.8b-W4A16`）。既定の接続先は `http://127.0.0.1:8000/v1` です。

```bash
curl -s http://127.0.0.1:8000/v1/models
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
| 同時翻訳数 | `4` | 同時に翻訳する段落数（1〜16） |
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
| `translationConcurrency` | `4` | 同時に翻訳するリクエスト数（1〜16） |

## 開発

```bash
npm ci --legacy-peer-deps
npm run build     # lib/ と test-build/ を生成
npm test          # 翻訳ロジックとクライアント（翻訳 UI・設定画面）の配線
```

`npm test` は 5 種類（計 33 件）を確認します。
- `test/logic.test.mjs` — PFML3 の組み立て、BCP 47 の正規化、終端トークンの除去、接続先の検証、
  同時翻訳リミッタ（上限と待機中のキャンセル）
- `test/request.test.mjs` — 失敗時の分類（空応答・上限到達・HTTP エラー・応答サイズ・到達不能）と、
  到達不能でも別プロバイダへ流れないこと
- `test/client-mount.test.mjs` — ビルド済み `lib/client.js` を DSH のクライアントモジュールローダー
  形式（`window.__ModuleLoader__.load`）で読み込み、Remote のマウント、
  `conversation.chat.reasoning.body` と `plugins.bundle.config` への登録が成立すること
- `test/client-render.test.mjs` — jsdom 上で実コンポーネントを描画し、完了した段落が
  設定した同時訳数まで並列に要求され、訳文が DOM に反映されること
- `test/client-settings.test.mjs` — jsdom 上で設定画面を描画し、下書きの保存・不正な接続先や
  同時訳数の拒否・上書きのリセットが成立すること

稼働中のサーバに対して、**この実装が組み立てた PFML3 をそのまま投げる**確認は次で行えます。

```bash
PLAMO_ENDPOINT=http://127.0.0.1:8000/v1 node scripts/live-check.mjs   # en→ja / ja→en / en→zh-CN / en-US→ja-JP の 4 例
```

`lib/` は生成物です。`src/` を変えたら `npm run build` を実行してください。

## CI とリリース

- `CI`（`.github/workflows/ci.yml`）: `main` への push と pull request で、Node 24 の
  `npm ci --legacy-peer-deps` → `npm run build` → `npm test`。
- `Release`（`.github/workflows/release.yml`）: `v*` タグの push で同じ検証を通し、タグと `package.json` の
  `version` が一致することを確かめてから、`npm pack` の tarball を GitHub Release に添付します。

リリースは `version` を上げたコミットに、同じ名前のタグ（例: `v1.0.1`）を push して作ります。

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

## ライセンス

バンドル本体は MIT（upstream 由来）です。詳細は [LICENSE](LICENSE) を参照してください。
モデル重みは同梱せず、PLaMo Community License に従って各自の環境で取得します。商用利用の条件は
同ライセンスを確認してください。
