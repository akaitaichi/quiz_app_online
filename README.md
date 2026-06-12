# 暗記用問題演習アプリ

HTML/CSS/JavaScript のみで動く、暗記学習向けの問題演習アプリです。問題データ（JSON）をアップロードして演習します。GitHub Pages にそのまま公開できます。

## 使い方

1. アプリを開く
2. 「ファイルを選択」で問題JSON（例: `sample.json`）をアップロード
3. 必要に応じて flash（ヒント）表示の ON/OFF を選ぶ
4. 「演習を開始」
5. 1問ごとに採点 → 「次へ」で進む
6. 最後に正答数・正答率・間違えた問題一覧が表示される

問題順はランダムです。

## JSONフォーマット

```json
{
  "title": "タイトル",
  "questions": [
    {
      "id": "q001",
      "type": "fill_blank",
      "question": "(   )は...である。",
      "answer": "答え",
      "acceptable_answers": ["答え", "answer"],
      "flash": "覚えるための補足"
    },
    {
      "id": "q002",
      "type": "choice",
      "question": "正しいものは？",
      "choices": ["A", "B", "C"],
      "answer": "B",
      "flash": "..."
    }
  ]
}
```

### 各フィールド

| フィールド | 必須 | 説明 |
| --- | --- | --- |
| `type` | ✓ | `"choice"` または `"fill_blank"` |
| `question` | ✓ | 問題文 |
| `answer` | ✓ | 正解 |
| `flash` | ✓ | 問題前に表示する暗記用ヒント |
| `choices` | choiceのみ✓ | 選択肢（2つ以上、`answer` を含むこと） |
| `acceptable_answers` | 任意 | これらも正解として扱う（fill_blank向け） |
| `id` | 任意 | 問題ID |

- flash は文字数に応じて 1〜5 秒表示されます。
- fill_blank の採点は前後空白・全角空白・大文字小文字を無視して比較します。

## GitHub Pages での公開

1. このリポジトリを GitHub に push
2. Settings → Pages → Branch を `main` / `(root)` に設定
3. 表示された URL にアクセス

## ファイル構成

- `index.html` — 画面構造
- `style.css` — スタイル（レスポンシブ対応）
- `app.js` — ロジック
- `sample.json` — サンプル問題
