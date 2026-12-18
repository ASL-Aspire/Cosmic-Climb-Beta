# Cosmic Climb Beta

A standalone, experimental Cosmic Climb WebGL app with optional webcam input.
It does not use the student dashboard, its accounts, or its backend.

## Run locally

Install Node.js and npm, then run:

```powershell
npm ci
npm test
npm run dev
```

Open the localhost URL printed by Vite. Camera access requires localhost or
HTTPS and browser permission. Run `npm run build` to create the static `dist`
folder; `npm run preview` serves that build locally. No hosting or GitHub
repository has been configured yet.

The app uses relative paths for the Unity files and model so its built output
can also be hosted under a project URL prefix. Serve the built `dist` folder
through a web server rather than opening its HTML file directly.

## Game and model assets

`public\cosmic-climb\Build` contains the uncompressed Unity WebGL build.
The included build was copied from `CosmicClimb\Builds\CosmicClimb\Build`
on December 17, 2026. Its source checkout was at commit `7c49879` with
uncommitted changes, so that commit alone does not reproduce this build.
The model was copied from the dashboard and matched
`CosmicClimb\HandTracking\web\model.json` at that time.

To update the game, build from the Cosmic Climb project using Unity 2022.3.47f1
and its `CosmicClimbWebGLBuild.Build` editor method, then replace the four
files in `public\cosmic-climb\Build` together. Keep the Unity bridge, this
app's question and answer protocol, and the model compatible. Record the
exact source revision and build settings for each future release. The Unity
build script disables WebGL compression.

To update the classifier, copy the exported `HandTracking\web\model.json` to
`public\cosmic-climb\model.json` and keep `src\handMath.ts` aligned with
`HandTracking\features.py`.

The prototype model was trained on the Apache-2.0-licensed
[Sign Language Digits Dataset](https://github.com/ardamavi/Sign-Language-Digits-Dataset)
by Turkey Ankara Ayranci Anadolu High School students. Their repository cites
Mavi (2020), arXiv:2011.08927.

## Privacy and limitations

Video and hand landmarks remain in the browser and are not recorded or
uploaded by this app. The browser downloads MediaPipe resources from jsDelivr
and Google. The experimental model and its 60% score threshold are not
validated for classroom deployment. The game also supports keyboard input.
Review asset redistribution rights and testing/consent requirements before
publishing or inviting testers.
