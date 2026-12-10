// Backdrops painted in code, always in the library: a storybook garden, a storybook sky, an
// enchanted twilight wood, and an old brick wall with timber beams, like a scenic artist's
// painted drop. Being drawn rather than stored, they need no file, so a set
// that uses one keeps it in a share link.

import { seededRandom } from './textures';

export const PAINTED_PREFIX = 'painted:';

export const PAINTED_BACKDROPS = [
  { id: `${PAINTED_PREFIX}garden`, name: 'Storybook garden (painted)' },
  { id: `${PAINTED_PREFIX}sky`, name: 'Storybook sky (painted)' },
  { id: `${PAINTED_PREFIX}twilight`, name: 'Enchanted twilight (painted)' },
  { id: `${PAINTED_PREFIX}brick`, name: 'Brick wall and beams (painted)' },
] as const;

export function isPaintedBackdrop(id: string | undefined): boolean {
  return id !== undefined && id.startsWith(PAINTED_PREFIX);
}

const WIDTH = 2048;
const HEIGHT = 1024;

type Context = CanvasRenderingContext2D;

// A soft sky: blue overhead fading to warm cream at the horizon, with billowing clouds.
function sky(context: Context, random: () => number, horizon: number) {
  const gradient = context.createLinearGradient(0, 0, 0, horizon);
  gradient.addColorStop(0, '#6f9fd8');
  gradient.addColorStop(0.55, '#a9c9ea');
  gradient.addColorStop(1, '#f6e7cc');
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, horizon);
  for (let cloud = 0; cloud < 9; cloud++) {
    const x = random() * WIDTH;
    const y = 80 + random() * horizon * 0.5;
    const size = 70 + random() * 90;
    for (let puff = 0; puff < 9; puff++) {
      const px = x + (random() - 0.5) * size * 2.4;
      const py = y + (random() - 0.5) * size * 0.5;
      const radius = size * (0.45 + random() * 0.5);
      const glow = context.createRadialGradient(px, py - radius * 0.3, radius * 0.1, px, py, radius);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(0.7, 'rgba(250, 246, 240, 0.75)');
      glow.addColorStop(1, 'rgba(240, 236, 232, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(px, py, radius, 0, Math.PI * 2);
      context.fill();
    }
  }
}

// A band of rolling hills across the picture, its top at about `top`.
function hills(context: Context, random: () => number, top: number, color: string) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, HEIGHT);
  for (let x = 0; x <= WIDTH; x += 32) {
    const y = top + Math.sin(x / 260 + random() * 0.2) * 40 + Math.sin(x / 90) * 10;
    context.lineTo(x, y);
  }
  context.lineTo(WIDTH, HEIGHT);
  context.closePath();
  context.fill();
}

// A storybook tree: a curved trunk under a round, layered canopy.
function storybookTree(context: Context, random: () => number, x: number, base: number, size: number) {
  context.strokeStyle = '#5b4636';
  context.lineWidth = size * 0.12;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(x, base);
  context.quadraticCurveTo(x + (random() - 0.5) * size * 0.6, base - size * 0.5, x, base - size * 0.8);
  context.stroke();
  const greens = ['#3f6f35', '#4f8a3e', '#6aa64a', '#86bd5c'];
  for (let layer = 0; layer < 4; layer++) {
    context.fillStyle = greens[layer];
    for (let blob = 0; blob < 5; blob++) {
      context.beginPath();
      context.arc(
        x + (random() - 0.5) * size * 0.9,
        base - size * (0.95 + random() * 0.35) + layer * size * 0.05,
        size * (0.28 - layer * 0.04),
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  }
}

// A meadow of flowers along the bottom: dots of color over the grass, larger nearer the front.
function meadow(context: Context, random: () => number, top: number) {
  const colors = ['#f4f1e6', '#f2c94c', '#e86a92', '#d9443f', '#b08ad6', '#f29e4c'];
  for (let flower = 0; flower < 900; flower++) {
    const y = top + random() ** 0.7 * (HEIGHT - top);
    const nearness = (y - top) / (HEIGHT - top);
    const x = random() * WIDTH;
    const radius = 2 + nearness * 9;
    context.fillStyle = colors[Math.floor(random() * colors.length)];
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

function paintGarden(context: Context, random: () => number) {
  const horizon = HEIGHT * 0.55;
  sky(context, random, horizon + 60);
  hills(context, random, horizon - 40, '#9cc48a');
  hills(context, random, horizon + 30, '#7fb06a');
  for (let index = 0; index < 7; index++) {
    storybookTree(context, random, (index + 0.3 + random() * 0.4) * (WIDTH / 7), horizon + 70 + random() * 40, 150 + random() * 80);
  }
  hills(context, random, horizon + 160, '#5f9a4a');
  meadow(context, random, horizon + 170);
}

function paintSky(context: Context, random: () => number) {
  sky(context, random, HEIGHT);
}

// A twisting trunk from the ground up the middle, its bark in ribbons, branching into the dark.
function twistedTrunk(context: Context, random: () => number) {
  const base = HEIGHT;
  for (let strand = 0; strand < 9; strand++) {
    const offset = (strand - 4) * 22;
    const light = 30 + strand * 4;
    context.strokeStyle = `hsl(${265 + strand * 6}, 35%, ${light}%)`;
    context.lineWidth = 26 - Math.abs(strand - 4) * 3;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(WIDTH / 2 + offset * 2.4, base);
    context.bezierCurveTo(
      WIDTH / 2 - offset * 1.5 + 60,
      base - 300,
      WIDTH / 2 + offset * 1.8 - 80,
      base - 560,
      WIDTH / 2 + (random() - 0.5) * 900,
      80 + random() * 160,
    );
    context.stroke();
  }
}

// Clusters of glowing blossom: soft halos of pink, violet, and teal with bright hearts.
function blossoms(context: Context, random: () => number, count: number, top: number, bottom: number) {
  const hues = [320, 290, 190, 335, 265];
  for (let cluster = 0; cluster < count; cluster++) {
    const x = random() * WIDTH;
    const y = top + random() * (bottom - top);
    const hue = hues[Math.floor(random() * hues.length)];
    const radius = 30 + random() * 70;
    const halo = context.createRadialGradient(x, y, 0, x, y, radius * 1.8);
    halo.addColorStop(0, `hsla(${hue}, 90%, 70%, 0.45)`);
    halo.addColorStop(1, `hsla(${hue}, 90%, 50%, 0)`);
    context.fillStyle = halo;
    context.fillRect(x - radius * 2, y - radius * 2, radius * 4, radius * 4);
    for (let petal = 0; petal < 14; petal++) {
      context.fillStyle = `hsla(${hue + (random() - 0.5) * 30}, 85%, ${55 + random() * 25}%, 0.9)`;
      context.beginPath();
      context.arc(x + (random() - 0.5) * radius * 1.6, y + (random() - 0.5) * radius, 4 + random() * 9, 0, Math.PI * 2);
      context.fill();
    }
  }
}

function paintTwilight(context: Context, random: () => number) {
  const gradient = context.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, '#0c0a24');
  gradient.addColorStop(0.45, '#2a1a5e');
  gradient.addColorStop(0.8, '#1d4b7a');
  gradient.addColorStop(1, '#14223f');
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  // A blue-violet glow behind the middle, like light through the trees.
  const glow = context.createRadialGradient(WIDTH / 2, HEIGHT * 0.55, 40, WIDTH / 2, HEIGHT * 0.55, WIDTH * 0.45);
  glow.addColorStop(0, 'rgba(120, 200, 255, 0.55)');
  glow.addColorStop(0.5, 'rgba(140, 90, 220, 0.25)');
  glow.addColorStop(1, 'rgba(40, 20, 90, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  // Dark wooded hills.
  hills(context, random, HEIGHT * 0.7, '#1a1440');
  blossoms(context, random, 26, HEIGHT * 0.1, HEIGHT * 0.75);
  twistedTrunk(context, random);
  blossoms(context, random, 30, HEIGHT * 0.05, HEIGHT * 0.55);
  hills(context, random, HEIGHT * 0.86, '#120d2e');
  blossoms(context, random, 18, HEIGHT * 0.8, HEIGHT);
  // Sparkles in the air.
  for (let sparkle = 0; sparkle < 260; sparkle++) {
    const x = random() * WIDTH;
    const y = random() * HEIGHT * 0.85;
    const size = 1 + random() * 3;
    context.fillStyle = `rgba(255, 245, 255, ${0.4 + random() * 0.6})`;
    context.beginPath();
    context.arc(x, y, size, 0, Math.PI * 2);
    context.fill();
  }
}

// Courses of old brick in warm, uneven reds and browns, with pale mortar, darker toward the top
// where the light falls off, crossed by heavy timber posts and a beam.
function paintBrick(context: Context, random: () => number) {
  context.fillStyle = '#5e4a3c';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const brickWidth = 64;
  const brickHeight = 24;
  const mortar = 4;
  for (let row = 0; row * brickHeight < HEIGHT; row++) {
    const shift = row % 2 === 0 ? 0 : brickWidth / 2;
    for (let x = -shift; x < WIDTH; x += brickWidth) {
      const hue = 8 + random() * 18;
      const light = 26 + random() * 16;
      context.fillStyle = `hsl(${hue}, ${35 + random() * 20}%, ${light}%)`;
      context.fillRect(x + mortar / 2, row * brickHeight + mortar / 2, brickWidth - mortar, brickHeight - mortar);
      // A few bricks are chipped or sooty.
      if (random() < 0.12) {
        context.fillStyle = 'rgba(20, 12, 8, 0.35)';
        context.fillRect(x + mortar / 2, row * brickHeight + mortar / 2, (brickWidth - mortar) * random(), brickHeight - mortar);
      }
    }
  }
  // Light from below: the wall darkens toward the top.
  const falloff = context.createLinearGradient(0, 0, 0, HEIGHT);
  falloff.addColorStop(0, 'rgba(10, 6, 4, 0.65)');
  falloff.addColorStop(0.6, 'rgba(10, 6, 4, 0.15)');
  falloff.addColorStop(1, 'rgba(10, 6, 4, 0)');
  context.fillStyle = falloff;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  // Timber: posts from floor to top, and a beam across them.
  const timber = (x: number, y: number, width: number, height: number) => {
    const grain = context.createLinearGradient(x, y, x + width, y + height);
    grain.addColorStop(0, '#4a3524');
    grain.addColorStop(0.5, '#6e5034');
    grain.addColorStop(1, '#3d2b1d');
    context.fillStyle = grain;
    context.fillRect(x, y, width, height);
    context.strokeStyle = 'rgba(20, 12, 6, 0.4)';
    context.lineWidth = 2;
    for (let line = 0; line < 6; line++) {
      context.beginPath();
      if (width < height) {
        const at = x + random() * width;
        context.moveTo(at, y);
        context.lineTo(at + (random() - 0.5) * 6, y + height);
      } else {
        const at = y + random() * height;
        context.moveTo(x, at);
        context.lineTo(x + width, at + (random() - 0.5) * 6);
      }
      context.stroke();
    }
  };
  for (const x of [0.12, 0.38, 0.62, 0.88]) {
    timber(WIDTH * x - 22, 0, 44, HEIGHT);
  }
  timber(0, HEIGHT * 0.16, WIDTH, 40);
  // Ropes hanging from the beam.
  context.strokeStyle = '#b9a07a';
  context.lineWidth = 5;
  for (const x of [0.25, 0.5, 0.75]) {
    context.beginPath();
    context.moveTo(WIDTH * x, HEIGHT * 0.18);
    context.quadraticCurveTo(WIDTH * x + 30, HEIGHT * 0.5, WIDTH * x + 8, HEIGHT * 0.78);
    context.stroke();
  }
}

const PAINTERS: Record<string, (context: Context, random: () => number) => void> = {
  [`${PAINTED_PREFIX}garden`]: paintGarden,
  [`${PAINTED_PREFIX}sky`]: paintSky,
  [`${PAINTED_PREFIX}twilight`]: paintTwilight,
  [`${PAINTED_PREFIX}brick`]: paintBrick,
};

const painted = new Map<string, string>();

// The painted backdrop's picture, as an address an image can load (painted once, then kept).
export function paintedBackdropUrl(id: string): string | null {
  const paint = PAINTERS[id];
  if (!paint) {
    return null;
  }
  let url = painted.get(id);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    paint(canvas.getContext('2d')!, seededRandom(id.length * 977));
    url = canvas.toDataURL('image/jpeg', 0.9);
    painted.set(id, url);
  }
  return url;
}
