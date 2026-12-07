// Drawing only: the match state and the current screen in, pixels out.
// The 1280x720 pitch is scaled to fit the window and centred. Flat colours,
// canvas text for the HUD and the panels, and a crowd of dots that jumps
// when a goal goes in.
import { FIELD, FONT, GOAL_DEPTH, GOAL_MOUTH, PALETTE, PITCH, PLAYER_RADIUS, BALL_RADIUS, TEAMS } from './config.js';
import { clockText, resultText, PHASE_FULLTIME, PHASE_GOAL, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE } from './match.js';
import { createRandom, range } from './random.js';

export const SCREEN_TITLE = PHASE_TITLE;
export const SCREEN_PLAY = PHASE_PLAY;
export const SCREEN_GOAL = PHASE_GOAL;
export const SCREEN_PAUSED = PHASE_PAUSED;
export const SCREEN_OVER = PHASE_FULLTIME;

/** Crowd dots in the stands above and below the pitch, seeded once. */
function buildCrowd(random) {
  const dots = [];
  for (let i = 0; i < 260; i += 1) {
    const top = i % 2 === 0;
    dots.push({
      x: range(random, 30, FIELD.width - 30),
      y: top ? range(random, 12, 62) : range(random, 668, 708),
      colour: ['#ffd94d', '#ff8a5c', '#7be495', '#8ecbff', '#ff6b9d', '#f4f8f4'][Math.floor(random() * 6)],
      phase: random() * Math.PI * 2,
      size: range(random, 2.5, 4.5),
    });
  }
  return dots;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = buildCrowd(createRandom(20261207));
  const fonts = new Map();
  let time = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function text(value, x, y, size, colour, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = colour;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawCrowd(match) {
    const bounce = match.crowd;
    for (const dot of crowd) {
      const jump = bounce > 0 ? Math.abs(Math.sin(time * 9 + dot.phase)) * 10 * bounce : 0;
      context.fillStyle = dot.colour;
      context.beginPath();
      context.arc(dot.x, dot.y - jump, dot.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Striped grass.
    for (let i = 0; i < 8; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / 8, PITCH.y, PITCH.width / 8, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const boxX = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 168;
      const sixX = side === 0 ? PITCH.x : PITCH.x + PITCH.width - 72;
      context.strokeRect(boxX, PITCH.y + 118, 168, PITCH.height - 236);
      context.strokeRect(sixX, PITCH.y + 198, 72, PITCH.height - 396);
      const spotX = side === 0 ? PITCH.x + 118 : PITCH.x + PITCH.width - 118;
      context.beginPath();
      context.arc(spotX, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const cyTop = PITCH.y;
      const cyBottom = PITCH.y + PITCH.height;
      context.beginPath();
      context.arc(cx, cyTop, 18, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(cx, cyBottom, 18, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      context.stroke();
    }
  }

  function drawGoal(side) {
    const x = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.width;
    const top = GOAL_MOUTH.top;
    const bottom = GOAL_MOUTH.bottom;
    // Net: pale mesh behind the mouth.
    context.fillStyle = 'rgba(223, 233, 223, 0.28)';
    context.fillRect(x, top, GOAL_DEPTH, bottom - top);
    context.strokeStyle = 'rgba(223, 233, 223, 0.7)';
    context.lineWidth = 1;
    for (let gx = x; gx <= x + GOAL_DEPTH; gx += 8) {
      context.beginPath();
      context.moveTo(gx, top);
      context.lineTo(gx, bottom);
      context.stroke();
    }
    for (let gy = top; gy <= bottom; gy += 10) {
      context.beginPath();
      context.moveTo(x, gy);
      context.lineTo(x + GOAL_DEPTH, gy);
      context.stroke();
    }
    // Posts and crossbar.
    context.fillStyle = PALETTE.post;
    context.fillRect(PITCH.x + (side === 0 ? -4 : -2), top - 4, 6, 8);
    context.fillRect(PITCH.x + (side === 0 ? -4 : -2), bottom - 4, 6, 8);
    context.fillRect(x, top - 4, GOAL_DEPTH, 4);
  }

  function drawPlayer(player, isActive, isOwner) {
    const team = TEAMS[player.team];
    const shadow = 3;
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(player.x, player.y + PLAYER_RADIUS + 2, PLAYER_RADIUS, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Active-player ring so the eye finds who you control.
    if (isActive) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER_RADIUS + 7, 0, Math.PI * 2);
      context.stroke();
    }
    // Body: shirt circle, darker ring, shorts stripe, head.
    context.fillStyle = team.shirt;
    context.beginPath();
    context.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = team.shirtDark;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(player.x, player.y, PLAYER_RADIUS - 1, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = team.shorts;
    context.beginPath();
    context.arc(player.x, player.y + 5, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2b1d12';
    context.beginPath();
    context.arc(player.x + player.faceX * 3, player.y - 4 + player.faceY * 3, 4.5, 0, Math.PI * 2);
    context.fill();
    // Shirt number.
    text(String(player.number), player.x, player.y + 4, 13, PALETTE.white, 'center', '700');
    // Stamina bar under the active player.
    if (isActive) {
      const width = 44;
      const stamina = player.stamina / 100;
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.fillRect(player.x - width / 2, player.y + PLAYER_RADIUS + 8, width, 6);
      context.fillStyle = stamina > 0.35 ? '#7be495' : '#ffb84d';
      context.fillRect(player.x - width / 2, player.y + PLAYER_RADIUS + 8, width * stamina, 6);
    }
    // Ball-owner marker: a small gold dot above the carrier.
    if (isOwner) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(player.x, player.y - PLAYER_RADIUS - 8, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    void shadow;
  }

  function drawBall(match) {
    const ball = match.ball;
    const lift = ball.z;
    // Shadow stays on the turf; the ball rises above it.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + BALL_RADIUS, BALL_RADIUS + 2, 4, 0, 0, Math.PI * 2);
    context.fill();
    const scale = 1 + lift / 260;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, BALL_RADIUS * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#9aa39a';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, BALL_RADIUS * scale, 0, Math.PI * 2);
    context.stroke();
    // Classic pentagon patches so the ball reads at speed.
    context.fillStyle = PALETTE.ballPanel;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 3.2 * scale, 0, Math.PI * 2);
    context.fill();
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 + time * 0.4;
      context.beginPath();
      context.arc(ball.x + Math.cos(angle) * 5.5 * scale, ball.y - lift + Math.sin(angle) * 5.5 * scale, 1.8 * scale, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawConfetti(match) {
    for (const piece of match.confetti) {
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.fillStyle = piece.colour;
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      context.restore();
    }
  }

  function drawScoreboard(match) {
    const cx = FIELD.width / 2;
    const panelW = 460;
    const panelH = 56;
    const x = cx - panelW / 2;
    const y = 14;
    context.fillStyle = PALETTE.hud;
    context.fillRect(x, y, panelW, panelH);
    context.strokeStyle = PALETTE.hudEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, panelW, panelH);
    // Team colour chips.
    context.fillStyle = TEAMS[0].shirt;
    context.fillRect(x + 14, y + 14, 26, 28);
    context.fillStyle = TEAMS[1].shirt;
    context.fillRect(x + panelW - 40, y + 14, 26, 28);
    text(TEAMS[0].short, x + 48, y + 36, 22, PALETTE.text, 'left', '800');
    text(TEAMS[1].short, x + panelW - 48, y + 36, 22, PALETTE.text, 'right', '800');
    text(`${match.score[0]}  -  ${match.score[1]}`, cx, y + 37, 28, PALETTE.gold, 'center', '800');
    // Clock, right of the board.
    context.fillStyle = PALETTE.hud;
    context.fillRect(x + panelW + 10, y, 108, panelH);
    context.strokeStyle = PALETTE.hudEdge;
    context.strokeRect(x + panelW + 10, y, 108, panelH);
    text(clockText(match), x + panelW + 64, y + 37, 26, PALETTE.text, 'center', '800');
    // Match label, left of the board.
    text('AZURE CUP', x - 16, y + 24, 15, PALETTE.muted, 'right', '700');
    text('2:00 MATCH', x - 16, y + 44, 13, PALETTE.muted, 'right');
  }

  function drawCharge(match) {
    if (!match.charging) return;
    const width = 220;
    const x = FIELD.width / 2 - width / 2;
    const y = FIELD.height - 46;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 8, y - 8, width + 16, 34);
    context.fillStyle = '#234d31';
    context.fillRect(x, y, width, 18);
    const gradient = context.createLinearGradient(x, y, x + width, y);
    gradient.addColorStop(0, '#7be495');
    gradient.addColorStop(0.6, '#ffd94d');
    gradient.addColorStop(1, '#ff5c4d');
    context.fillStyle = gradient;
    context.fillRect(x, y, width * match.charge, 18);
    text('SHOT POWER', FIELD.width / 2, y - 12, 13, PALETTE.text, 'center', '700');
  }

  function drawHints() {
    text('WASD / Arrows move · Hold SPACE to charge a shot · K or CLICK to pass · SHIFT sprint · P pause · R restart · M mute', FIELD.width / 2, FIELD.height - 8, 13, PALETTE.muted, 'center');
  }

  function panel(width, height) {
    const x = FIELD.width / 2 - width / 2;
    const y = FIELD.height / 2 - height / 2;
    context.fillStyle = 'rgba(8, 26, 14, 0.92)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.hudEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    return { x, y, width, height };
  }

  function drawTitle(match) {
    const box = panel(640, 380);
    text('POCKET SOCCER', FIELD.width / 2, box.y + 78, 58, PALETTE.gold, 'center', '900');
    text('— THE AZURE CUP —', FIELD.width / 2, box.y + 112, 20, PALETTE.text, 'center', '700');
    text('Azure Sharks  vs  Crimson Foxes', FIELD.width / 2, box.y + 158, 24, PALETTE.text, 'center', '700');
    context.fillStyle = TEAMS[0].shirt;
    context.beginPath();
    context.arc(FIELD.width / 2 - 252, box.y + 150, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = TEAMS[1].shirt;
    context.beginPath();
    context.arc(FIELD.width / 2 + 252, box.y + 150, 12, 0, Math.PI * 2);
    context.fill();
    text('First to the final whistle wins. 2-minute match, 5-a-side.', FIELD.width / 2, box.y + 200, 17, PALETTE.muted, 'center');
    text('Move with WASD or the arrow keys. Hold SPACE to charge', FIELD.width / 2, box.y + 232, 17, PALETTE.muted, 'center');
    text('a shot, release to shoot. K or a mouse click passes.', FIELD.width / 2, box.y + 256, 17, PALETTE.muted, 'center');
    text('SHIFT sprints (watch stamina). P pauses, R restarts, M mutes.', FIELD.width / 2, box.y + 280, 17, PALETTE.muted, 'center');
    text('PRESS SPACE OR CLICK TO KICK OFF', FIELD.width / 2, box.y + 330, 20, PALETTE.white, 'center', '800');
  }

  function drawGoalBanner(match) {
    context.fillStyle = 'rgba(8, 26, 14, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('GOAL!', FIELD.width / 2, 300, 92, PALETTE.gold, 'center', '900');
    text(match.goalMessage, FIELD.width / 2, 350, 30, PALETTE.white, 'center', '800');
    text(`${match.lastScorerName} finds the net — the crowd is on its feet`, FIELD.width / 2, 388, 18, PALETTE.muted, 'center');
  }

  function drawFullTime(match) {
    const box = panel(620, 360);
    text('FULL TIME', FIELD.width / 2, box.y + 72, 48, PALETTE.gold, 'center', '900');
    text(resultText(match), FIELD.width / 2, box.y + 118, 28, PALETTE.white, 'center', '800');
    text(`${TEAMS[0].name}  ${match.score[0]}  —  ${match.score[1]}  ${TEAMS[1].name}`, FIELD.width / 2, box.y + 168, 26, PALETTE.text, 'center', '700');
    text(`Shots   ${match.shots[0]} — ${match.shots[1]}      Passes   ${match.passes[0]} — ${match.passes[1]}`, FIELD.width / 2, box.y + 212, 18, PALETTE.muted, 'center');
    const winner = match.score[0] === match.score[1] ? null : match.score[0] > match.score[1] ? 0 : 1;
    text(winner === null ? 'Honours even — run it back for a winner.' : `${TEAMS[winner].name} lift the Azure Cup!`, FIELD.width / 2, box.y + 252, 18, PALETTE.muted, 'center');
    text('PRESS R OR SPACE FOR A REMATCH', FIELD.width / 2, box.y + 312, 20, PALETTE.white, 'center', '800');
  }

  function drawPaused() {
    const box = panel(420, 200);
    text('PAUSED', FIELD.width / 2, box.y + 82, 44, PALETTE.white, 'center', '900');
    text('Press P or Space to carry on · R to restart', FIELD.width / 2, box.y + 132, 17, PALETTE.muted, 'center');
  }

  return {
    /** Paint one frame. `screen` is the phase the match loop reports. */
    draw(match, screen, delta) {
      time += delta;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      // The stands frame the pitch.
      context.fillStyle = PALETTE.stand;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCrowd(match);
      drawPitch();
      drawGoal(0);
      drawGoal(1);
      for (const player of match.players) {
        drawPlayer(player, player === match.activePlayer && screen === SCREEN_PLAY, player === match.owner);
      }
      drawBall(match);
      drawConfetti(match);
      drawScoreboard(match);
      if (screen === SCREEN_PLAY) {
        drawCharge(match);
        if (match.messageTimer > 0) text(match.message, FIELD.width / 2, 108, 18, PALETTE.gold, 'center', '700');
        drawHints();
      }
      if (screen === SCREEN_TITLE) drawTitle(match);
      if (screen === SCREEN_GOAL) drawGoalBanner(match);
      if (screen === SCREEN_OVER) drawFullTime(match);
      if (screen === SCREEN_PAUSED) drawPaused();
    },
    /** The view transform, for tests that map screen pixels to pitch pixels. */
    get view() {
      return { ...view };
    },
  };
}
