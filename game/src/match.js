// The match: state machine, clock, scoring, kickoffs, tackles, shots,
// passes and stamina. One fixed-step update per call; the renderer only
// paints what this module decides.
import {
  BALL, GOAL_MOUTH, MATCH_SECONDS, PITCH, PLAYER, PLAYER_RADIUS, STEP, TEAMS,
} from './config.js';
import { clamp, distance, range } from './random.js';
import { createTeams, kickoffSpots, attackGoalCentre, defendGoalCentre } from './teams.js';
import { EVENT_GOAL_LEFT, EVENT_GOAL_RIGHT, EVENT_POST, launchBall, stepBall, tryCapture, clampToPitch, separatePlayers } from './physics.js';
import { choosePassTarget, nearestTo, nearestOpponent, shotSpeed, steerPlayer } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_PAUSED = 'paused';

const GOAL_CELEBRATION = 2.6;
const KICKOFF_PAUSE = 0.8;

function freshBall() {
  return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2, vx: 0, vy: 0, vz: 0, z: 0 };
}

/** A brand-new match, ready for the title screen. */
export function createMatch(random) {
  const match = {
    random,
    players: createTeams(),
    ball: freshBall(),
    owner: null,
    phase: PHASE_TITLE,
    pausedFrom: PHASE_PLAY,
    timeLeft: MATCH_SECONDS,
    score: [0, 0],
    kickoffTeam: 0,
    goalTimer: 0,
    kickoffTimer: 0,
    lastScorer: null,
    lastScorerName: '',
    lastShooter: null,
    goalMessage: '',
    charge: 0,
    charging: false,
    activePlayer: null,
    crowd: 0,
    confetti: [],
    events: [],
    shots: [0, 0],
    passes: [0, 0],
    message: '',
    messageTimer: 0,
  };
  match.activePlayer = nearestTo(0, match.players, match.ball.x, match.ball.y);
  return match;
}

/** Put both teams on their kickoff spots, ball on the centre spot. */
export function resetKickoff(match, team) {
  match.kickoffTeam = team;
  const spots = [kickoffSpots(0), kickoffSpots(1)];
  for (const player of match.players) {
    const spot = spots[player.team][player.index];
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.stamina = 100;
    player.tackleTimer = 0;
    player.targetX = spot.x;
    player.targetY = spot.y;
  }
  match.ball = freshBall();
  match.owner = null;
  match.charge = 0;
  match.charging = false;
  match.activePlayer = nearestTo(0, match.players, match.ball.x, match.ball.y);
}

/** Start a match from the title screen: whistle, kickoff, clock running. */
export function startMatch(match, sounds) {
  match.score = [0, 0];
  match.timeLeft = MATCH_SECONDS;
  match.shots = [0, 0];
  match.passes = [0, 0];
  match.lastScorer = null;
  match.goalMessage = '';
  match.crowd = 0;
  match.confetti = [];
  resetKickoff(match, 0);
  match.phase = PHASE_PLAY;
  match.kickoffTimer = KICKOFF_PAUSE;
  if (sounds) sounds.whistle(false);
}

/** Restart after full time: a fresh match, straight into play. */
export function restartMatch(match, sounds) {
  startMatch(match, sounds);
}

/** Pause a running match; resume returns to play. */
export function pauseMatch(match) {
  if (match.phase !== PHASE_PLAY) return;
  match.pausedFrom = PHASE_PLAY;
  match.phase = PHASE_PAUSED;
}

export function resumeMatch(match) {
  if (match.phase !== PHASE_PAUSED) return;
  match.phase = PHASE_PLAY;
}

function flashMessage(match, text, seconds) {
  match.message = text;
  match.messageTimer = seconds;
}

/** Move a player by a steering direction, with acceleration and stamina. */
function movePlayer(match, player, dirX, dirY, sprint, dt) {
  const tired = player.stamina < 20;
  const wantSprint = sprint && player.stamina > 0 && (dirX !== 0 || dirY !== 0);
  if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  let top = match.owner === player ? PLAYER.dribbleSpeed : PLAYER.maxSpeed;
  if (wantSprint) top = PLAYER.sprintSpeed;
  if (tired) top *= PLAYER.lowStaminaSpeed;
  player.vx += dirX * PLAYER.accel * dt;
  player.vy += dirY * PLAYER.accel * dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > top) {
    player.vx = (player.vx / speed) * top;
    player.vy = (player.vy / speed) * top;
  }
  if (dirX === 0 && dirY === 0) {
    player.vx *= Math.max(0, 1 - 10 * dt);
    player.vy *= Math.max(0, 1 - 10 * dt);
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (dirX !== 0 || dirY !== 0) {
    const length = Math.hypot(dirX, dirY) || 1;
    player.faceX = dirX / length;
    player.faceY = dirY / length;
  }
  clampToPitch(player);
}

/** The ball rides just ahead of its owner while they dribble. */
function dribbleBall(match) {
  const owner = match.owner;
  if (!owner) return;
  const ahead = 16;
  match.ball.x = owner.x + owner.faceX * ahead;
  match.ball.y = owner.y + owner.faceY * ahead;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.ball.z = 0;
}

/** Shoot toward the goal the shooter's team attacks. */
function shootBall(match, player, charge, sounds) {
  const goal = attackGoalCentre(player.team);
  const aimY = goal.y + range(match.random, -55, 55);
  const speed = shotSpeed(clamp(charge, 0.15, 1));
  // Just enough lift to rise over a defender's feet and dip under the
  // crossbar by the time the ball reaches the line.
  const lift = 60 + charge * 140;
  launchBall(match.ball, player.x + player.faceX * 18, player.y + player.faceY * 18, goal.x, aimY, speed, lift);
  match.owner = null;
  match.lastShooter = player;
  match.shots[player.team] += 1;
  if (sounds) sounds.kick(charge);
}

/** Pass to a teammate (or toward a point) along the ground. */
function passBall(match, player, targetX, targetY, sounds) {
  launchBall(match.ball, player.x, player.y, targetX, targetY, BALL.passSpeed, 0);
  match.owner = null;
  match.passes[player.team] += 1;
  if (sounds) sounds.pass();
}

/** A defender close to the carrier can win the ball with a tackle. */
function tryTackles(match) {
  const carrier = match.owner;
  if (!carrier) return;
  for (const player of match.players) {
    if (player.team === carrier.team || player.tackleTimer > 0) continue;
    const dist = distance(player.x, player.y, carrier.x, carrier.y);
    if (dist < PLAYER_RADIUS * 2 + 4) {
      // One attempt per cooldown: a mistimed tackle lets the carrier go.
      player.tackleTimer = PLAYER.tackleCooldown;
      if (match.random() < 0.55) {
        match.owner = player;
        match.ball.x = player.x;
        match.ball.y = player.y;
        flashMessage(match, `${player.name} wins it back!`, 1.2);
      }
      return;
    }
  }
}

/** Confetti burst over the goal that was just scored in. */
function burstConfetti(match, goalX) {
  const colours = ['#ffd94d', '#2f7fe0', '#e0403c', '#ffffff', '#7be495'];
  for (let i = 0; i < 90; i += 1) {
    match.confetti.push({
      x: goalX + range(match.random, -60, 60),
      y: 120 + range(match.random, -40, 40),
      vx: range(match.random, -90, 90),
      vy: range(match.random, 20, 160),
      size: range(match.random, 4, 9),
      colour: colours[Math.floor(match.random() * colours.length)],
      spin: range(match.random, -6, 6),
      angle: range(match.random, 0, Math.PI * 2),
      life: range(match.random, 1.4, 2.4),
    });
  }
}

function onGoal(match, scoringTeam, sounds) {
  match.score[scoringTeam] += 1;
  match.lastScorer = scoringTeam;
  const scorer = match.lastShooter;
  match.lastScorerName = scorer ? scorer.name : TEAMS[scoringTeam].name;
  match.goalMessage = `GOAL! ${TEAMS[scoringTeam].name} ${match.score[0]} - ${match.score[1]}`;
  match.phase = PHASE_GOAL;
  match.goalTimer = GOAL_CELEBRATION;
  match.crowd = 1;
  const goal = attackGoalCentre(scoringTeam);
  burstConfetti(match, goal.x);
  if (sounds) sounds.cheer();
}

/** One fixed step of the match. Input is the human (or autopilot) control. */
export function stepMatch(match, input, sounds) {
  if (match.phase === PHASE_GOAL) {
    match.goalTimer -= STEP;
    match.crowd = Math.max(0, match.crowd - STEP * 0.25);
    updateConfetti(match, STEP);
    if (match.goalTimer <= 0) {
      resetKickoff(match, 1 - match.lastScorer);
      match.phase = PHASE_PLAY;
      match.kickoffTimer = KICKOFF_PAUSE;
    }
    return;
  }
  if (match.phase !== PHASE_PLAY) return;
  if (match.kickoffTimer > 0) {
    match.kickoffTimer -= STEP;
  }
  match.timeLeft = Math.max(0, match.timeLeft - STEP);
  if (match.messageTimer > 0) match.messageTimer -= STEP;
  match.crowd = Math.max(0, match.crowd - STEP * 0.1);
  updateConfetti(match, STEP);

  // The ball carrier is whoever trapped it last; a loose ball can be won.
  if (!match.owner) {
    const caught = tryCapture(match.ball, match.players, null);
    if (caught) match.owner = caught;
  }

  // Switch control to the blue outfield player nearest the ball whenever
  // the ball changes hands or the active player is beaten.
  const nearestBlue = nearestTo(0, match.players, match.ball.x, match.ball.y);
  if (nearestBlue && nearestBlue.role !== 'keeper') {
    const activeFar = !match.activePlayer || distance(match.activePlayer.x, match.activePlayer.y, match.ball.x, match.ball.y) > 320;
    const ballLoose = !match.owner;
    if (ballLoose || activeFar || (match.owner && match.owner.team === 1)) {
      match.activePlayer = nearestBlue;
    }
  }

  // Human-controlled player: steer, charge a shot, pass on click or K.
  const active = match.activePlayer;
  if (active) {
    movePlayer(match, active, input.x, input.y, input.sprint, STEP);
    if (match.owner === active) {
      if (input.shoot > 0) {
        match.charging = true;
        match.charge = Math.min(1, match.charge + STEP / 0.8);
      } else if (match.charging) {
        shootBall(match, active, match.charge, sounds);
        match.charging = false;
        match.charge = 0;
      }
      if (input.pass) {
        const target = choosePassTarget(active, match.players);
        if (target) passBall(match, active, target.x, target.y, sounds);
        match.charging = false;
        match.charge = 0;
      }
      if (input.click) {
        passBall(match, active, input.click.x, input.click.y, sounds);
        match.charging = false;
        match.charge = 0;
      }
    } else {
      match.charging = false;
      match.charge = 0;
    }
  }

  // Everyone else plays their AI: keepers, defenders, forwards, and the
  // red team in full. AI decisions refresh on a short timer each.
  for (const player of match.players) {
    if (player.tackleTimer > 0) player.tackleTimer -= STEP;
    if (player === active) continue;
    player.decideTimer -= STEP;
    if (player.decideTimer <= 0) {
      player.decideTimer = 0.12 + match.random() * 0.15;
      const intent = steerPlayer(player, match, match.random);
      player.targetX = player.x + intent.x * 60;
      player.targetY = player.y + intent.y * 60;
      player.wantSprint = intent.sprint;
      player.wantShoot = intent.shoot;
      player.wantPass = intent.pass;
      player.wantClear = intent.clear;
    }
    const dx = player.targetX - player.x;
    const dy = player.targetY - player.y;
    const dist = Math.hypot(dx, dy);
    const dirX = dist > 8 ? dx / dist : 0;
    const dirY = dist > 8 ? dy / dist : 0;
    movePlayer(match, player, dirX, dirY, player.wantSprint, STEP);
    if (match.owner === player) {
      if (player.wantShoot) {
        shootBall(match, player, player.wantShoot, sounds);
        player.wantShoot = 0;
      } else if (player.wantPass) {
        const target = choosePassTarget(player, match.players);
        if (target) passBall(match, player, target.x, target.y, sounds);
        player.wantPass = false;
      } else if (player.wantClear) {
        const goal = attackGoalCentre(player.team);
        launchBall(match.ball, player.x, player.y, goal.x, (GOAL_MOUTH.top + GOAL_MOUTH.bottom) / 2, BALL.clearanceSpeed, 140);
        match.owner = null;
        player.wantClear = false;
        if (sounds) sounds.kick(0.5);
      }
    }
  }

  tryTackles(match);
  dribbleBall(match);
  if (!match.owner) {
    const events = stepBall(match.ball, STEP);
    if (events & EVENT_POST && sounds) sounds.post();
    if (events & EVENT_GOAL_LEFT) onGoal(match, 1, sounds);
    else if (events & EVENT_GOAL_RIGHT) onGoal(match, 0, sounds);
  }
  separatePlayers(match.players);

  if (match.timeLeft <= 0 && match.phase === PHASE_PLAY) {
    match.phase = PHASE_FULLTIME;
    match.crowd = 0.7;
    if (sounds) sounds.whistle(true);
  }
}

function updateConfetti(match, dt) {
  for (const piece of match.confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 60 * dt;
    piece.angle += piece.spin * dt;
    piece.life -= dt;
  }
  match.confetti = match.confetti.filter((piece) => piece.life > 0 && piece.y < 720);
}

/** Clock text, MM:SS, counting down. */
export function clockText(match) {
  const total = Math.ceil(match.timeLeft);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** One-line result for the full-time screen. */
export function resultText(match) {
  if (match.score[0] > match.score[1]) return `${TEAMS[0].name} WIN!`;
  if (match.score[1] > match.score[0]) return `${TEAMS[1].name} WIN!`;
  return 'IT IS A DRAW!';
}

export { STEP };
