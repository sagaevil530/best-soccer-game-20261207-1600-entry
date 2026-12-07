// Ball physics: friction, wall and post bounces, goal detection, and the
// capture rules that decide who owns a loose ball. A shot also carries a
// height (z) so it can rise over a defender and dip under the crossbar.
import { BALL, BALL_RADIUS, CROSSBAR_HEIGHT, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_RADIUS } from './config.js';
import { clamp } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_LEFT = 1;
export const EVENT_GOAL_RIGHT = 2;
export const EVENT_POST = 4;
export const EVENT_BOUNCE = 8;

const POSTS = [
  { x: PITCH.x, y: GOAL_MOUTH.top },
  { x: PITCH.x, y: GOAL_MOUTH.bottom },
  { x: PITCH.x + PITCH.width, y: GOAL_MOUTH.top },
  { x: PITCH.x + PITCH.width, y: GOAL_MOUTH.bottom },
];

/** Is the ball inside the goal mouth's vertical band? */
function inMouth(y) {
  return y > GOAL_MOUTH.top && y < GOAL_MOUTH.bottom;
}

/**
 * Advance the ball one step. Returns event flags: a goal either side, a
 * post hit, or a bounce. The ball only counts as a goal while it is below
 * the crossbar; a ball over the bar sails out and is a goal kick instead.
 */
export function stepBall(ball, dt) {
  let events = EVENT_NONE;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 120) {
        ball.vz = -ball.vz * 0.35;
        events |= EVENT_BOUNCE;
      } else {
        ball.vz = 0;
      }
    }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  const drag = speed > 1 ? Math.exp(-(ball.z > 0 ? BALL.friction : BALL.rollFriction) * dt) : 1;
  ball.vx *= drag;
  ball.vy *= drag;
  if (speed < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Top and bottom touchlines.
  if (ball.y < PITCH.y + BALL_RADIUS) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  } else if (ball.y > PITCH.y + PITCH.height - BALL_RADIUS) {
    ball.y = PITCH.y + PITCH.height - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }

  // Goal lines: inside the mouth the ball can cross for a goal; outside it
  // bounces off the wall behind the goal.
  const leftEdge = PITCH.x - GOAL_DEPTH;
  const rightEdge = PITCH.x + PITCH.width + GOAL_DEPTH;
  if (ball.x < PITCH.x + BALL_RADIUS && !inMouth(ball.y)) {
    ball.x = PITCH.x + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * BALL.bounce;
  } else if (ball.x > PITCH.x + PITCH.width - BALL_RADIUS && !inMouth(ball.y)) {
    ball.x = PITCH.x + PITCH.width - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * BALL.bounce;
  }
  if (ball.x < leftEdge) {
    if (inMouth(ball.y) && ball.z < CROSSBAR_HEIGHT) events |= EVENT_GOAL_LEFT;
    else {
      ball.x = leftEdge;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
    }
  } else if (ball.x > rightEdge) {
    if (inMouth(ball.y) && ball.z < CROSSBAR_HEIGHT) events |= EVENT_GOAL_RIGHT;
    else {
      ball.x = rightEdge;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
    }
  }

  // The four posts are solid circles: the ball ricochets off them.
  for (const post of POSTS) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    const min = BALL_RADIUS + 5;
    if (dist > 0 && dist < min && ball.z < CROSSBAR_HEIGHT) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.85;
        ball.vy *= 0.85;
        events |= EVENT_POST;
      }
    }
  }
  return events;
}

/** Launch the ball from (x, y) toward (tx, ty) at a speed, with a lift. */
export function launchBall(ball, x, y, tx, ty, speed, lift) {
  const dx = tx - x;
  const dy = ty - y;
  const length = Math.hypot(dx, dy) || 1;
  ball.x = x;
  ball.y = y;
  ball.vx = (dx / length) * speed;
  ball.vy = (dy / length) * speed;
  ball.vz = lift;
  if (ball.z === undefined) ball.z = 0;
}

/**
 * A player standing over a loose ball traps it when it is slow enough;
 * a fast ball just deflects off them. Returns the capturing player or null.
 */
export function tryCapture(ball, players, owner) {
  if (owner) return owner;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.captureSpeed) return null;
  for (const player of players) {
    const dist = Math.hypot(ball.x - player.x, ball.y - player.y);
    if (dist < PLAYER_RADIUS + BALL_RADIUS + 4) {
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      return player;
    }
  }
  return null;
}

/** Keep a player inside the pitch, sliding along the touchlines. */
export function clampToPitch(player) {
  player.x = clamp(player.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
  player.y = clamp(player.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
}

/**
 * Separate overlapping players so the pack does not collapse into one spot.
 */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
