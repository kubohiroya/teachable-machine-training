# teachable-machine-training

Google の Teachable Machine サイトの代わりに、ブラウザだけでポーズ、画像、音声のモデルを学習できるページです。最新の TensorFlow.js（4.22.0）を使い、WebKit を含むブラウザ（iOS と iPadOS の Safari など）でも動きます。Google のサイトは、これらの環境ではプロジェクトを作れません。学習とモデルの保存はブラウザの中で完結し、モデルをクラウドへアップロードはしません（任意の機能として Google ドライブへ書き出せるものだけがアップロードです）。

このページは、[TurboWarp の Teachable Machine 拡張](https://github.com/kubohiroya/turbowarp-teachable-machine)から使えるようにも作っています。拡張が読み込むファイル（`model.json`、`weights.bin`、`metadata.json`）を、そのまま出力します。

**公開ページ:** https://kubohiroya.github.io/teachable-machine-training/（ポータルから 3 つのページへ移動できます）

> 非公式です。TurboWarp プロジェクトや Google とは提携も承認もされていません。

![3 つのページの流れ](docs/figures/workflow.ja.svg)

| ページ | 学習の元にするもの | 出力 |
| --- | --- | --- |
| [`pose.html`（姿勢認識）](#姿勢認識のページposehtml) | カメラ：体の姿勢（17 か所の関節点） | 姿勢モデル（`model.json`・`weights.bin`・`metadata.json`） |
| [`image.html`（画像認識）](#画像認識のページimagehtml) | カメラ：クラスごとの画像 | 画像モデル（`tmImage`） |
| [`audio.html`（音声認識）](#音声認識のページaudiohtml) | マイク：1 秒の音 | 音声モデル（`speechCommands` の転移学習） |

どのページも、クラスを作り、サンプルを集め、学習し、プレビューして、書き出すか保存するという流れは同じです。
姿勢認識のページがもっとも充実しており、画像認識と音声認識のページはその画面構成に合わせています。

## 使い方

ページはカメラとマイクを使うため、HTTPS（または `localhost`）で開く必要があります。
ポータル（`index.html`）から 3 つのページへ移動できます。`index.html` にクエリ文字列を付けると（例：`index.html?profile=kyozai`）、同じオプションのまま姿勢認識のページへ移動します。

### 姿勢認識のページ（`pose.html`）

![姿勢認識のページ](docs/screenshots/pose.png)

1. **カメラを確認する。** カメラのボタンを押します。⚙️ のパネルで、開始の遅延、撮影の FPS、1 回に撮る枚数を設定します。プリセットは「標準」（3 秒、2 FPS、20 枚）、「すばやく」（1 秒、3 FPS、15 枚）、「じっくり」（5 秒、1 FPS、30 枚）です。枚数を 0 にすると「押している間」で、ボタンを押している間にサンプルを撮ります。
2. **クラスを作って撮影する。** ＋ 追加 を押し、クラス名を押すとそのクラスのパネルが開きます。撮影・名前の変更・選択・削除はそこで行います。クラスの並べ替えは、つまみをドラッグします。
3. **学習する。** すべてのクラスに 1 つ以上のサンプルができたら、モデルを学習 を押します。学習の設定（エポック数、学習率、バッチサイズ、ユニット数）は ⚙️ 学習設定 にあります。プレビュー で、カメラを使って結果を確認します。
4. **書き出す・保存する。** 書き出し先を選び、書き出し を押します。
   - **IndexedDB**（既定）：このブラウザに保存します。
   - **ダウンロード（3 ファイル）**：`model.json`・`weights.bin`・`metadata.json` を個別にダウンロードします。
   - **ZIPでダウンロード（1 ファイル）**：同じ 3 ファイルを 1 つの `.zip` にまとめます。
   - **Google ドライブ**：モデル名のフォルダにアップロードし、リンクを知っている人が見られるようにします。

   **保存（ZIP）** は別物で、*プロジェクト*を保存します。クラス、サンプルの写真と姿勢、設定を 1 つの `.zip`（`project.json` と、写真 1 枚ごとの JPEG）にまとめます。後で **Zipファイルを読み込む** を使えば、撮影し直さずに続きから作業できます。古い `.json` のプロジェクトファイルも読み込めます。

何も自動では保存されません。モデルができたら、書き出し を押してください。

ページの下にある **保存済みモデル（IndexedDB）** は、このブラウザに保存したモデルの一覧です。プレビュー用に読み込んだり、削除したりできます。削除は元に戻せません。モデルを読み込んでも、ページで学習したモデルは変わりません。

### 画像認識のページ（`image.html`）

![画像認識のページ](docs/screenshots/image.png)

1. **カメラを確認する。** カメラのボタンを押します。⚙️ 標準 で、開始の遅延（3 秒）、撮影の FPS（2）、1 回に撮る枚数（20）を設定します。
2. **クラスを作って撮影する。** ＋ 追加 を押し、クラスを押すとそのクラスのパネルが開きます。撮影 を押すと、設定した枚数を撮ります。写真の名前の変更・選択・削除もそこで行います。
3. **学習する。** モデルを学習 で学習します。⚙️ 学習設定 で、エポック数、学習率、バッチサイズ、ユニット数を設定します。プレビュー で、カメラを使って結果を確認します。
4. **書き出す。** 書き出し先（IndexedDB または 3 ファイルのダウンロード）を選び、書き出し を押します。IndexedDB に保存したモデルの名前は `image-<名前>` になります。

   **保存（ZIP）** と **保存（IndexedDB）** は*プロジェクト*を保存します。クラス、写真（1 枚ごとの JPEG）、撮影と学習の設定、モデル名、学習済みモデル（`model/` に `model.json`・`weights.bin`・`metadata.json`）を 1 つの `.zip` にまとめ、ダウンロードするか、このブラウザの IndexedDB（`webkit-image-projects`）に置きます。**Zipファイルを読み込む** か、**保存済みモデル** のプロジェクト一覧から読み込むと、撮り直さずに続きから作業できます。モデルがサンプルと合っていれば IndexedDB（`image-<名前>`）に戻り、そのままプレビューできます。合わなければモデルは使いません。

### 音声認識のページ（`audio.html`）

![音声認識のページ](docs/screenshots/audio.png)

1. **マイクを確認する。** マイクのボタンを押します。⚙️ 録音設定 で、回数（既定は 10）を設定します。回数は、1 回押すと 1 秒ずつ何回録音するかを表します。
2. **クラスを作って録音する。** ＋ 追加 を押し、クラスを押すとそのクラスに録音できます。1 回押すごとに 1 秒録音し、回数ぶん繰り返します。クラスの削除はそのパネルから行います。クラス名は作るときに決まり、後から変えられません。
3. **学習する。** モデルを学習 で学習します（⚙️ 学習設定 でエポック数を設定できます）。プレビュー を押すと、聞こえた音のクラスごとに割合を棒で表示します。
4. **書き出す。** 書き出し先を選び、書き出し を押します。IndexedDB に保存したモデルの名前は `audio-<名前>` になります。

   **保存（ZIP）** と **保存（IndexedDB）** は*プロジェクト*を保存します。クラス、録音（`examples.bin`）、回数とエポック数、モデル名、学習済みモデル（`model/`。`metadata.json` には `wordLabels` が入ります）を 1 つの `.zip` にまとめ、ダウンロードするか IndexedDB（`webkit-audio-projects`）に置きます。読み込むと録音が戻り、モデルが録音と合っていれば IndexedDB（`audio-<名前>`）に戻ってプレビューできます。

画像認識と音声認識のページは、今のところ日本語のみです。

### セッション

3 つのページすべてで、`?session=<名前>`（例：`pose.html?session=suitor-1`）を付けると、そのセッション専用の作業領域になります。クラスとサンプルは、その名前で IndexedDB に保存され、次に開いたときに復元されます。1 人の生徒や 1 人の求婚者ごとに分けて使えます。付けない場合、サンプルはメモリ上にだけ保持されます。

### URL のオプション

ページを用途に合わせて変えるには、アドレスにオプションを付けます。オプションがなければ、標準のページです。

**姿勢認識のページ**

- `profile=kyozai`：授業用の簡易版です。固定の 3 つのクラス（気をつけ→決めポーズ、断られたとき、そのほか）があり、設定・クラス編集・学習設定・プロジェクトファイルは隠れます。保存ボタンは「この求婚者に登録」になります。肩と腰が画面に入っているかも表示します。撮影の既定値は 3 秒、2 FPS、20 枚、姿勢が映っているときだけです。
- `classes=A,B,C`：クラス名を順に指定します（カンマで区切り、最大 12 個、各 40 文字まで）。名前が変わらないクラスは、サンプルも残ります。
- `preset=std|fast|slow`、`delay=`、`fps=`、`count=`、`poseOnly=0|1`：撮影の設定です。個別の値はプリセットより優先されます。
- `hide=settings,trainSettings,classEdit,samples,save,project`：指定した部分を隠します。
- `submit=`：保存ボタンのラベルです。
- `model=<名前>`：書き出しと IndexedDB への保存に使うモデル名です。
- `load=<名前>`：ページを開くときに、保存済みの IndexedDB モデルを読み込んでプレビューできるようにします。
- `save=<名前>`：学習のたびに、そのモデルを IndexedDB に保存します。
- `session=<名前>`：[セッション](#セッション)を参照してください。

**画像認識と音声認識のページ**

- `session=<名前>`：[セッション](#セッション)を参照してください。
- `back=1`：ポータルへ戻るリンクを表示します。既定では隠れています。

プロファイルは、既定のページとは別に保存データを持ちます。オプションは開いたページの設定を変えるだけで、既定のページの保存データは変えません。

例：`…/teachable-machine-training/pose.html?profile=kyozai&count=30`

## 保存済みモデル（IndexedDB）の API

IndexedDB に保存したモデルは、このブラウザに残ります。姿勢認識のページは `window.poseModelStore` としてこれを公開しており、ブラウザのコンソールからも呼べます。

```js
// 保存済みモデルの一覧（新しい順）
const models = await window.poseModelStore.list();
// [{ name, url, savedAt, bytes, metadata }, …]

// 名前を指定して削除（メタデータも消えます）。該当がなければ false を返します。
const removed = await window.poseModelStore.remove('my-pose-model');

// プレビュー用に保存済みモデルを読み込みます。クラス名の配列を返します。該当がなければ拒否されます。
const labels = await window.poseModelStore.load('my-pose-model');

// 学習済みモデルを、この名前で IndexedDB に保存します。URL を返します。学習前は拒否されます。
const url = await window.poseModelStore.save('my-pose-model');   // 'indexeddb://my-pose-model'

// セッションをまとめて 1 つの ZIP に書き出します。セッションごとにフォルダができ、
// project.json と、モデルを保存したセッションには model.json・weights.bin・metadata.json が入ります。
// 名前を指定しなければ、このブラウザのすべてのセッションが対象です。
const blob = await window.poseModelStore.exportSessions(['suitor-1', 'suitor-2']);
await window.poseModelStore.downloadSessions();   // 同じ内容を sessions.zip としてダウンロード

// セッションを、保存したモデルとメタデータごと削除します。名前を指定しなければ、
// このアプリが保存したすべてのセッションとモデルを削除します。同じオリジンの他のページが保存したモデルは削除されません。
// 削除した件数を返します。
const removedCount = await window.poseModelStore.removeSessions(['suitor-1']);
```

モデル名には、英字・数字・`_`・`-` を使えます。それ以外の文字は `-` に置き換わります（例：`My Model` は `My-Model` として保存されます）。

| フィールド | 意味 |
| --- | --- |
| `name` | モデル名（書き出し時に使った名前） |
| `url` | `indexeddb://<名前>`。`tf.loadLayersModel(url)` に渡せます |
| `savedAt` | 保存した日時 |
| `bytes` | 構造と重みのサイズ（バイト） |
| `metadata` | モデルと一緒に保存したクラスとバージョン。なければ `null` |

同じオリジンの別のページ（たとえばワークショップのページ）から同じ削除を行うには、このページを非表示の iframe で開き、その `contentWindow.poseModelStore` の `removeSessions()` を呼びます。

別のページで保存済みモデルを使うには、そのページが同じオリジン（スキーム・ホスト・ポート）にあり、このページと同じ TensorFlow.js 4.22.0 を読み込む必要があります。GitHub Pages では、同じユーザーのプロジェクトサイトはすべて同じオリジンになるため、同じモデルが見えます。削除は元に戻せません。

## データとプライバシー

Google ドライブを選ばない限り、データはすべてブラウザの中に留まります。

- ページは、Teachable Machine の runtime を jsDelivr から読み込みます。姿勢認識のページは、Google のサインイン用スクリプトも読み込みます（Google ドライブへの書き出しにだけ使います）。これら以外に、ページがサーバーへ送るものはありません。
- カメラとマイクは、開始を押したときだけ、ページを開いている間だけ動きます。
- モデル、セッション、保存したプロジェクトは、このブラウザの IndexedDB に、このオリジンごとに保存されます。サイトのデータやブラウザのストレージを消去すると、これらも消えます。

## 開発

Node.js 22 以降が必要です。

```sh
npm install
npm run dev        # ローカルの開発サーバー
npm run typecheck  # TypeScript（strict モード）
npm run build      # 型チェックのあと、dist/ にページをビルド
npm run preview    # dist/ をローカルで配信
```

### 構成

```
index.html          3 つのページへのポータル
pose.html           姿勢認識のページ
image.html          画像認識のページ
audio.html          音声認識のページ
src/
  main.ts           姿勢認識のページの起点（モジュールを組み合わせる）
  config.ts         デプロイする人が設定する値（Google OAuth のクライアント ID）
  core/             DOM に依存しないロジック：型、設定、保存、セッション、zip・unzip、Drive、モデルファイル
  ui/               表示：DOM の補助、クラスのカード、クラスの詳細パネル、ダイアログ、テーマ
  app/              姿勢認識のページの処理：カメラ、撮影、学習、書き出し、プロジェクトファイル、設定パネル
  image/, audio/    画像認識・音声認識のページの起点
  i18n/             姿勢認識のページの文言（ja・en）
  styles/app.css    3 つのページで共有するスタイルシート（CSS 変数でライト・ダークに対応）
```

ページは、拡張が公開しているバンドル（jsDelivr 上の `@kubohiroya/turbowarp-teachable-machine`）から Teachable Machine の runtime を読み込みます。拡張と同じ TensorFlow.js と Teachable Machine のバージョンなので、モデルのファイルが一致します。

### Google ドライブの設定

Google ドライブへのアップロードには、自分の Google Cloud プロジェクトで作った OAuth クライアント ID が必要です。

1. 種類が **ウェブ アプリケーション** の OAuth クライアントを作成します。
2. ページのオリジン（例：`https://kubohiroya.github.io`）を **承認済みの JavaScript 生成元** に追加します。
3. クライアント ID を `src/config.ts`（`GDRIVE_CLIENT_ID`）に設定します。

ページが要求するのは `drive.file` のスコープだけです。そのため、ページが作成したファイルだけを見たり変更したりできます。

## 公開

`main` にプッシュすると、`.github/workflows/` のワークフローでページをビルドし、`dist/` を GitHub Pages に公開します。リポジトリの設定で **Pages → Build and deployment → Source** を **GitHub Actions** にしてください。

## 制約

- ページは HTTP(S) で配信する必要があります。ビルドしたファイルをディスクから直接開いても動きません。
- IndexedDB に保存されるのは、このブラウザ内のモデルとセッションだけです。別の場所に残すには、**ダウンロード**・**ZIP**・**保存（ZIP）** を使ってください。
- Google へのサインインはページを再読み込みすると保持されないため、Drive に書き出すたびにサインインし直します。
- 書き出しの取り消しは、保存段階が始まる前にだけ効きます。ダウンロード・アップロード・IndexedDB への書き込みは、一度始まると止められません。
- 以前のバージョンで保存したサンプルには写真がないため、骨格だけが表示されます。
- 画像認識と音声認識のページには、まだ Google ドライブへの書き出しはありません。

## 関連プロジェクト

- [turbowarp-teachable-machine](https://github.com/kubohiroya/turbowarp-teachable-machine)：これらのモデルを読み込む TurboWarp 拡張です。
- [turbowarp-plus-packages](https://github.com/kubohiroya/turbowarp-plus-packages)：TurboWarp Plus ファミリーの一覧です。

## ライセンス

[Mozilla Public License 2.0](LICENSE)。全文はライセンスファイルを参照してください。
