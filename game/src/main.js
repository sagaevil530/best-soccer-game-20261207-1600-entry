// Boot and the one loop: input is read once per frame, the match advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and
// the renderer paints what is there. The match moves between five screens:
// title, play, goal, paused and full time.
//
// ?seed=N fixes the match's random numbers. ?shot=start|play|goal|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createSoundBank } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createMatch, PHASE_FULLTIME, PHASE_GOAL, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE, pauseMatch, restartMatch, resumeMatch, startMatch, stepMatch } from './match.js';
import { createRenderer, SCREEN_GOAL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const sounds = createSoundBank();

// A read-only handle for automated play-tests (and for the curious): the
// live match object, so a test can move the ball and read the score.
window.__pocketSoccer = { match, get screen() { return match.phase; } };

function runShot(name) {
  const scene = stageShot(name, match, sounds);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let wasShooting = false;

  function announce(message) {
    status.textContent = message;
  }

  function beginPlay() {
    startMatch(match, sounds);
    screen = SCREEN_PLAY;
    announce('Playing. Azure Sharks against Crimson Foxes. Two minutes.');
  }

  function rematch() {
    restartMatch(match, sounds);
    screen = SCREEN_PLAY;
    announce('Rematch. Playing.');
  }

  /** Screen transitions for one frame's one-shot actions. Returns true when the pass key was pressed. */
  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = sounds.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      rematch();
      return false;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      beginPlay();
      return false;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) {
      rematch();
      return false;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      pauseMatch(match);
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      resumeMatch(match);
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return Boolean(actions & ACTION_PASS);
  }

  function step(passPressed) {
    // A click during play is a pass toward the cursor; a click on a menu
    // screen is the confirm action handled above.
    const click = screen === SCREEN_PLAY ? input.takeClick() : null;
    const move = input.moveDirection();
    const shooting = input.shooting;
    if (!wasShooting && shooting) sounds.unlock();
    wasShooting = shooting;
    const control = {
      x: move.x,
      y: move.y,
      sprint: input.sprint,
      shoot: shooting ? 1 : 0,
      pass: passPressed,
      click,
    };
    stepMatch(match, control, sounds);
    if (match.phase === PHASE_GOAL) screen = SCREEN_GOAL;
    else if (match.phase === PHASE_FULLTIME) screen = SCREEN_OVER;
    else if (match.phase === PHASE_PLAY) screen = SCREEN_PLAY;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are taken exactly once per frame, here, so a press between
    // frames is never lost and never counted twice.
    const passPressed = handleActions(input.takeActions());
    if (screen === SCREEN_TITLE) {
      // The title screen idles: players hold formation, the ball rests.
    } else if (screen === SCREEN_PLAY || screen === SCREEN_GOAL) {
      let stepped = false;
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_GOAL)) {
        step(passPressed && !stepped);
        stepped = true;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen, 1 / 60);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      pauseMatch(match);
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Soccer, the Azure Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
