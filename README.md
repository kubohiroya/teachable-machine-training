# teachable-machine-training

A browser page that trains a pose model in the same format as the
[TurboWarp Teachable Machine extension](https://github.com/kubohiroya/turbowarp-teachable-machine).
It works on WebKit and iOS/iPadOS, where Google's Teachable Machine site cannot create projects.
The output is three files (`model.json`, `weights.bin`, `metadata.json`) that the extension loads as is.

- Language: English or Japanese, chosen from your browser's language setting.
- Theme: light, dark, or automatic (follows the system). Change it with the button at the top right.
- Customizable with URL options. For example, `?profile=kyozai` opens a simplified classroom version with fixed classes and one save button. You can also set the class names, capture settings and hidden parts yourself. See [Options in the URL](#options-in-the-url).
- Built with Vite and TypeScript. The logic and the view are kept apart, so the page can later move to React.

**Live page:** https://kubohiroya.github.io/teachable-machine-training/

> Unofficial. Not affiliated with or endorsed by the TurboWarp project or Google.

## Using the page

The page works from HTTPS (or `localhost`), because browsers allow the camera only there.

1. **Check the camera.** Press the camera button. The ⚙️ panel sets the start delay, the frame rate, and the number of frames per capture. Presets are Standard, Quick, and Slow.
2. **Create classes and capture poses.** Press a class name to open its panel. Hold **Capture** to record while it is held, or set a frame count to record that many frames with one press. You can rename, reorder (drag the grip), select, and delete samples.
3. **Train.** Press **Train model** once every class has at least one sample. Training settings are under ⚙️ Training settings. Press **Preview** to check the results with the camera.
4. **Load, export and save data.** Choose a destination, then press **Export**:
   - **IndexedDB**: stored in this browser (default).
   - **Download (3 files)**: `model.json`, `weights.bin`, and `metadata.json`.
   - **ZIP**: one `.zip` file with the three files.
   - **Google Drive**: uploads into a folder with the model name and makes it readable by anyone with the link. Uploading the same name again overwrites the files.

   **Save (file)** writes a project file with the classes, samples, and settings, so you can continue later without capturing again. **Load** reads it back.

Nothing is written automatically after training. Press **Export** when you are satisfied with the model.

At the bottom of the page, **Saved models (IndexedDB)** lists the models kept in this browser. **Load** brings one into the preview, so you can check it with the camera without training again. **Delete** removes it (it cannot be undone). Loading a model does not change the model you trained on this page, and a loaded model is forgotten when the page is reloaded.

### Options in the URL

Add options to the address to change the page for a purpose. Without options, the page is the full version.

- `profile=kyozai`: the simplified classroom version. Three fixed classes (気をつけ→決めポーズ, 断られたとき, そのほか). The settings, class editing, training settings and project files are hidden. The save button reads 「この求婚者に登録」 and downloads the three model files only. It also shows whether the shoulders and hips are in frame. Capture defaults: 3 s countdown, 2 FPS, 20 frames, pose frames only.
- `classes=A,B,C`: class names in order (commas separate them; at most 12 names of up to 40 characters). Classes that keep their name keep their samples.
- `preset=std|fast|slow`, `delay=`, `fps=`, `count=`, `poseOnly=0|1`: capture settings. Individual values override the preset.
- `hide=settings,trainSettings,classEdit,samples,save,project`: hide the listed parts.
- `submit=`: the label of the save button.
- `model=<name>`: the model name used for export and for saving to IndexedDB.
- `load=<name>`: load the saved IndexedDB model with that name for the preview when the page opens.
- `save=<name>`: after each successful training, save the model to IndexedDB under that name.
- `session=<name>`: a working set (for example one student or one suitor). Its classes and samples are kept in IndexedDB under that name, so they survive reloads and stay separate from other sessions and from the default page. The name is shown in the page heading, and it is the default model name unless `model=` is given. Up to 40 characters.

A profile keeps its own saved classes and settings, separate from the default page. Options set the values for the page you open; they do not change the default page's saved data.

Example: `…/teachable-machine-training/?profile=kyozai&count=30`

## Saved models (IndexedDB) API

Models exported to **IndexedDB** stay in this browser. The page lists them in the dialog at the bottom (see Using the page), and exposes an API to list, load, save and delete them. The API is available as `window.poseModelStore` on the page and in the browser console.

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
| `name` | The model name (the 「モデル名」 used at export) |
| `url` | `indexeddb://<name>`, for `tf.loadLayersModel(url)` |
| `savedAt` | Date the model was saved |
| `bytes` | Size of the topology and weights, in bytes |
| `metadata` | The classes and versions saved with the model, or `null` |

To run the same deletion from another page on the same origin (for example a workshop page), open this page in a hidden iframe and call `removeSessions()` on its `contentWindow.poseModelStore`.

To use a saved model from another page, the page must be on the same origin (scheme, host, and port), and it must load TensorFlow.js 4.22.0 (the version the page uses). On GitHub Pages, every project site under the same user shares one origin, so they can see the same models. A deletion cannot be undone.

## Development

Requires Node.js 22 or later.

```sh
npm install
npm run dev        # local development server
npm run typecheck  # TypeScript, strict mode
npm run build      # typecheck, then build into dist/
npm run preview    # serve dist/ locally
```

### Layout

```
index.html          page markup (text is filled from the message dictionaries)
src/
  main.ts           entry point: wires the modules together
  config.ts         values a deployer sets (Google OAuth client ID)
  core/             logic without DOM access: types, state, settings, storage, zip, Drive, model files
  ui/               view: DOM helpers, class list, class detail panel, dialogs, theme
  app/              operations: camera, recording, training, export, project file, settings panel
  i18n/             message dictionaries (ja, en) and language detection
  styles/app.css    stylesheet (light and dark themes via CSS variables)
```

The page loads the Teachable Machine Pose runtime from the extension's published bundle (`@kubohiroya/turbowarp-teachable-machine` on jsDelivr). It uses the same TensorFlow.js and TM Pose versions as the extension, so the model files match.

### Google Drive setup

Google Drive uploads need an OAuth client ID from your own Google Cloud project.

1. Create an OAuth client of type **Web application**.
2. Add the origin of the page (for example `https://kubohiroya.github.io`) to **Authorized JavaScript origins**.
3. Put the client ID in `src/config.ts` (`GDRIVE_CLIENT_ID`).

The page asks for the `drive.file` scope only. It can see and change only the files it creates.

## Deployment

Pushing to `main` builds the page and publishes `dist/` to GitHub Pages with the workflow in `.github/workflows/`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## Limitations

- The page must be served over HTTP(S). Opening the built file directly from disk does not work.
- IndexedDB stores the classifier weights and metadata for this browser. Use **Download**, **ZIP**, or **Save (file)** to keep a copy elsewhere.
- Google sign-in is not kept across page reloads. You sign in again the next time you export to Drive.
- Cancelling an export works only before the saving stage starts. Downloads, uploads, and IndexedDB writes cannot be stopped once begun.
- Samples saved by earlier versions have no photo, so they show only the skeleton.

## Related projects

- [turbowarp-teachable-machine](https://github.com/kubohiroya/turbowarp-teachable-machine): the TurboWarp extension that loads these models.
- [turbowarp-plus-packages](https://github.com/kubohiroya/turbowarp-plus-packages): an index of the TurboWarp Plus family.

## License

[Mozilla Public License 2.0](LICENSE). See the license file for the full text.
