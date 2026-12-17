# teachable-machine-training

A browser-based replacement for the Google Teachable Machine site. It trains pose, image, and sound models with the latest TensorFlow.js (4.22.0), and runs in the browser, including WebKit-based browsers such as Safari on iOS and iPadOS, where the Google site cannot create projects. Training and saving happen in the browser. Models are not uploaded to the cloud; the optional Google Drive export is the only upload.

The pages are also designed to work with the [TurboWarp Teachable Machine extension](https://github.com/kubohiroya/turbowarp-teachable-machine). They write the files that the extension loads as they are: `model.json`, `weights.bin`, and `metadata.json`.

**Live pages:** https://kubohiroya.github.io/teachable-machine-training/ (the portal links to the three pages)

> Unofficial. Not affiliated with or endorsed by the TurboWarp project or Google.

![Workflow of the three pages](docs/figures/workflow.svg)

| Page | What it learns from | Output |
| --- | --- | --- |
| [`pose.html`](#pose-page-posehtml) | The camera: body poses (17 keypoints) | Pose model (`model.json`, `weights.bin`, `metadata.json`) |
| [`image.html`](#image-page-imagehtml) | The camera: pictures of each class | Image model (`tmImage`) |
| [`audio.html`](#sound-page-audiohtml) | The microphone: one-second sounds | Sound model (`speechCommands` transfer learning) |

Every page works the same way: create classes, collect samples, train, preview, then export or save.
The pose page is the most complete one. The image and sound pages follow its layout.

## Using the pages

The pages work over HTTPS (or `localhost`), because browsers allow the camera and microphone only there.
The portal (`index.html`) links to the three pages. Opening `index.html` with a query string (for example `index.html?profile=kyozai`) goes to the pose page with the same options.

### Pose page (`pose.html`)

![Pose page](docs/screenshots/pose.png)

1. **Check the camera and captured images.** Press **Start camera** (the camera button). Under **Capture settings**, set **Start delay (seconds)**, **Capture FPS (frames/second)**, and **Frames per capture (0 = hold)**. **Value set** offers *Standard (3 s, 2 FPS, 20 frames)*, *Quick (1 s, 3 FPS, 15 frames)*, *Slow (5 s, 1 FPS, 30 frames)*, and *Custom*. With 0 frames, samples are captured while the button is held.
2. **Create classes and capture poses.** Press **＋ Add**. Tap a class name to capture, rename, or delete its samples. In the class panel, press **🔴 Capture**. The panel also has **Rename class**, **Select all**, **Delete selected**, **Delete all**, and **🗑️ Delete this class**. Drag a class's handle to reorder the classes.
3. **Train.** Press **Train model** once every class has a sample. Set **Epochs**, **Learning rate**, **Batch size**, and **Hidden units** under **⚙️ Training settings**. Press **Preview** to check the model with the camera.
4. **Load, export and save data.** Choose **Export to**: **IndexedDB (default)**, **Download (3 files)**, **Download as ZIP (1 file)**, or **Google Drive (link sharing)**. Then press **Export**.
   - **Save (ZIP)** saves the classes, the samples, and the settings in one `.zip` (`project.json` plus one JPEG per photo). Use **Load ZIP file** to continue later without capturing again. Older `.json` project files still load.

Nothing is written automatically. Press **Export** when the model is ready.

At the bottom of the page, **Saved models (IndexedDB)** lists the models kept in this browser. **Load** brings one into the preview, and **Delete** removes it. Deleting cannot be undone. Loading a model does not change the model you trained on the page.

### Image page (`image.html`)

![Image model page](docs/screenshots/image.png)

The labels are in Japanese; the English in brackets is what they mean.

1. **Check the camera.** Press the camera button. **⚙️ 標準** (Standard) sets the start delay (3 s), capture FPS (2), and frames per capture (20).
2. **Create classes and capture.** Press **＋ 追加** (Add), then press a class to open its panel. **撮影** (Capture) takes the set number of frames. You can rename, select, and delete photos there.
3. **Train.** **モデルを学習** (Train model) trains the model. **⚙️ 学習設定** (Training settings) sets the epochs, learning rate, batch size, and units. **プレビュー** (Preview) checks the result with the camera.
4. **Export.** Choose **書き出し先** (Export to): IndexedDB, or three downloaded files. Then press **書き出し** (Export). Models saved to IndexedDB are named `image-<name>`.

   **保存（ZIP）** (Save as ZIP) and **保存（IndexedDB）** (Save to IndexedDB) save the *project*: the classes, the photos (one JPEG each), the capture and training settings, the model name, and the trained model (`model/` with `model.json`, `weights.bin`, `metadata.json`), as one `.zip` that is downloaded or kept in this browser's IndexedDB (`webkit-image-projects`). Load it with **Zipファイルを読み込む** (Load ZIP file) or from the project list under **保存済みモデル** (Saved models) to continue without capturing again. A model that matches the samples goes back to IndexedDB (`image-<name>`) and can be previewed at once; one that does not match is left out.

### Sound page (`audio.html`)

![Sound model page](docs/screenshots/audio.png)

1. **Check the microphone.** Press the microphone button. **⚙️ 録音設定** (Recording settings) sets **回数** (count), the number of one-second recordings per press (default 10).
2. **Create classes and record.** Press **＋ 追加** (Add), then press a class to record into it. Each press records one second, as many times as the count. Delete a class from its panel. The class name is fixed when the class is created.
3. **Train.** **モデルを学習** (Train model) trains the model. **⚙️ 学習設定** (Training settings) sets the epochs. **プレビュー** (Preview) shows a bar per class for the sound it hears.
4. **Export.** Choose **書き出し先** (Export to) and press **書き出し** (Export). Models saved to IndexedDB are named `audio-<name>`.

   **保存（ZIP）** and **保存（IndexedDB）** save the *project*: the classes, the recordings (`examples.bin`), the count and epochs, the model name, and the trained model (`model/`; its `metadata.json` has `wordLabels`), as one `.zip` that is downloaded or kept in IndexedDB (`webkit-audio-projects`). Loading it brings the recordings back, and a model that matches them goes back to IndexedDB (`audio-<name>`) for the preview.

The image and sound pages are in Japanese only for now.

### Sessions

On all three pages, `?session=<name>` (for example `pose.html?session=suitor-1`) gives a working set of its own. Its classes and samples are saved in IndexedDB under that name and restored on the next visit. Use it for one student or one suitor, so the sets do not mix. Without it, the samples are kept in memory only.

### URL options

Add options to the address to change a page. Without options, the page is the full version.

**Pose page**

- `profile=kyozai`: the classroom version. It has three fixed classes (気をつけ→決めポーズ, 断られたとき, そのほか), hides the settings, class editing, training settings, and project files, and has one save button labelled 「この求婚者に登録」. It also shows whether the shoulders and hips are in frame. Its capture defaults are 3 s, 2 FPS, 20 frames, and pose frames only.
- `classes=A,B,C`: class names in order (commas separate them; up to 12 names of up to 40 characters). Classes that keep their name keep their samples.
- `preset=std|fast|slow`, `delay=`, `fps=`, `count=`, `poseOnly=0|1`: capture settings. Individual values override the preset.
- `hide=settings,trainSettings,classEdit,samples,save,project`: hides the listed parts.
- `submit=`: the label of the save button.
- `model=<name>`: the model name used for export and for saving to IndexedDB.
- `load=<name>`: loads a saved IndexedDB model for the preview when the page opens.
- `save=<name>`: saves the model to IndexedDB under that name after each training.
- `session=<name>`: see [Sessions](#sessions).

**Image and sound pages**

- `session=<name>`: see [Sessions](#sessions).
- `back=1`: shows a link back to the portal. It is hidden by default.

A profile keeps its own saved data, apart from the default page. Options change the page you open; they do not change the saved data of the default page.

Example: `…/teachable-machine-training/pose.html?profile=kyozai&count=30`

## Saved models (IndexedDB) API

Models saved to IndexedDB stay in this browser. The pose page exposes them as `window.poseModelStore`, which you can also call from the browser console.

```js
// List the saved models, newest first
const models = await window.poseModelStore.list();
// [{ name, url, savedAt, bytes, metadata }, …]

// Delete one by name (its metadata is removed too). Resolves to false when there is no such model.
const removed = await window.poseModelStore.remove('my-pose-model');

// Load a saved model for the preview. Resolves to its class names. Rejects when there is no such model.
const labels = await window.poseModelStore.load('my-pose-model');

// Save the trained model to IndexedDB under this name. Resolves to its URL. Rejects before training.
const url = await window.poseModelStore.save('my-pose-model');   // 'indexeddb://my-pose-model'

// Export sessions together as one ZIP: a folder per session, with project.json
// and, for a session with a saved model, model.json, weights.bin and metadata.json.
// Without names, every session in this browser is included.
const blob = await window.poseModelStore.exportSessions(['suitor-1', 'suitor-2']);
await window.poseModelStore.downloadSessions();   // the same, downloaded as sessions.zip

// Delete sessions with their saved models and metadata. Without names, every session and every model saved by this app is deleted.
// Models saved by other pages on the same origin are not touched. Resolves to the number removed.
const removedCount = await window.poseModelStore.removeSessions(['suitor-1']);
```

Model names keep letters, digits, `_` and `-`; any other character becomes `-` (so `My Model` is saved as `My-Model`).

| Field | Meaning |
| --- | --- |
| `name` | The model name (the one used at export) |
| `url` | `indexeddb://<name>`, for `tf.loadLayersModel(url)` |
| `savedAt` | Date the model was saved |
| `bytes` | Size of the topology and weights, in bytes |
| `metadata` | The classes and versions saved with the model, or `null` |

To run the same deletion from another page on the same origin (for example a workshop page), open this page in a hidden iframe and call `removeSessions()` on its `contentWindow.poseModelStore`.

To use a saved model from another page, that page must be on the same origin (scheme, host, and port) and load TensorFlow.js 4.22.0, the version the pages use. On GitHub Pages, every project site under the same user shares one origin, so they see the same models. Deleting cannot be undone.

## Data and privacy

Everything stays in your browser unless you choose Google Drive.

- The pages load the Teachable Machine runtime from jsDelivr, and the pose page also loads Google's sign-in script (used only for Google Drive). Apart from these, the pages send nothing to a server.
- The camera and microphone run only while you start them, and only while the page is open.
- Models, sessions, and saved projects are kept in this browser's IndexedDB for this origin. Clearing the site data or the browser storage deletes them.

## Development

Requires Node.js 22 or later.

```sh
npm install
npm run dev        # local development server
npm run typecheck  # TypeScript, strict mode
npm run build      # typecheck, then build the pages into dist/
npm run preview    # serve dist/ locally
```

### Layout

```
index.html          portal to the three pages
pose.html           pose page
image.html          image page
audio.html          sound page
src/
  main.ts           pose page entry point: wires the modules together
  config.ts         values a deployer sets (Google OAuth client ID)
  core/             logic without DOM access: types, settings, storage, sessions, zip and unzip, Drive, model files
  ui/               view: DOM helpers, class cards, class detail panel, dialogs, theme
  app/              pose page operations: camera, recording, training, export, project file, settings panel
  image/, audio/    image and sound page entry points
  i18n/             message dictionaries (ja, en) for the pose page
  styles/app.css    stylesheet shared by the three pages (light and dark themes via CSS variables)
```

The pages load the Teachable Machine runtime from the extension's published bundle (`@kubohiroya/turbowarp-teachable-machine` on jsDelivr). It contains the same TensorFlow.js and Teachable Machine versions as the extension, so the model files match.

### Google Drive setup

Google Drive uploads need an OAuth client ID from your own Google Cloud project.

1. Create an OAuth client of type **Web application**.
2. Add the origin of the pages (for example `https://kubohiroya.github.io`) to **Authorized JavaScript origins**.
3. Put the client ID in `src/config.ts` (`GDRIVE_CLIENT_ID`).

The page asks for the `drive.file` scope only, so it can see and change only the files it creates.

## Deployment

Pushing to `main` builds the pages and publishes `dist/` to GitHub Pages with the workflow in `.github/workflows/`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## Limitations

- The pages must be served over HTTP(S). Opening the built files from disk does not work.
- IndexedDB keeps models and sessions for this browser only. Use **Download**, **ZIP**, or **Save (ZIP)** to keep a copy elsewhere.
- Google sign-in is not kept across page reloads, so you sign in again the next time you export to Drive.
- Cancelling an export works only before the saving stage starts. Downloads, uploads, and IndexedDB writes cannot be stopped once begun.
- Samples saved by earlier versions have no photo, so they show only the skeleton.
- The image and sound pages have no Google Drive export yet.

## Related projects

- [turbowarp-teachable-machine](https://github.com/kubohiroya/turbowarp-teachable-machine): the TurboWarp extension that loads these models.
- [turbowarp-plus-packages](https://github.com/kubohiroya/turbowarp-plus-packages): an index of the TurboWarp Plus family.

## License

[Mozilla Public License 2.0](LICENSE). See the license file for the full text.
