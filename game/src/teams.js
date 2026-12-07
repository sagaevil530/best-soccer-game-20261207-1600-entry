// Team sheets: formations, shirt numbers and names for the two sides.
// Azure Sharks defend the left goal and attack right; Crimson Foxes the
// opposite. Each side fields a goalkeeper, two defenders and two forwards.
import { GOAL_MOUTH, PITCH, TEAMS, TEAM_SIZE } from './config.js';

const SQUADS = [
  [
    { role: 'keeper', number: 1, name: 'Marlin' },
    { role: 'defender', number: 4, name: 'Reef' },
    { role: 'defender', number: 3, name: 'Coral' },
    { role: 'forward', number: 9, name: 'Finley' },
    { role: 'forward', number: 11, name: 'Tide' },
  ],
  [
    { role: 'keeper', number: 1, name: 'Ember' },
    { role: 'defender', number: 5, name: 'Ash' },
    { role: 'defender', number: 2, name: 'Rusty' },
    { role: 'forward', number: 10, name: 'Blaze' },
    { role: 'forward', number: 7, name: 'Scarlet' },
  ],
];

/**
 * Home (formation) position for a player, as a fraction of the pitch.
 * Keepers stand on their goal line; defenders sit deeper, forwards higher.
 * The sign flips for the team attacking left.
 */
function formationSpot(team, index) {
  const spots = [
    { x: 0.03, y: 0.5 },
    { x: 0.2, y: 0.28 },
    { x: 0.2, y: 0.72 },
    { x: 0.42, y: 0.32 },
    { x: 0.42, y: 0.68 },
  ];
  const spot = spots[index];
  const attack = TEAMS[team].attackX;
  const fx = attack === 1 ? spot.x : 1 - spot.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + spot.y * PITCH.height,
  };
}

/** Build both teams as player objects, placed at their kickoff spots. */
export function createTeams() {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < TEAM_SIZE; index += 1) {
      const squad = SQUADS[team][index];
      const home = formationSpot(team, index);
      players.push({
        team,
        index,
        role: squad.role,
        number: squad.number,
        name: squad.name,
        x: home.x,
        y: home.y,
        homeX: home.x,
        homeY: home.y,
        vx: 0,
        vy: 0,
        faceX: TEAMS[team].attackX,
        faceY: 0,
        stamina: 100,
        tackleTimer: 0,
        decideTimer: 0,
        targetX: home.x,
        targetY: home.y,
      });
    }
  }
  return players;
}

/** Where a team lines up for a kickoff: forwards near the centre spot. */
export function kickoffSpots(team) {
  const attack = TEAMS[team].attackX;
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const spots = [
    { x: cx - attack * 190, y: cy },
    { x: cx - attack * 330, y: cy - 120 },
    { x: cx - attack * 330, y: cy + 120 },
    { x: cx - attack * 60, y: cy - 70 },
    { x: cx - attack * 60, y: cy + 70 },
  ];
  return spots;
}

/** The goal a team attacks: its centre, used for shooting and runs. */
export function attackGoalCentre(team) {
  const attack = TEAMS[team].attackX;
  const x = attack === 1 ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: (GOAL_MOUTH.top + GOAL_MOUTH.bottom) / 2 };
}

/** The goal a team defends. */
export function defendGoalCentre(team) {
  return attackGoalCentre(1 - team);
}
