import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Unity, useUnityContext } from 'react-unity-webgl';
import { DigitModel, landmarkFeatures, predict } from './handMath';
import { HOLD_MS, newGate, observe, setQuestion } from './holdGate';
import aslNumbers from './asl-numbers.png';

const ASSET_ROOT = new URL(`${import.meta.env.BASE_URL}cosmic-climb/`, document.baseURI).href;

const MEDIA_PIPE_MODULE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs';
const MEDIA_PIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

interface QuestionEvent {
  state: 'ready' | 'closed' | 'wrong';
  questionId: number;
}

export default function CosmicClimb() {
  const { unityProvider, isLoaded, loadingProgression, initialisationError, sendMessage, UNSAFE__unityInstance, UNSAFE__detachAndUnloadImmediate } = useUnityContext({
    loaderUrl: `${ASSET_ROOT}Build/CosmicClimb.loader.js`,
    dataUrl: `${ASSET_ROOT}Build/CosmicClimb.data`,
    frameworkUrl: `${ASSET_ROOT}Build/CosmicClimb.framework.js`,
    codeUrl: `${ASSET_ROOT}Build/CosmicClimb.wasm`,
  });
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<HandLandmarker | null>(null);
  const animationRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const gateRef = useRef(newGate());
  const [cameraStatus, setCameraStatus] = useState('Camera off. You can also use the keyboard.');
  const [prediction, setPrediction] = useState('No prediction');
  const [progress, setProgress] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [gameReady, setGameReady] = useState(false);
  const [questionStatus, setQuestionStatus] = useState('Start the game to begin.');

  const releaseCamera = useCallback(() => {
    generationRef.current++;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    detectorRef.current?.close();
    detectorRef.current = null;
    // Preserve the question ID, but require a new hold after restarting the camera.
    setQuestion(gateRef.current, gateRef.current.questionId);
  }, []);

  const stopCamera = useCallback((message: string) => {
    releaseCamera();
    setCameraActive(false);
    setStarting(false);
    setProgress(0);
    setPrediction('No prediction');
    setCameraStatus(message);
  }, [releaseCamera]);

  useEffect(() => {
    const onQuestion = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as QuestionEvent;
      if (!detail || !Number.isInteger(detail.questionId)) return;
      if (detail.state === 'ready') {
        setQuestion(gateRef.current, detail.questionId);
        setProgress(0);
        setQuestionStatus(`Hold a digit for ${HOLD_MS / 1000} seconds.`);
      } else if (detail.state === 'closed' && gateRef.current.questionId === detail.questionId) {
        setQuestion(gateRef.current, null);
        setProgress(0);
        setQuestionStatus('Correct! Get ready for the next problem.');
      } else if (detail.state === 'wrong' && gateRef.current.questionId === detail.questionId) {
        setProgress(0);
        setQuestionStatus('Try another digit or lower your hand to retry.');
      }
    };
    window.addEventListener('cosmic-climb-question', onQuestion);
    return () => window.removeEventListener('cosmic-climb-question', onQuestion);
  }, []);

  useEffect(() => {
    if (isLoaded && UNSAFE__unityInstance) {
      sendMessage('GameManager', 'SetCameraMode', 1);
      setGameReady(true);
    } else {
      setGameReady(false);
    }
  }, [isLoaded, UNSAFE__unityInstance, sendMessage]);

  useEffect(() => {
    if (!UNSAFE__unityInstance) return;
    return () => {
      UNSAFE__detachAndUnloadImmediate().catch((error) => console.error('Unable to unload Cosmic Climb:', error));
    };
  }, [UNSAFE__unityInstance, UNSAFE__detachAndUnloadImmediate]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopCamera('Camera stopped because the page was hidden.');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      releaseCamera();
    };
  }, [releaseCamera, stopCamera]);

  const startCamera = async () => {
    const run = ++generationRef.current;
    setStarting(true);
    setCameraStatus('Loading the hand model and requesting camera access...');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.');
      const response = await fetch(`${ASSET_ROOT}model.json`);
      if (!response.ok) throw new Error('Digit model is unavailable.');
      const model: DigitModel = await response.json();
      const { FilesetResolver, HandLandmarker }: typeof import('@mediapipe/tasks-vision') =
        await import(/* @vite-ignore */ MEDIA_PIPE_MODULE);
      const vision = await FilesetResolver.forVisionTasks(MEDIA_PIPE_WASM);
      const detector = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: HAND_MODEL },
        runningMode: 'VIDEO',
        numHands: 1,
      });
      if (run !== generationRef.current) {
        detector.close();
        return;
      }
      detectorRef.current = detector;
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (run !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (run === generationRef.current) stopCamera('Camera disconnected.');
      });
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview is unavailable.');
      video.srcObject = stream;
      await video.play();
      if (run !== generationRef.current) return;
      setCameraActive(true);
      setStarting(false);
      setCameraStatus('Camera on. Show one hand.');
      let lastVideoTime = -1;

      const render = (now: number) => {
        try {
          if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const result = detector.detectForVideo(video, now);
            const output = result.landmarks.length
              ? predict(model, landmarkFeatures(result.landmarks[0], video.videoWidth, video.videoHeight))
              : null;
            setPrediction(output ? `Prediction: ${output.digit} (model score ${(output.score * 100).toFixed(0)}%)` : 'No hand detected');
            const next = observe(gateRef.current, output, now);
            setProgress(next.progress);
            if (next.answer) sendMessage('GameManager', 'SubmitCameraAnswer', JSON.stringify(next.answer));
          }
          animationRef.current = requestAnimationFrame(render);
        } catch (error) {
          stopCamera(`Prediction failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      };
      animationRef.current = requestAnimationFrame(render);
    } catch (error) {
      if (run === generationRef.current) {
        stopCamera(`Unable to start camera: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };

  return (
    <main>
      <header className='page-header'>
        <p className='eyebrow'><span aria-hidden='true'>✦</span> ASL Aspire <span className='eyebrow-divider'>/</span> Mission control</p>
        <div className='title-row'>
          <div>
            <h1 className='page-heading'>Cosmic Climb</h1>
            <p className='subtitle'>Sign your way to the stars.</p>
          </div>
          <span className='beta-badge'>Beta mission</span>
        </div>
      </header>
      <div className='mission-note'>
        <span className='note-icon' aria-hidden='true'>✦</span>
        <p>Cosmic Climb uses hand-tracking technology to recognize your hand gestures for gameplay. For this beta, only right hand gestures are supported. Answer questions and fuel your rocket by holding up the corresponding digit with your right hand!</p>
      </div>
      {initialisationError && <p className='error' role='alert'>Unable to load the game: {initialisationError.message}</p>}
      {!isLoaded && !initialisationError && <p className='loading'>Loading game: {Math.round(loadingProgression * 100)}%</p>}
      <div className='game-layout'>
        <section className='game-section' aria-label='Cosmic Climb game'>
          <div className='section-label'><span aria-hidden='true'>✦</span> Flight deck <span className='section-label-detail'>Game window</span></div>
          <div className='game' style={{ pointerEvents: gameReady ? 'auto' : 'none' }}>
            <Unity unityProvider={unityProvider} style={{ width: '100%', aspectRatio: '16 / 10', display: 'block' }} />
          </div>
        </section>
        <aside className='sidebar'>
          <section className='panel camera'>
            <div className='panel-heading'>
              <div>
                <p className='panel-kicker'>Mission controls</p>
                <h2 className='camera-heading'>Camera input</h2>
              </div>
              <span className={`status-dot${cameraActive ? ' active' : ''}`} aria-hidden='true' />
            </div>
            <p className='camera-status' aria-live='polite'>{cameraStatus}</p>
            <div className='controls'>
              <button className='button-primary' type='button' onClick={startCamera} disabled={!gameReady || cameraActive || starting}>Start camera</button>
              <button className='button-secondary' type='button' onClick={() => stopCamera('Camera off. You can also use the keyboard.')} disabled={!cameraActive && !starting}>Stop camera</button>
            </div>
            <video ref={videoRef} playsInline muted aria-label='Camera preview' />
            <div className='prediction-panel'>
              <p className='prediction'>{prediction}</p>
              <p className='question-status' aria-live='polite'>{questionStatus}</p>
              <progress value={progress} max={1} aria-label={`${HOLD_MS / 1000}-second answer hold progress`} />
              <p className='small'>Hold a recognized digit for {HOLD_MS / 1000} seconds. Change the digit or lower your hand after an attempt.</p>
            </div>
            <p className='privacy-note'>Video stays in your browser and is not stored anywhere.</p>
          </section>
          <section className='panel reference' aria-labelledby='reference-heading'>
            <p className='panel-kicker'>Your field guide</p>
            <h2 id='reference-heading'>ASL numbers</h2>
            <p className='reference-intro'>Need a hand? Use this guide for digits 0–9 during your mission.</p>
            <a href={aslNumbers} target='_blank' rel='noreferrer' aria-label='Open ASL numbers reference image in a new tab'>
              <img src={aslNumbers} alt='American Sign Language numbers reference chart illustrating hand signs for 0 through 10.' />
            </a>
            <p className='reference-caption'>Select the chart to view it full size. Chart includes 10; the game uses digits 0–9.</p>
          </section>
        </aside>
      </div>
      <footer>Made for curious minds <span aria-hidden='true'>✦</span> Cosmic Climb beta</footer>
    </main>
  );
}
