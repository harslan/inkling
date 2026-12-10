export type StarterDoodleId =
  | "goofy-blob"
  | "grumpy-cat"
  | "tiny-ghost"
  | "stick-knight";

export interface DoodleStroke {
  /** Normalized coordinates in [-1, 1] relative to center */
  points: ReadonlyArray<readonly [number, number]>;
  /** Relative stroke width multiplier (1 = default pen width) */
  widthScale?: number;
}

export interface StarterDoodle {
  id: StarterDoodleId;
  name: string;
  tagline: string;
  /** Target rendered size (px) on canvas */
  scale: number;
  strokes: ReadonlyArray<DoodleStroke>;
}

/**
 * Four hand-crafted starter creatures designed in normalized [-1, 1] space.
 * Upper-center faces are intentionally kept open so procedural blinking eyes
 * sit cleanly on each creature when Wake Up ✨ is clicked.
 */
export const STARTER_DOODLES: ReadonlyArray<StarterDoodle> = [
  {
    id: "goofy-blob",
    name: "Goofy Blob",
    tagline: "Squishy & proud",
    scale: 84,
    strokes: [
      // Main lumpy bean body (leaves generous face area around y = -0.35)
      {
        widthScale: 1.08,
        points: [
          [-0.08, -0.78],
          [0.36, -0.76],
          [0.72, -0.46],
          [0.84, 0.02],
          [0.74, 0.48],
          [0.38, 0.66],
          [0.0, 0.68],
          [-0.42, 0.65],
          [-0.76, 0.44],
          [-0.84, -0.04],
          [-0.68, -0.52],
          [-0.36, -0.76],
          [-0.08, -0.78],
        ],
      },
      // Playful cowlick sprout on top
      {
        widthScale: 0.92,
        points: [
          [-0.06, -0.77],
          [-0.14, -0.96],
          [0.04, -1.0],
          [0.14, -0.88],
        ],
      },
      // Left stubby arm waving
      {
        widthScale: 0.95,
        points: [
          [-0.78, 0.04],
          [-1.02, -0.06],
          [-1.06, -0.22],
        ],
      },
      // Right stubby arm
      {
        widthScale: 0.95,
        points: [
          [0.8, 0.08],
          [1.02, 0.16],
          [0.98, 0.3],
        ],
      },
      // Left foot
      {
        widthScale: 1.05,
        points: [
          [-0.32, 0.65],
          [-0.35, 0.94],
          [-0.5, 0.97],
        ],
      },
      // Right foot
      {
        widthScale: 1.05,
        points: [
          [0.3, 0.65],
          [0.34, 0.94],
          [0.5, 0.97],
        ],
      },
      // Goofy lopsided smile down below the eye zone
      {
        widthScale: 0.85,
        points: [
          [-0.22, 0.14],
          [-0.04, 0.28],
          [0.18, 0.24],
          [0.3, 0.12],
        ],
      },
    ],
  },
  {
    id: "grumpy-cat",
    name: "Grumpy Cat",
    tagline: "Unimpressed loaf",
    scale: 84,
    strokes: [
      // Head + pointy ears + plump loaf body in one continuous expressive contour
      {
        widthScale: 1.06,
        points: [
          [-0.64, -0.44],
          [-0.7, -0.94],
          [-0.26, -0.66],
          [0.0, -0.68],
          [0.26, -0.66],
          [0.7, -0.94],
          [0.64, -0.44],
          [0.78, -0.08],
          [0.76, 0.44],
          [0.46, 0.72],
          [0.0, 0.74],
          [-0.48, 0.72],
          [-0.76, 0.44],
          [-0.78, -0.08],
          [-0.64, -0.44],
        ],
      },
      // Sassy upright curled tail on the right
      {
        widthScale: 1.0,
        points: [
          [0.72, 0.44],
          [1.0, 0.34],
          [1.06, 0.02],
          [0.94, -0.18],
          [0.84, -0.12],
        ],
      },
      // Left stubby paw
      {
        widthScale: 1.0,
        points: [
          [-0.42, 0.72],
          [-0.44, 0.96],
          [-0.24, 0.96],
          [-0.22, 0.74],
        ],
      },
      // Right stubby paw
      {
        widthScale: 1.0,
        points: [
          [0.22, 0.74],
          [0.24, 0.96],
          [0.44, 0.96],
          [0.42, 0.72],
        ],
      },
      // Tiny nose + grumpy downturn mouth
      {
        widthScale: 0.82,
        points: [
          [-0.08, -0.04],
          [0.08, -0.04],
          [0.0, 0.05],
          [-0.08, -0.04],
        ],
      },
      {
        widthScale: 0.82,
        points: [
          [-0.18, 0.16],
          [0.0, 0.08],
          [0.18, 0.16],
        ],
      },
      // Left whiskers
      {
        widthScale: 0.72,
        points: [
          [-0.56, -0.04],
          [-0.92, -0.1],
        ],
      },
      {
        widthScale: 0.72,
        points: [
          [-0.58, 0.08],
          [-0.92, 0.14],
        ],
      },
      // Right whiskers
      {
        widthScale: 0.72,
        points: [
          [0.56, -0.04],
          [0.92, -0.1],
        ],
      },
      {
        widthScale: 0.72,
        points: [
          [0.58, 0.08],
          [0.92, 0.14],
        ],
      },
    ],
  },
  {
    id: "tiny-ghost",
    name: "Tiny Ghost",
    tagline: "Spooky (barely)",
    scale: 84,
    strokes: [
      // Classic arched ghost sheet + wavy scalloped hem
      {
        widthScale: 1.08,
        points: [
          [-0.64, 0.76],
          [-0.68, 0.16],
          [-0.66, -0.34],
          [-0.44, -0.74],
          [0.0, -0.88],
          [0.44, -0.74],
          [0.66, -0.34],
          [0.68, 0.16],
          [0.64, 0.76],
          [0.44, 0.92],
          [0.24, 0.72],
          [0.0, 0.94],
          [-0.24, 0.72],
          [-0.44, 0.92],
          [-0.64, 0.76],
        ],
      },
      // Cute stubby left boo-arm
      {
        widthScale: 0.95,
        points: [
          [-0.66, -0.04],
          [-0.96, -0.22],
          [-0.98, -0.02],
          [-0.68, 0.16],
        ],
      },
      // Cute stubby right boo-arm
      {
        widthScale: 0.95,
        points: [
          [0.66, -0.04],
          [0.96, -0.22],
          [0.98, -0.02],
          [0.68, 0.16],
        ],
      },
      // Little startled "o" boo mouth
      {
        widthScale: 0.85,
        points: [
          [0.0, 0.04],
          [0.11, 0.11],
          [0.08, 0.24],
          [-0.08, 0.24],
          [-0.11, 0.11],
          [0.0, 0.04],
        ],
      },
    ],
  },
  {
    id: "stick-knight",
    name: "Stick Knight",
    tagline: "Tiny & fearless",
    scale: 88,
    strokes: [
      // Helmet head (open center for procedural eyes)
      {
        widthScale: 1.05,
        points: [
          [-0.38, -0.66],
          [0.0, -0.78],
          [0.38, -0.66],
          [0.44, -0.28],
          [0.32, -0.06],
          [-0.32, -0.06],
          [-0.44, -0.28],
          [-0.38, -0.66],
        ],
      },
      // Heroic bouncy helmet plume
      {
        widthScale: 0.95,
        points: [
          [-0.02, -0.78],
          [-0.18, -0.98],
          [0.14, -1.0],
          [0.34, -0.84],
        ],
      },
      // Sturdy knight tunic body
      {
        widthScale: 1.04,
        points: [
          [-0.28, -0.06],
          [-0.34, 0.56],
          [0.34, 0.56],
          [0.28, -0.06],
        ],
      },
      // Belt line across tunic
      {
        widthScale: 0.85,
        points: [
          [-0.32, 0.3],
          [0.32, 0.3],
        ],
      },
      // Left leg + tiny boot
      {
        widthScale: 1.04,
        points: [
          [-0.16, 0.56],
          [-0.2, 0.96],
          [-0.36, 0.96],
        ],
      },
      // Right leg + tiny boot
      {
        widthScale: 1.04,
        points: [
          [0.16, 0.56],
          [0.2, 0.96],
          [0.36, 0.96],
        ],
      },
      // Left arm holding round shield
      {
        widthScale: 0.94,
        points: [
          [-0.3, 0.08],
          [-0.58, 0.22],
        ],
      },
      // Round shield
      {
        widthScale: 1.0,
        points: [
          [-0.78, -0.02],
          [-0.56, 0.06],
          [-0.54, 0.34],
          [-0.74, 0.46],
          [-0.94, 0.34],
          [-0.94, 0.08],
          [-0.78, -0.02],
        ],
      },
      // Right arm holding upright sword
      {
        widthScale: 0.94,
        points: [
          [0.3, 0.08],
          [0.64, 0.16],
        ],
      },
      // Sword blade + crossguard
      {
        widthScale: 0.98,
        points: [
          [0.66, 0.32],
          [0.68, -0.58],
          [0.74, -0.72],
          [0.8, -0.58],
          [0.76, 0.16],
        ],
      },
      {
        widthScale: 0.95,
        points: [
          [0.52, 0.14],
          [0.88, 0.14],
        ],
      },
    ],
  },
];

export function getStarterDoodle(id: StarterDoodleId): StarterDoodle | undefined {
  return STARTER_DOODLES.find((d) => d.id === id);
}
