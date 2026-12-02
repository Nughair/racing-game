// Senja Sprint — every tuning number, colour and car/track definition in one place.
// The world is a big harbour map; the renderer follows the player with a camera, so no rule
// below depends on the window size. The canvas is a fixed 1280x720 logical area.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is this many laps. */
export const LAPS = 3;

/** Track half-width, in world units. */
export const HALF_WIDTH = 62;

/** World units per displayed km/h. */
export const KMH = 0.55;

/** The four cars on the grid: the player picks one, the other three are rivals. */
export const CARS = [
  {
    id: 'komet',
    name: 'KOMET',
    color: '#ff4757',
    dark: '#c0392b',
    accent: '#ffd32a',
    accel: 430,
    topSpeed: 560,
    grip: 0.86,
    steer: 2.55,
    blurb: 'Top speed tertinggi, akselerasi pelan',
  },
  {
    id: 'petir',
    name: 'PETIR',
    color: '#1e90ff',
    dark: '#0f5fb8',
    accent: '#7ed6ff',
    accel: 500,
    topSpeed: 510,
    grip: 1.0,
    steer: 2.9,
    blurb: 'Seimbang di semua tikungan',
  },
  {
    id: 'halilintar',
    name: 'HALILINTAR',
    color: '#ffd32a',
    dark: '#c8a415',
    accent: '#ff6b81',
    accel: 580,
    topSpeed: 470,
    grip: 1.14,
    steer: 3.2,
    blurb: 'Akselerasi kilat, grip paling kuat',
  },
];

/** The fourth grid car: a rival only, never selectable (the player picks from the 3 above). */
export const EXTRA_RIVAL = {
  id: 'orca',
  name: 'ORCA',
  color: '#2ed573',
  dark: '#1e8e3e',
  accent: '#fffa65',
  accel: 520,
  topSpeed: 495,
  grip: 1.05,
  steer: 3.0,
  blurb: 'Rival hijau yang tak kenal lelah',
};

/** The three circuits. `points` are the closed-loop control points of the centreline. */
export const TRACKS = [
  {
    id: 'pelabuhan',
    name: 'PELABUHAN SENJA',
    sub: 'Sirkuit pelabuhan · malam · 3,1 km',
    points: [
      [420, 1560], [420, 700], [640, 420], [1150, 330], [1680, 360],
      [2050, 520], [2350, 820], [2620, 780], [2920, 1020], [3180, 1380],
      [2960, 1720], [2480, 1880], [2120, 1660], [1780, 1860], [1240, 1960],
      [760, 1880],
    ],
    palette: {
      ground: '#16202e', water: '#0a1a2c', waterLine: '#12314a',
      asphalt: '#2b2f36', edge: '#e8e6da', dash: '#ffd75e',
      grass: '#1d3327', sand: '#3a3428', building: '#232c3d',
      containerA: '#e74c3c', containerB: '#3498db', containerC: '#f39c12',
      gantry: '#ff4757', glow: '#ffb142',
    },
  },
  {
    id: 'pesisir',
    name: 'PESISIR MATAHARI',
    sub: 'Sirkuit pesisir · senja · 2,8 km',
    points: [
      [500, 1500], [520, 900], [900, 480], [1500, 380], [2100, 460],
      [2560, 800], [2900, 1150], [3120, 1500], [2700, 1850], [2050, 1950],
      [1500, 1750], [1000, 1900], [620, 1780],
    ],
    palette: {
      ground: '#2e2118', water: '#7a3b1e', waterLine: '#a85a2a',
      asphalt: '#33302c', edge: '#f5efe0', dash: '#ffe9a8',
      grass: '#4a3d1e', sand: '#c9a86a', building: '#3d2c1e',
      containerA: '#ff7f50', containerB: '#20b2aa', containerC: '#daa520',
      gantry: '#ff7f50', glow: '#ffd700',
    },
  },
  {
    id: 'kabut',
    name: 'HUTAN KABUT',
    sub: 'Sirkuit hutan · pagi berkabut · 2,6 km',
    points: [
      [600, 1500], [600, 800], [1000, 420], [1600, 380], [2050, 560],
      [2400, 900], [2800, 900], [3100, 1300], [2800, 1700], [2200, 1900],
      [1600, 1700], [1100, 1900], [700, 1750],
    ],
    palette: {
      ground: '#1c2a20', water: '#22382c', waterLine: '#33503e',
      asphalt: '#2e3230', edge: '#eef2e8', dash: '#fff3b0',
      grass: '#2c4a2e', sand: '#5a5240', building: '#26332a',
      containerA: '#6ab04c', containerB: '#7ed6df', containerC: '#f9ca24',
      gantry: '#6ab04c', glow: '#dff9fb',
    },
  },
];

export const PALETTE = {
  hud: '#0d1520',
  hudEdge: '#2c3e50',
  text: '#f5f6fa',
  muted: '#a4b0be',
  gold: '#fbc531',
  red: '#e84118',
  green: '#44bd32',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_DISPLAY = '"Arial Black", system-ui, sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'senja-sprint.best';
