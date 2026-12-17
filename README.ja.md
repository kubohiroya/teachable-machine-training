# teachable-machine-training

[TurboWarp Teachable Machine 拡張](https://github.com/kubohiroya/turbowarp-teachable-machine)が読み込むのと同じ形式で、姿勢モデルを学習するブラウザ用のページです。
Google の Teachable Machine サイトではプロジェクトを作れない WebKit・iOS/iPadOS でも動きます。
出力は、拡張がそのまま読み込める 3 つのファイル（`model.json`、`weights.bin`、`metadata.json`）です。

- 言語：ブラウザの言語設定に合わせて日本語・英語を自動で切り替えます。
- 表示：ライト・ダーク・自動（システムの設定に従う）を、右上のボタンで切り替えられます。
- Vite と TypeScript で作っています。ロジックと画面を分けてあるので、あとから React に移しやすい構成です。
- URLの引数でカスタマイズできます。例えば `?profile=kyozai` で、クラスを固定し保存ボタンを1つにした教材用の簡略版になります。クラス名、撮影の設定、隠す部分も指定できます。[URLでの指定](#urlでの指定)を参照してください。

**公開ページ：** https://kubohiroya.github.io/teachable-machine-training/

> 非公式です。TurboWarp プロジェクトや Google とは提携していません。

## 使い方

カメラは HTTPS（または `localhost`）でしか使えないため、そのどちらかで開いてください。

1. **カメラを確認する。** カメラボタンを押します。⚙️ のパネルで、開始遅延・撮影 FPS・1 回の撮影枚数を設定できます。値のセットは、標準・すばやく・じっくりから選べます。
2. **クラスを作って撮影する。** クラス名を押すと詳細パネルが開きます。**撮影** を押している間だけ撮影するか、撮影枚数を設定して 1 回押すと指定枚数を自動で撮影します。名前の変更、ドラッグでの並べ替え、サンプルの選択と削除ができます。
3. **学習する。** どのクラスにも 1 つ以上サンプルがあれば、**モデルを学習** を押せます。学習の設定は ⚙️ 学習設定 にあります。**プレビュー** を押すと、カメラで認識結果を確認できます。
4. **データの読み込み・書き出し・保存。** 書き出し先を選んで **書き出し** を押します。
   - **IndexedDB**：このブラウザに保存します（既定）。
   - **ダウンロード（3 ファイル）**：`model.json`、`weights.bin`、`metadata.json` を別々にダウンロードします。
   - **ZIP**：3 つのファイルを 1 つの `.zip` にまとめます。
   - **Google ドライブ**：モデル名のフォルダに書き出し、リンクを知っている人が読めるように共有します。同じ名前で書き出すと、ファイルを上書きします。

   **保存（ファイル）** は、クラス・サンプル・設定をまとめたプロジェクトファイルを保存します。**読み込み** で戻せば、撮影し直さずに続きから作業できます。

学習が終わっても、自動では書き出しません。モデルに問題がなければ **書き出し** を押してください。

ページ下部の **保存済みモデル（IndexedDB）** から、このブラウザに保存したモデルの一覧を開けます。**読み込み** を押すと、そのモデルをプレビューに使えるので、撮り直さずにカメラで確認できます。**削除** は元に戻せません。読み込んでも、このページで学習したモデルは変わりません。読み込んだモデルは、ページを再読み込みすると消えます。

### URLでの指定

アドレスに引数を付けると、用途に合わせて画面を変えられます。引数がなければ通常版です。

- `profile=kyozai`: 教材用の簡略版です。クラスは3つ固定（気をつけ→決めポーズ、断られたとき、そのほか）。設定、クラスの編集、学習設定、プロジェクトファイルは表示されません。保存ボタンは「この求婚者に登録」になり、学習済みモデルの3ファイルだけをダウンロードします。肩と腰が画面に入っているかも表示します。撮影の初期値は、3秒のカウントダウン、2FPS、20枚、骨格が見つかったフレームだけです。
- `classes=A,B,C`: クラス名を順に指定します（カンマ区切り、最大12個、1つ40文字まで）。名前が変わらないクラスは、保存済みのサンプルを残します。
- `preset=std|fast|slow`、`delay=`、`fps=`、`count=`、`poseOnly=0|1`: 撮影の設定です。個別の値はプリセットより優先されます。
- `hide=settings,trainSettings,classEdit,samples,save,project`: 指定した部分を隠します。
- `submit=`: 保存ボタンの文字を変えます。
- `model=<名前>`: 書き出しと IndexedDB への保存で使うモデル名です。
- `load=<名前>`: ページを開いたとき、その名前の保存済みモデルを読み込み、プレビューに使います。
- `save=<名前>`: 学習が完了するたびに、その名前で IndexedDB に保存します。
- `session=<名前>`: 作業の単位（例：一人の求婚者など）です。そのクラスと撮影画像は、この名前で IndexedDB に保存され、再読み込みしても残ります。他のセッションや通常版とは分かれています。名前はページの見出しに表示され、`model=` がなければモデル名の初期値になります。40文字まで。

プロファイルは通常版とは別に、クラスと設定を保存します。引数は開いたページの値を変えるだけで、通常版の保存データは変わりません。

例: `…/teachable-machine-training/?profile=kyozai&count=30`

## 保存済みモデル（IndexedDB）のAPI

**IndexedDB** に書き出したモデルは、このブラウザに残ります。ページ下部のダイアログで一覧・読み込み・削除ができるほか、一覧の取得・読み込み・保存・削除のためのAPIを `window.poseModelStore` として公開しています。ブラウザのコンソールからも使えます。

```js
// 保存済みモデルの一覧（新しい順）
const models = await window.poseModelStore.list();
// [{ name, url, savedAt, bytes, metadata }, …]

// 名前を指定して削除（メタデータも消えます）。該当がなければ false を返します。
const removed = await window.poseModelStore.remove('my-pose-model');

// 保存済みモデルを読み込んでプレビューに使います。クラス名の配列を返します。該当がなければ失敗します。
const labels = await window.poseModelStore.load('my-pose-model');

// 学習済みモデルを、この名前で IndexedDB に保存します。URL を返します。学習前は失敗します。
const url = await window.poseModelStore.save('my-pose-model');   // 'indexeddb://my-pose-model'

// 複数のセッションをまとめて ZIP にします。フォルダがセッションごとに作られ、project.json と、
// 保存済みモデルがあれば model.json・weights.bin・metadata.json が入ります。名前を省くと、このブラウザのすべてのセッションが対象です。
const blob = await window.poseModelStore.exportSessions(['suitor-1', 'suitor-2']);
await window.poseModelStore.downloadSessions();   // 同じ内容を sessions.zip としてダウンロード

// セッションを、保存済みモデルとメタデータも含めて削除します。名前を省くと、このアプリが保存したすべてのセッションとモデルを削除します。
// 同じオリジンの他のページが保存したモデルは削除しません。削除した件数を返します。
const removedCount = await window.poseModelStore.removeSessions(['suitor-1']);
```

モデル名は英数字・`_`・`-` のみです。それ以外の文字は `-` になります（例：`My Model` は `My-Model` として保存）。

| フィールド | 内容 |
| --- | --- |
| `name` | 書き出し時の「モデル名」 |
| `url` | `indexeddb://<name>`。`tf.loadLayersModel(url)` に渡せます |
| `savedAt` | 保存した日時 |
| `bytes` | 構造と重みのサイズ（バイト） |
| `metadata` | 保存時のクラス名やバージョンなど。なければ `null` |

同じオリジンの別ページ（教材ページなど）から同じ削除を行うには、このページを非表示の iframe で開き、その `contentWindow.poseModelStore.removeSessions()` を呼びます。

別のページからモデルを使うには、同じオリジン（スキーム・ホスト・ポート）で開き、このページと同じ TensorFlow.js 4.22.0 を読み込む必要があります。GitHub Pages では、同じユーザーのプロジェクトサイトはすべて同じオリジンになるため、同じモデルが見えます。削除したモデルは元に戻せません。

## 開発

Node.js 22 以降が必要です。

```sh
npm install
npm run dev        # 開発用サーバー
npm run typecheck  # TypeScript（strict）
npm run build      # 型チェックの後、dist/ に出力
npm run preview    # dist/ をローカルで配信
```

### 構成

```
index.html          ページのマークアップ（文言は辞書から入ります）
src/
  main.ts           起動処理：各モジュールを接続する
  config.ts         公開する人が設定する値（Google の OAuth クライアント ID）
  core/             DOM に触らないロジック：型、状態、設定値、保存、ZIP、Drive、モデルファイル
  ui/               画面：DOM の補助、クラス一覧、クラス詳細、ダイアログ、テーマ
  app/              操作：カメラ、撮影、学習、書き出し、プロジェクトファイル、設定パネル
  i18n/             文言の辞書（ja・en）と言語の判定
  styles/app.css    スタイル（CSS 変数でライト・ダークを切り替え）
```

姿勢認識の実行環境（Teachable Machine Pose）は、拡張の公開バンドル（jsDelivr の `@kubohiroya/turbowarp-teachable-machine`）から読み込みます。拡張と同じ TensorFlow.js・TM Pose の版を使うため、出力したモデルは拡張でそのまま読めます。

### Google ドライブの設定

Google ドライブへの書き出しには、自分の Google Cloud プロジェクトで作った OAuth クライアント ID が必要です。

1. 種類が **ウェブ アプリケーション** の OAuth クライアントを作ります。
2. ページの接続元（例：`https://kubohiroya.github.io`）を **承認済みの JavaScript 生成元** に追加します。
3. クライアント ID を `src/config.ts` の `GDRIVE_CLIENT_ID` に設定します。

ページが要求するのは `drive.file` のスコープだけです。ページが作成したファイルだけを見られ、変更できます。

## 公開

`main` に push すると、`.github/workflows/` のワークフローがページをビルドし、`dist/` を GitHub Pages に公開します。リポジトリの設定で **Pages → Build and deployment → Source** を **GitHub Actions** にしてください。

## 制約

- ページは HTTP(S) で配信する必要があります。ビルド結果をファイルとして直接開いても動きません。
- IndexedDB には、このブラウザ用の分類器の重みとメタデータだけを保存します。別の場所に残すには、**ダウンロード**・**ZIP**・**保存（ファイル）** を使ってください。
- Google の認証は、ページを再読み込みすると引き継がれません。Drive への書き出しのたびに、再度サインインが必要になる場合があります。
- 書き出しのキャンセルは、保存の段階に入る前だけ有効です。ダウンロード・アップロード・IndexedDB への書き込みは、始まったら止められません。
- 以前のバージョンで保存したサンプルには写真がないため、骨格だけが表示されます。

## 関連プロジェクト

- [turbowarp-teachable-machine](https://github.com/kubohiroya/turbowarp-teachable-machine)：このページが作るモデルを読み込む TurboWarp 拡張です。
- [turbowarp-plus-packages](https://github.com/kubohiroya/turbowarp-plus-packages)：TurboWarp Plus ファミリーの索引です。

## ライセンス

[Mozilla Public License 2.0](LICENSE)。全文はライセンスファイルを参照してください。
