// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays
// the real match forward from a fresh kickoff for a fixed number of steps,
// steered by the autopilot (the blue side plays itself), so the frame is
// what a short game really looks like and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, PHASE_TITLE, startMatch, stepMatch } from './match.js';
import { autopilotInput } from './ai.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 90;
const END_LIMIT_SECONDS = 130;
const SHOT_STEP = STEP;

/**
 * Run the autopilot for `seconds` of match time (or until the match leaves
 * play), one fixed step at a time.
 */
function runAutopilot(match, seconds, sounds) {
  const steps = Math.floor(seconds / SHOT_STEP);
  for (let index = 0; index < steps; index += 1) {
    if (match.phase !== PHASE_PLAY) break;
    stepMatch(match, autopilotInput(match, match.random), sounds);
  }
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, match, sounds) {
  startMatch(match, null);
  if (name === 'start') {
    match.phase = PHASE_TITLE;
    return { screen: PHASE_TITLE };
  }
  if (name === 'play') {
    // Accumulate 24 seconds of actual play: if a goal goes in on the way,
    // let the celebration finish and keep playing, so the frame is live
    // play and not a goal banner.
    let played = 0;
    while (played < PLAY_SECONDS) {
      if (match.phase === PHASE_PLAY) {
        stepMatch(match, autopilotInput(match, match.random), sounds);
        played += SHOT_STEP;
      } else {
        stepMatch(match, autopilotInput(match, match.random), sounds);
      }
      if (match.phase === PHASE_FULLTIME) break;
    }
    return { screen: PHASE_PLAY };
  }
  if (name === 'goal') {
    // Play until a goal goes in; if neither side scores in the limit, put
    // the ball on the line and let the next step finish it, so the frame
    // always shows a real goal celebration.
    runAutopilot(match, GOAL_LIMIT_SECONDS, sounds);
    if (match.phase !== PHASE_GOAL) {
      // A point-blank rocket the keeper cannot trap: fast enough to beat
      // the capture speed, straight at the far corner.
      match.ball.x = 1200;
      match.ball.y = 400;
      match.ball.vx = 750;
      match.ball.vy = 0;
      match.ball.vz = 0;
      match.ball.z = 0;
      match.owner = null;
      for (let index = 0; index < 40; index += 1) {
        if (match.phase === PHASE_GOAL) break;
        stepMatch(match, autopilotInput(match, match.random), sounds);
      }
    }
    return { screen: PHASE_GOAL };
  }
  // end: play the whole two minutes out to the full-time whistle.
  runAutopilot(match, END_LIMIT_SECONDS, sounds);
  if (match.phase !== PHASE_FULLTIME) {
    match.timeLeft = 0;
    match.phase = PHASE_FULLTIME;
  }
  return { screen: PHASE_FULLTIME };
}
