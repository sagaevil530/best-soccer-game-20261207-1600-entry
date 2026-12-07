// Team AI: keepers hold their line and rush loose balls, defenders press
// and mark, forwards make runs. The same steering drives the red team, the
// blue teammates, and the autopilot that plays the blue side for screenshots.
import { AI, BALL, PITCH, PLAYER, TEAMS } from './config.js';
import { clamp, distance } from './random.js';
import { attackGoalCentre, defendGoalCentre } from './teams.js';

/** The nearest player of a team to a point. */
export function nearestTo(team, players, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team !== team) continue;
    const dist = distance(player.x, player.y, x, y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** The nearest opponent to a player. */
export function nearestOpponent(player, players) {
  return nearestTo(1 - player.team, players, player.x, player.y);
}

/**
 * Where an outfield player should stand when their team does not have the
 * ball: between their home spot and the ball, shifted toward their own goal.
 */
export function defensiveSpot(player, ball) {
  const goal = defendGoalCentre(player.team);
  const shift = 0.35;
  const x = player.homeX + (ball.x - player.homeX) * shift * 0.5;
  const y = player.homeY + (ball.y - player.homeY) * shift * 0.5;
  const gx = goal.x + (x - goal.x) * 0.7;
  return { x: gx, y };
}

/**
 * Where a teammate should stand when their team has the ball: pushed up
 * toward the attack, spread wide, ready for a pass.
 */
export function supportSpot(player, ball) {
  const goal = attackGoalCentre(player.team);
  const spread = player.index % 2 === 0 ? -1 : 1;
  const x = clamp(player.homeX + (goal.x - player.homeX) * 0.45, PITCH.x + 40, PITCH.x + PITCH.width - 40);
  const y = clamp(ball.y + spread * 130, PITCH.y + 50, PITCH.y + PITCH.height - 50);
  return { x, y };
}

/**
 * Pick the best pass target for a carrier: the teammate furthest upfield
 * who is not tightly marked, preferring one ahead of the ball.
 */
export function choosePassTarget(carrier, players) {
  const goal = attackGoalCentre(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const player of players) {
    if (player.team !== carrier.team || player === carrier) continue;
    const forward = (goal.x - carrier.x) * (player.x - carrier.x) > 0 ? 1 : 0;
    const marker = nearestOpponent(player, players);
    const marking = marker ? distance(marker.x, marker.y, player.x, player.y) : 999;
    const upfield = Math.abs(goal.x - player.x) < Math.abs(goal.x - carrier.x) ? 60 : 0;
    const score = forward * 80 + Math.min(marking, 200) + upfield - distance(carrier.x, carrier.y, player.x, player.y) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = player;
    }
  }
  return best;
}

/**
 * Steer one AI player for a step. Returns {x, y} movement direction and
 * whether the player wants to sprint. The match loop applies the movement
 * and handles shooting, passing and tackling from the returned intent.
 */
export function steerPlayer(player, world, random) {
  const { ball, players, owner } = world;
  const myGoal = defendGoalCentre(player.team);
  const theirGoal = attackGoalCentre(player.team);
  const hasBall = owner === player;
  const myTeamHasBall = owner && owner.team === player.team;

  // Goalkeeper: hold the line, shuffle with the ball, rush a loose ball
  // that comes close, and clear it upfield when it is trapped.
  if (player.role === 'keeper') {
    const ballNear = distance(ball.x, ball.y, myGoal.x, myGoal.y) < AI.keeperRushRange;
    const loose = !owner && ballNear;
    if (loose) return moveToward(player, ball.x, ball.y, 1);
    const guardX = myGoal.x + (TEAMS[player.team].attackX === 1 ? -26 : 26);
    const guardY = clamp(ball.y, 300, 420);
    if (hasBall) return { x: 0, y: 0, sprint: false, clear: true };
    return moveToward(player, guardX, guardY, 0.9);
  }

  // With the ball: dribble at goal, shoot in range, pass when pressed.
  if (hasBall) {
    const distToGoal = distance(player.x, player.y, theirGoal.x, theirGoal.y);
    const presser = nearestOpponent(player, players);
    const pressed = presser && distance(presser.x, presser.y, player.x, player.y) < AI.passPressureRange;
    if (distToGoal < AI.shootRange && random() < 0.65) return { x: 0, y: 0, sprint: false, shoot: 0.7 + random() * 0.3 };
    if (pressed && random() < 0.35) return { x: 0, y: 0, sprint: false, pass: true };
    const aimY = theirGoal.y + (random() - 0.5) * 60;
    return moveToward(player, theirGoal.x, aimY, 1);
  }

  // Teammate of the carrier: make a run or offer a passing lane.
  if (myTeamHasBall) {
    const spot = supportSpot(player, ball);
    const carrierNearGoal = distance(owner.x, owner.y, theirGoal.x, theirGoal.y) < 260;
    if (carrierNearGoal && player.role === 'forward') {
      return moveToward(player, theirGoal.x - TEAMS[player.team].attackX * 120, theirGoal.y + (player.index % 2 === 0 ? -50 : 50), 0.95);
    }
    return moveToward(player, spot.x, spot.y, AI.supportSpeed);
  }

  // Defending: the closest outfield player presses the carrier, the rest
  // drop into their defensive spots and mark the nearest forward.
  const chaser = nearestOutfield(player.team, players, ball.x, ball.y);
  if (chaser === player) {
    const target = owner || ball;
    return moveToward(player, target.x, target.y, AI.chaseSpeed);
  }
  const spot = defensiveSpot(player, ball);
  return moveToward(player, spot.x, spot.y, AI.supportSpeed);
}

/** The nearest outfield (non-keeper) player of a team to a point. */
function nearestOutfield(team, players, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team !== team || player.role === 'keeper') continue;
    const dist = distance(player.x, player.y, x, y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** A movement intent toward a point, stopping once close enough. */
function moveToward(player, tx, ty, speedFactor) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 12) return { x: 0, y: 0, sprint: false };
  return { x: dx / dist, y: dy / dist, sprint: speedFactor > 0.95 && dist > 120 };
}

/**
 * The screenshot autopilot: plays the blue side like a keen beginner —
 * chase the ball, dribble at goal, shoot in range, pass when crowded.
 * Returns the same input shape the human input gives the match loop.
 */
export function autopilotInput(world, random) {
  const active = world.activePlayer;
  const { ball, owner } = world;
  const theirGoal = attackGoalCentre(0);
  const input = { x: 0, y: 0, sprint: false, shoot: 0, pass: false };
  if (!active) return input;
  if (owner === active) {
    const distToGoal = distance(active.x, active.y, theirGoal.x, theirGoal.y);
    const presser = nearestOpponent(active, world.players);
    const pressed = presser && distance(presser.x, presser.y, active.x, active.y) < 80;
    if (distToGoal < 280) {
      input.shoot = 0.85;
      return input;
    }
    if (pressed && distToGoal > 200 && random() < 0.5) {
      input.pass = true;
      return input;
    }
    const dir = moveToward(active, theirGoal.x, theirGoal.y + (random() - 0.5) * 40, 1);
    input.x = dir.x;
    input.y = dir.y;
    input.sprint = dir.sprint;
    return input;
  }
  const dir = moveToward(active, ball.x, ball.y, 1);
  input.x = dir.x;
  input.y = dir.y;
  input.sprint = dir.sprint;
  return input;
}

/** Expose the ball's launch speed constant for the match loop's shots. */
export function shotSpeed(charge) {
  return BALL.minShotSpeed + (BALL.maxShotSpeed - BALL.minShotSpeed) * charge;
}

export { PLAYER };
