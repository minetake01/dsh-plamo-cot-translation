/** Locale-owned copy for reasoning translation and its settings page. */

/** Dictionary namespace for this plugin. */
export const NS = 'plamoCotTranslation'

/** English copy and key source. */
export const en = {
  provider: 'Translation model', plamo: 'PLaMo 3 Translate (local)',
  providerUnavailable: 'The local translation server is not reachable. Start it or correct the endpoint below.',
  localNotice: 'Translation runs on this machine. The text never leaves the device.',
  connection: 'Connection',
  endpoint: 'Endpoint', endpointHint: 'OpenAI-compatible base URL of the local server, such as http://127.0.0.1:8000/v1.',
  invalidEndpoint: 'Enter an http(s) URL without credentials or a fragment.',
  model: 'Model', modelHint: 'Must match the served model name, such as plamo-3-translate.',
  invalidModel: 'Enter the served model name.',
  addSpecialTokens: 'Send the BOS token (vLLM)',
  addSpecialTokensHint: 'Turn this off for servers that add the BOS token themselves, such as llama.cpp.',
  parallelism: 'Parallelism',
  concurrency: 'Concurrent translations',
  concurrencyHint: 'How many fragments translate at once, 1–16. Lower it if the local server runs short of memory.',
  invalidConcurrency: 'Enter a whole number from 1 to 16.',
  defaults: 'Translation defaults',
  targetLanguage: 'Target language',
  targetLanguageHint: 'auto follows the UI language; language codes such as ja, en, and zh also work.',
  translation: 'View translation', original: 'View original', retry: 'Retry', failed: 'Translation failed. Showing the original.',
  translating: 'Translating reasoning', invalidLanguage: 'Enter auto or a language code, such as ja, en, or zh.',
  overridden: 'Overridden', reset: 'Reset to default',
  unavailable: 'These settings are not editable in this deployment.', readOnly: 'This deployment stores settings read-only.',
  saveFailed: 'The deployment did not accept these values; they were left for you to correct.', save: 'Save', saving: 'Saving…',
  copy: 'Copy', copied: 'Copied', codeTitle: 'Code block', wrap: 'Wrap lines', unwrap: 'Unwrap lines', footnotes: 'Footnotes',
}

/** Locale dictionary key union. */
export type CotTranslationKey = keyof typeof en

/** Japanese copy, checked against the English keys. */
export const ja = {
  'provider': '翻訳モデル',
  'plamo': 'PLaMo 3 Translate (ローカル)',
  'providerUnavailable': 'ローカル翻訳サーバに接続できません。サーバを起動するか、下のエンドポイントを修正してください。',
  'localNotice': '翻訳はこのマシン上のモデルが実行します。テキストは端末外に送信されません。',
  'connection': '接続',
  'endpoint': 'エンドポイント',
  'endpointHint': 'ローカルサーバの OpenAI 互換 base URL（例: http://127.0.0.1:8000/v1）。',
  'invalidEndpoint': '認証情報やフラグメントを含まない http(s) URL を入力してください。',
  'model': 'モデル名',
  'modelHint': 'サーバが提供するモデル名（例: plamo-3-translate）と一致させてください。',
  'invalidModel': '提供モデル名を入力してください。',
  'addSpecialTokens': 'BOS トークンを付与する (vLLM)',
  'addSpecialTokensHint': 'llama.cpp など BOS を自動付与するサーバではオフにします。',
  'parallelism': '並列処理',
  'concurrency': '同時翻訳数',
  'concurrencyHint': '同時に翻訳する段落数（1〜16）。ローカルサーバのメモリが足りないときは下げてください。',
  'invalidConcurrency': '1〜16 の整数を入力してください。',
  'defaults': '翻訳の既定',
  'targetLanguage': '翻訳先の言語',
  'targetLanguageHint': 'auto は UI の言語に従います。ja、en、zh などの言語コードも使用できます。',
  'translation': '翻訳を表示',
  'original': '原文を表示',
  'retry': '再試行',
  'failed': '翻訳に失敗しました。原文を表示しています。',
  'translating': '推論を翻訳中',
  'invalidLanguage': 'auto または ja、en などの言語コードを入力してください。',
  'overridden': '上書き済み',
  'reset': 'デフォルトに戻す',
  'unavailable': 'このデプロイではこの設定を編集できません。',
  'readOnly': 'このデプロイでは設定は読み取り専用で保存されます。',
  'saveFailed': 'このデプロイでは値が受け入れられませんでした。修正のために値はそのまま残されています。',
  'save': '保存',
  'saving': '保存中…',
  'copy': 'コピー',
  'copied': 'コピーしました',
  'codeTitle': 'コードブロック',
  'wrap': '折り返し',
  'unwrap': '折り返しを解除',
  'footnotes': '脚注',
} satisfies Record<keyof typeof en, string>
