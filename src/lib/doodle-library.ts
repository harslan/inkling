export type DoodlePreset =
  | "horse"
  | "skateboard"
  | "rocket"
  | "boat"
  | "car"
  | "dragon"
  | "house"
  | "sun"
  | "cloud"
  | "coffee"
  | "crown"
  | "hat"
  | "tree"
  | "flower"
  | "star"
  | "heart"
  | "cat"
  | "umbrella";

export type MountGait = "gallop" | "roll" | "fly" | "float";

export interface LibraryStroke {
  /** Normalized coordinates in roughly [-1, 1] relative to prop center */
  points: ReadonlyArray<readonly [number, number]>;
  widthScale?: number;
}

export interface DoodleTemplate {
  id: DoodlePreset;
  /** Default half-size in logical px at scale = 1 */
  baseRadius: number;
  rideable?: boolean;
  gait?: MountGait;
  /** Normalized [nx, ny] point on the prop where Inkling's feet sit when riding */
  saddleOffset?: readonly [number, number];
  strokes: ReadonlyArray<LibraryStroke>;
}

export const DOODLE_PRESETS: ReadonlyArray<DoodlePreset> = [
  "horse",
  "skateboard",
  "rocket",
  "boat",
  "car",
  "dragon",
  "house",
  "sun",
  "cloud",
  "coffee",
  "crown",
  "hat",
  "tree",
  "flower",
  "star",
  "heart",
  "cat",
  "umbrella",
];

/**
 * Hand-crafted storybook vector templates so Gemini Live's `draw_doodle`
 * always sketches charming, recognizable illustrations with crisp silhouettes.
 */
export const DOODLE_TEMPLATES: Record<DoodlePreset, DoodleTemplate> = {
  horse: {
    id: "horse",
    baseRadius: 78,
    rideable: true,
    gait: "gallop",
    saddleOffset: [-0.05, -0.14],
    strokes: [
      // Expressive storybook horse silhouette: arched neck, ears, muzzle, chest, barrel, rump
      {
        widthScale: 1.08,
        points: [
          [-0.64, -0.06], // rump back
          [-0.5, -0.22], // hip
          [-0.18, -0.18], // saddle dip back
          [0.14, -0.16], // withers
          [0.36, -0.52], // neck crest
          [0.44, -0.74], // back ear base
          [0.5, -0.94], // ear tip
          [0.58, -0.74], // forehead
          [0.72, -0.88], // front ear tip
          [0.74, -0.68], // brow
          [0.98, -0.44], // snout bridge
          [0.95, -0.28], // muzzle tip
          [0.76, -0.24], // chin
          [0.64, -0.32], // jaw
          [0.54, 0.08], // chest
          [0.36, 0.24], // brisket
          [-0.44, 0.24], // belly
          [-0.66, 0.12], // haunch
          [-0.64, -0.06],
        ],
      },
      // Cute horse eye dot & nostril
      {
        widthScale: 1.15,
        points: [
          [0.66, -0.55],
          [0.68, -0.53],
        ],
      },
      {
        widthScale: 0.78,
        points: [
          [0.86, -0.34],
          [0.92, -0.36],
        ],
      },
      // Choppy storybook mane along neck
      {
        widthScale: 0.9,
        points: [
          [0.42, -0.72],
          [0.24, -0.62],
          [0.34, -0.5],
          [0.14, -0.42],
          [0.24, -0.3],
          [0.08, -0.22],
        ],
      },
      // Little saddle blanket on the back
      {
        widthScale: 0.85,
        points: [
          [-0.24, -0.17],
          [-0.26, 0.04],
          [0.14, 0.04],
          [0.12, -0.16],
        ],
      },
      // Spirited front-right leg (raised slightly mid-trot)
      {
        widthScale: 1.0,
        points: [
          [0.42, 0.2],
          [0.54, 0.56],
          [0.66, 0.84],
          [0.74, 0.84],
        ],
      },
      // Front-left leg planted
      {
        widthScale: 1.0,
        points: [
          [0.26, 0.23],
          [0.24, 0.58],
          [0.26, 0.92],
          [0.35, 0.92],
        ],
      },
      // Back-right leg
      {
        widthScale: 1.0,
        points: [
          [-0.36, 0.23],
          [-0.32, 0.58],
          [-0.26, 0.92],
          [-0.17, 0.92],
        ],
      },
      // Back-left leg
      {
        widthScale: 1.0,
        points: [
          [-0.56, 0.16],
          [-0.64, 0.54],
          [-0.72, 0.9],
          [-0.62, 0.9],
        ],
      },
      // Flowing swishing tail
      {
        widthScale: 0.95,
        points: [
          [-0.64, -0.06],
          [-0.86, 0.02],
          [-0.98, 0.24],
          [-0.9, 0.48],
          [-0.8, 0.34],
        ],
      },
    ],
  },

  skateboard: {
    id: "skateboard",
    baseRadius: 72,
    rideable: true,
    gait: "roll",
    saddleOffset: [0, -0.18],
    strokes: [
      // Deck with curved nose & tail kicks
      {
        widthScale: 1.12,
        points: [
          [-0.98, -0.26],
          [-0.76, -0.06],
          [0.76, -0.06],
          [0.98, -0.26],
          [0.92, -0.12],
          [0.72, 0.06],
          [-0.72, 0.06],
          [-0.92, -0.12],
          [-0.98, -0.26],
        ],
      },
      // Left wheel
      {
        widthScale: 1.0,
        points: [
          [-0.52, 0.08],
          [-0.4, 0.16],
          [-0.4, 0.34],
          [-0.52, 0.42],
          [-0.64, 0.34],
          [-0.64, 0.16],
          [-0.52, 0.08],
        ],
      },
      // Right wheel
      {
        widthScale: 1.0,
        points: [
          [0.52, 0.08],
          [0.64, 0.16],
          [0.64, 0.34],
          [0.52, 0.42],
          [0.4, 0.34],
          [0.4, 0.16],
          [0.52, 0.08],
        ],
      },
    ],
  },

  rocket: {
    id: "rocket",
    baseRadius: 76,
    rideable: true,
    gait: "fly",
    saddleOffset: [0, -0.35],
    strokes: [
      // Sleek nosecone & fuselage
      {
        widthScale: 1.08,
        points: [
          [0.0, -0.96],
          [0.34, -0.52],
          [0.38, 0.16],
          [0.24, 0.56],
          [-0.24, 0.56],
          [-0.38, 0.16],
          [-0.34, -0.52],
          [0.0, -0.96],
        ],
      },
      // Left fin
      {
        widthScale: 1.0,
        points: [
          [-0.36, 0.18],
          [-0.66, 0.62],
          [-0.26, 0.54],
        ],
      },
      // Right fin
      {
        widthScale: 1.0,
        points: [
          [0.36, 0.18],
          [0.66, 0.62],
          [0.26, 0.54],
        ],
      },
      // Porthole window
      {
        widthScale: 0.92,
        points: [
          [0.0, -0.38],
          [0.16, -0.3],
          [0.18, -0.14],
          [0.0, -0.06],
          [-0.18, -0.14],
          [-0.16, -0.3],
          [0.0, -0.38],
        ],
      },
      // Exhaust flame zig-zag
      {
        widthScale: 0.9,
        points: [
          [-0.16, 0.58],
          [-0.1, 0.84],
          [0.0, 0.72],
          [0.08, 0.94],
          [0.16, 0.58],
        ],
      },
    ],
  },

  boat: {
    id: "boat",
    baseRadius: 78,
    rideable: true,
    gait: "float",
    saddleOffset: [-0.08, 0.14],
    strokes: [
      // Boat hull
      {
        widthScale: 1.1,
        points: [
          [-0.86, 0.18],
          [0.86, 0.18],
          [0.64, 0.64],
          [-0.62, 0.64],
          [-0.86, 0.18],
        ],
      },
      // Mast
      {
        widthScale: 1.0,
        points: [
          [0.04, 0.18],
          [0.04, -0.84],
        ],
      },
      // Main billowing sail
      {
        widthScale: 0.98,
        points: [
          [0.04, -0.8],
          [0.66, -0.18],
          [0.04, 0.04],
        ],
      },
      // Little pennant flag
      {
        widthScale: 0.85,
        points: [
          [0.04, -0.84],
          [-0.24, -0.74],
          [0.04, -0.64],
        ],
      },
    ],
  },

  car: {
    id: "car",
    baseRadius: 78,
    rideable: true,
    gait: "roll",
    saddleOffset: [-0.04, -0.44],
    strokes: [
      // Car body
      {
        widthScale: 1.08,
        points: [
          [-0.88, 0.34],
          [-0.86, 0.02],
          [-0.48, -0.04],
          [-0.28, -0.46],
          [0.28, -0.46],
          [0.52, -0.04],
          [0.88, 0.04],
          [0.9, 0.34],
          [-0.88, 0.34],
        ],
      },
      // Window divider
      {
        widthScale: 0.88,
        points: [
          [0.02, -0.44],
          [0.02, -0.04],
        ],
      },
      // Front wheel
      {
        widthScale: 1.02,
        points: [
          [0.48, 0.18],
          [0.64, 0.28],
          [0.64, 0.48],
          [0.48, 0.58],
          [0.32, 0.48],
          [0.32, 0.28],
          [0.48, 0.18],
        ],
      },
      // Rear wheel
      {
        widthScale: 1.02,
        points: [
          [-0.48, 0.18],
          [-0.32, 0.28],
          [-0.32, 0.48],
          [-0.48, 0.58],
          [-0.64, 0.48],
          [-0.64, 0.28],
          [-0.48, 0.18],
        ],
      },
    ],
  },

  dragon: {
    id: "dragon",
    baseRadius: 82,
    rideable: true,
    gait: "gallop",
    saddleOffset: [-0.06, -0.14],
    strokes: [
      // Dragon body, horned head, snout, belly, spiked tail
      {
        widthScale: 1.06,
        points: [
          [-0.96, 0.16],
          [-0.64, 0.04],
          [-0.38, -0.18],
          [0.14, -0.16],
          [0.42, -0.58],
          [0.46, -0.84], // horn
          [0.58, -0.64],
          [0.92, -0.52], // snout
          [0.88, -0.32],
          [0.62, -0.32],
          [0.48, 0.18],
          [-0.42, 0.26],
          [-0.7, 0.22],
          [-0.96, 0.16],
        ],
      },
      // Bat wing on back
      {
        widthScale: 0.96,
        points: [
          [-0.08, -0.16],
          [-0.38, -0.78],
          [0.02, -0.62],
          [0.18, -0.76],
          [0.2, -0.18],
        ],
      },
      // Front leg
      {
        widthScale: 1.0,
        points: [
          [0.3, 0.22],
          [0.34, 0.78],
          [0.48, 0.78],
        ],
      },
      // Back leg
      {
        widthScale: 1.0,
        points: [
          [-0.36, 0.24],
          [-0.44, 0.78],
          [-0.3, 0.78],
        ],
      },
      // Eye
      {
        widthScale: 1.15,
        points: [
          [0.64, -0.52],
          [0.66, -0.5],
        ],
      },
    ],
  },

  house: {
    id: "house",
    baseRadius: 74,
    strokes: [
      // Crisp pitched roof
      {
        widthScale: 1.1,
        points: [
          [-0.86, -0.06],
          [0.0, -0.82],
          [0.86, -0.06],
        ],
      },
      // Walls
      {
        widthScale: 1.06,
        points: [
          [-0.68, -0.06],
          [-0.68, 0.78],
          [0.68, 0.78],
          [0.68, -0.06],
        ],
      },
      // Door
      {
        widthScale: 0.95,
        points: [
          [-0.18, 0.78],
          [-0.18, 0.28],
          [0.18, 0.28],
          [0.18, 0.78],
        ],
      },
      // Chimney
      {
        widthScale: 0.96,
        points: [
          [0.36, -0.5],
          [0.36, -0.8],
          [0.56, -0.8],
          [0.56, -0.32],
        ],
      },
      // Cozy window
      {
        widthScale: 0.85,
        points: [
          [-0.5, 0.1],
          [-0.26, 0.1],
          [-0.26, 0.34],
          [-0.5, 0.34],
          [-0.5, 0.1],
        ],
      },
    ],
  },

  sun: {
    id: "sun",
    baseRadius: 62,
    strokes: [
      {
        widthScale: 1.05,
        points: [
          [0.0, -0.46],
          [0.32, -0.34],
          [0.46, 0.0],
          [0.34, 0.34],
          [0.0, 0.46],
          [-0.34, 0.34],
          [-0.46, 0.0],
          [-0.32, -0.34],
          [0.0, -0.46],
        ],
      },
      { widthScale: 0.92, points: [[0, -0.62], [0, -0.92]] },
      { widthScale: 0.92, points: [[0, 0.62], [0, 0.92]] },
      { widthScale: 0.92, points: [[-0.62, 0], [-0.92, 0]] },
      { widthScale: 0.92, points: [[0.62, 0], [0.92, 0]] },
      { widthScale: 0.88, points: [[-0.44, -0.44], [-0.68, -0.68]] },
      { widthScale: 0.88, points: [[0.44, -0.44], [0.68, -0.68]] },
      { widthScale: 0.88, points: [[-0.44, 0.44], [-0.68, 0.68]] },
      { widthScale: 0.88, points: [[0.44, 0.44], [0.68, 0.68]] },
    ],
  },

  cloud: {
    id: "cloud",
    baseRadius: 72,
    strokes: [
      {
        widthScale: 1.05,
        points: [
          [-0.72, 0.34],
          [-0.9, 0.12],
          [-0.76, -0.18],
          [-0.46, -0.24],
          [-0.28, -0.56],
          [0.14, -0.58],
          [0.38, -0.3],
          [0.72, -0.26],
          [0.9, 0.02],
          [0.74, 0.34],
          [-0.72, 0.34],
        ],
      },
    ],
  },

  coffee: {
    id: "coffee",
    baseRadius: 58,
    strokes: [
      // Mug body
      {
        widthScale: 1.06,
        points: [
          [-0.48, -0.44],
          [-0.42, 0.56],
          [0.42, 0.56],
          [0.48, -0.44],
          [-0.48, -0.44],
        ],
      },
      // Handle
      {
        widthScale: 1.0,
        points: [
          [0.46, -0.24],
          [0.82, -0.2],
          [0.82, 0.24],
          [0.44, 0.3],
        ],
      },
      // Saucer
      {
        widthScale: 0.94,
        points: [
          [-0.72, 0.64],
          [0.72, 0.64],
        ],
      },
    ],
  },

  crown: {
    id: "crown",
    baseRadius: 54,
    strokes: [
      {
        widthScale: 1.08,
        points: [
          [-0.74, 0.46],
          [-0.84, -0.42],
          [-0.36, 0.04],
          [0.0, -0.62],
          [0.36, 0.04],
          [0.84, -0.42],
          [0.74, 0.46],
          [-0.74, 0.46],
        ],
      },
    ],
  },

  hat: {
    id: "hat",
    baseRadius: 58,
    strokes: [
      {
        widthScale: 1.08,
        points: [
          [-0.92, 0.42],
          [0.92, 0.42],
        ],
      },
      {
        widthScale: 1.04,
        points: [
          [-0.5, 0.42],
          [-0.42, -0.58],
          [0.42, -0.58],
          [0.5, 0.42],
        ],
      },
      {
        widthScale: 0.85,
        points: [
          [-0.48, 0.2],
          [0.48, 0.2],
        ],
      },
    ],
  },

  tree: {
    id: "tree",
    baseRadius: 76,
    strokes: [
      // Trunk
      {
        widthScale: 1.08,
        points: [
          [-0.16, 0.86],
          [-0.12, 0.14],
          [0.12, 0.14],
          [0.16, 0.86],
        ],
      },
      // Leafy canopy
      {
        widthScale: 1.04,
        points: [
          [-0.58, 0.18],
          [-0.76, -0.14],
          [-0.56, -0.52],
          [-0.18, -0.82],
          [0.24, -0.8],
          [0.6, -0.48],
          [0.74, -0.12],
          [0.54, 0.18],
          [-0.58, 0.18],
        ],
      },
    ],
  },

  flower: {
    id: "flower",
    baseRadius: 60,
    strokes: [
      // Stem
      {
        widthScale: 1.0,
        points: [
          [0.0, -0.04],
          [-0.04, 0.44],
          [0.02, 0.88],
        ],
      },
      // Leaf
      {
        widthScale: 0.92,
        points: [
          [-0.02, 0.46],
          [0.34, 0.28],
          [0.4, 0.46],
          [-0.02, 0.56],
        ],
      },
      // Center + 5 petals
      {
        widthScale: 0.96,
        points: [
          [0.0, -0.42],
          [0.18, -0.34],
          [0.18, -0.16],
          [0.0, -0.08],
          [-0.18, -0.16],
          [-0.18, -0.34],
          [0.0, -0.42],
        ],
      },
      {
        widthScale: 0.92,
        points: [
          [-0.12, -0.4],
          [-0.24, -0.76],
          [0.0, -0.88],
          [0.24, -0.76],
          [0.12, -0.4],
        ],
      },
      {
        widthScale: 0.92,
        points: [
          [0.18, -0.34],
          [0.56, -0.52],
          [0.64, -0.24],
          [0.46, -0.06],
          [0.18, -0.16],
        ],
      },
      {
        widthScale: 0.92,
        points: [
          [-0.18, -0.34],
          [-0.56, -0.52],
          [-0.64, -0.24],
          [-0.46, -0.06],
          [-0.18, -0.16],
        ],
      },
    ],
  },

  star: {
    id: "star",
    baseRadius: 56,
    strokes: [
      {
        widthScale: 1.06,
        points: [
          [0.0, -0.88],
          [0.24, -0.26],
          [0.88, -0.22],
          [0.36, 0.18],
          [0.54, 0.82],
          [0.0, 0.44],
          [-0.54, 0.82],
          [-0.36, 0.18],
          [-0.88, -0.22],
          [-0.24, -0.26],
          [0.0, -0.88],
        ],
      },
    ],
  },

  heart: {
    id: "heart",
    baseRadius: 52,
    strokes: [
      {
        widthScale: 1.08,
        points: [
          [0.0, 0.78],
          [-0.58, 0.24],
          [-0.84, -0.24],
          [-0.66, -0.68],
          [-0.26, -0.74],
          [0.0, -0.42],
          [0.26, -0.74],
          [0.66, -0.68],
          [0.84, -0.24],
          [0.58, 0.24],
          [0.0, 0.78],
        ],
      },
    ],
  },

  cat: {
    id: "cat",
    baseRadius: 64,
    strokes: [
      {
        widthScale: 1.06,
        points: [
          [-0.56, -0.38],
          [-0.62, -0.86],
          [-0.22, -0.58],
          [0.22, -0.58],
          [0.62, -0.86],
          [0.56, -0.38],
          [0.68, 0.34],
          [0.44, 0.72],
          [-0.44, 0.72],
          [-0.68, 0.34],
          [-0.56, -0.38],
        ],
      },
      {
        widthScale: 0.96,
        points: [
          [0.62, 0.46],
          [0.96, 0.34],
          [0.98, -0.02],
        ],
      },
    ],
  },

  umbrella: {
    id: "umbrella",
    baseRadius: 68,
    strokes: [
      {
        widthScale: 1.08,
        points: [
          [-0.84, 0.04],
          [-0.64, -0.46],
          [0.0, -0.74],
          [0.64, -0.46],
          [0.84, 0.04],
          [0.42, -0.08],
          [0.0, 0.04],
          [-0.42, -0.08],
          [-0.84, 0.04],
        ],
      },
      {
        widthScale: 1.02,
        points: [
          [0.0, -0.74],
          [0.0, 0.68],
          [-0.14, 0.84],
          [-0.32, 0.74],
        ],
      },
    ],
  },
};

const KEYWORD_TO_PRESET: Array<[RegExp, DoodlePreset]> = [
  [/\b(horse|pony|stallion|steed|unicorn|mustang)\b/i, "horse"],
  [/\b(skateboard|skate|board)\b/i, "skateboard"],
  [/\b(rocket|spaceship|shuttle)\b/i, "rocket"],
  [/\b(boat|ship|sailboat|yacht)\b/i, "boat"],
  [/\b(car|truck|van|buggy|wagon)\b/i, "car"],
  [/\b(dragon|dino|dinosaur)\b/i, "dragon"],
  [/\b(house|home|cabin|cottage|hut)\b/i, "house"],
  [/\b(sun|sunshine)\b/i, "sun"],
  [/\b(cloud|raincloud)\b/i, "cloud"],
  [/\b(coffee|mug|cup|tea|latte)\b/i, "coffee"],
  [/\b(crown|tiara)\b/i, "crown"],
  [/\b(hat|tophat|cap)\b/i, "hat"],
  [/\b(tree|pine|oak)\b/i, "tree"],
  [/\b(flower|rose|daisy|tulip)\b/i, "flower"],
  [/\b(star)\b/i, "star"],
  [/\b(heart|love)\b/i, "heart"],
  [/\b(cat|kitty|kitten)\b/i, "cat"],
  [/\b(umbrella|parasol)\b/i, "umbrella"],
];

export function resolveDoodleTemplate(
  preset?: string,
  label?: string
): DoodleTemplate | null {
  if (preset && preset in DOODLE_TEMPLATES) {
    return DOODLE_TEMPLATES[preset as DoodlePreset];
  }
  const combined = `${preset ?? ""} ${label ?? ""}`.trim();
  if (!combined) return null;
  for (const [regex, id] of KEYWORD_TO_PRESET) {
    if (regex.test(combined)) {
      return DOODLE_TEMPLATES[id];
    }
  }
  return null;
}

/**
 * Single-stroke hand-lettered glyphs in [0..1] x [0..1] (top-left to bottom-right)
 * so Inkling can hand-write crisp math answers (like "= 5", "42!") right onto the page.
 */
const HAND_GLYPHS: Record<string, ReadonlyArray<ReadonlyArray<readonly [number, number]>>> = {
  "0": [[[0.5, 0.05], [0.85, 0.22], [0.9, 0.52], [0.82, 0.82], [0.5, 0.95], [0.18, 0.82], [0.1, 0.52], [0.16, 0.22], [0.5, 0.05]]],
  "1": [[[0.26, 0.26], [0.52, 0.06], [0.52, 0.94]], [[0.24, 0.94], [0.82, 0.94]]],
  "2": [[[0.16, 0.28], [0.36, 0.08], [0.7, 0.08], [0.86, 0.26], [0.78, 0.48], [0.16, 0.92], [0.88, 0.92]]],
  "3": [[[0.18, 0.2], [0.44, 0.06], [0.76, 0.14], [0.82, 0.34], [0.46, 0.48], [0.82, 0.6], [0.84, 0.82], [0.56, 0.95], [0.18, 0.86]]],
  "4": [[[0.72, 0.94], [0.72, 0.08], [0.14, 0.64], [0.9, 0.64]]],
  "5": [[[0.84, 0.08], [0.24, 0.08], [0.2, 0.46], [0.56, 0.4], [0.84, 0.56], [0.82, 0.82], [0.52, 0.95], [0.18, 0.86]]],
  "6": [[[0.76, 0.12], [0.44, 0.08], [0.18, 0.36], [0.14, 0.72], [0.36, 0.94], [0.74, 0.9], [0.86, 0.66], [0.68, 0.48], [0.2, 0.54]]],
  "7": [[[0.16, 0.1], [0.86, 0.1], [0.38, 0.94]]],
  "8": [[[0.5, 0.48], [0.22, 0.34], [0.24, 0.14], [0.52, 0.06], [0.78, 0.16], [0.76, 0.36], [0.5, 0.48], [0.18, 0.66], [0.2, 0.86], [0.5, 0.95], [0.82, 0.84], [0.8, 0.62], [0.5, 0.48]]],
  "9": [[[0.82, 0.42], [0.52, 0.52], [0.2, 0.42], [0.18, 0.18], [0.48, 0.06], [0.8, 0.18], [0.82, 0.54], [0.68, 0.86], [0.34, 0.95]]],
  "=": [[[0.14, 0.38], [0.86, 0.38]], [[0.14, 0.66], [0.86, 0.66]]],
  "+": [[[0.5, 0.22], [0.5, 0.78]], [[0.18, 0.5], [0.82, 0.5]]],
  "-": [[[0.18, 0.52], [0.82, 0.52]]],
  "×": [[[0.2, 0.24], [0.8, 0.78]], [[0.8, 0.24], [0.2, 0.78]]],
  "*": [[[0.2, 0.24], [0.8, 0.78]], [[0.8, 0.24], [0.2, 0.78]]],
  "/": [[[0.78, 0.1], [0.22, 0.92]]],
  "÷": [[[0.18, 0.52], [0.82, 0.52]], [[0.48, 0.22], [0.52, 0.26]], [[0.48, 0.78], [0.52, 0.82]]],
  "(": [[[0.66, 0.08], [0.36, 0.28], [0.28, 0.52], [0.36, 0.76], [0.66, 0.94]]],
  ")": [[[0.34, 0.08], [0.64, 0.28], [0.72, 0.52], [0.64, 0.76], [0.34, 0.94]]],
  "<": [[[0.8, 0.22], [0.2, 0.52], [0.8, 0.82]]],
  ">": [[[0.2, 0.22], [0.8, 0.52], [0.2, 0.82]]],
  ":": [[[0.48, 0.3], [0.52, 0.34]], [[0.48, 0.72], [0.52, 0.76]]],
  "%": [[[0.78, 0.12], [0.22, 0.9]], [[0.24, 0.16], [0.36, 0.24], [0.24, 0.34], [0.14, 0.24], [0.24, 0.16]], [[0.76, 0.68], [0.86, 0.76], [0.76, 0.86], [0.64, 0.76], [0.76, 0.68]]],
  "!": [[[0.5, 0.08], [0.5, 0.68]], [[0.5, 0.88], [0.5, 0.94]]],
  "?": [[[0.22, 0.24], [0.44, 0.08], [0.76, 0.16], [0.8, 0.36], [0.5, 0.54], [0.5, 0.68]], [[0.5, 0.88], [0.5, 0.94]]],
  ".": [[[0.46, 0.88], [0.54, 0.92]]],
  ",": [[[0.54, 0.82], [0.42, 0.98]]],
  A: [[[0.14, 0.94], [0.5, 0.08], [0.86, 0.94]], [[0.28, 0.62], [0.72, 0.62]]],
  B: [[[0.2, 0.08], [0.2, 0.94]], [[0.2, 0.08], [0.68, 0.1], [0.78, 0.28], [0.64, 0.48], [0.2, 0.5], [0.72, 0.54], [0.84, 0.74], [0.68, 0.94], [0.2, 0.94]]],
  C: [[[0.84, 0.22], [0.56, 0.08], [0.22, 0.22], [0.14, 0.52], [0.24, 0.84], [0.58, 0.94], [0.86, 0.8]]],
  D: [[[0.2, 0.08], [0.2, 0.94], [0.62, 0.9], [0.84, 0.68], [0.84, 0.32], [0.62, 0.1], [0.2, 0.08]]],
  E: [[[0.82, 0.08], [0.2, 0.08], [0.2, 0.94], [0.84, 0.94]], [[0.2, 0.5], [0.72, 0.5]]],
  F: [[[0.82, 0.08], [0.2, 0.08], [0.2, 0.94]], [[0.2, 0.5], [0.7, 0.5]]],
  G: [[[0.82, 0.22], [0.52, 0.08], [0.2, 0.24], [0.14, 0.54], [0.26, 0.86], [0.6, 0.94], [0.84, 0.78], [0.84, 0.54], [0.54, 0.54]]],
  H: [[[0.2, 0.08], [0.2, 0.94]], [[0.8, 0.08], [0.8, 0.94]], [[0.2, 0.5], [0.8, 0.5]]],
  I: [[[0.3, 0.08], [0.7, 0.08]], [[0.5, 0.08], [0.5, 0.94]], [[0.3, 0.94], [0.7, 0.94]]],
  J: [[[0.72, 0.08], [0.72, 0.74], [0.52, 0.94], [0.22, 0.82]]],
  K: [[[0.2, 0.08], [0.2, 0.94]], [[0.82, 0.1], [0.22, 0.52], [0.84, 0.94]]],
  L: [[[0.22, 0.08], [0.22, 0.94], [0.84, 0.94]]],
  M: [[[0.14, 0.94], [0.18, 0.08], [0.5, 0.58], [0.82, 0.08], [0.86, 0.94]]],
  N: [[[0.18, 0.94], [0.18, 0.08], [0.82, 0.94], [0.82, 0.08]]],
  O: [[[0.5, 0.06], [0.84, 0.24], [0.88, 0.52], [0.8, 0.82], [0.5, 0.95], [0.2, 0.82], [0.12, 0.52], [0.18, 0.24], [0.5, 0.06]]],
  P: [[[0.2, 0.94], [0.2, 0.08], [0.68, 0.1], [0.84, 0.28], [0.68, 0.52], [0.2, 0.52]]],
  Q: [[[0.5, 0.06], [0.84, 0.24], [0.86, 0.54], [0.76, 0.82], [0.5, 0.94], [0.2, 0.82], [0.14, 0.52], [0.2, 0.24], [0.5, 0.06]], [[0.58, 0.68], [0.9, 0.96]]],
  R: [[[0.2, 0.94], [0.2, 0.08], [0.68, 0.1], [0.82, 0.28], [0.66, 0.5], [0.2, 0.5], [0.84, 0.94]]],
  S: [[[0.82, 0.2], [0.54, 0.06], [0.22, 0.16], [0.2, 0.36], [0.52, 0.5], [0.82, 0.64], [0.8, 0.86], [0.48, 0.95], [0.18, 0.82]]],
  T: [[[0.14, 0.1], [0.86, 0.1]], [[0.5, 0.1], [0.5, 0.94]]],
  U: [[[0.18, 0.08], [0.18, 0.72], [0.36, 0.94], [0.66, 0.94], [0.82, 0.72], [0.82, 0.08]]],
  V: [[[0.16, 0.08], [0.5, 0.94], [0.84, 0.08]]],
  W: [[[0.1, 0.08], [0.28, 0.94], [0.5, 0.44], [0.72, 0.94], [0.9, 0.08]]],
  X: [[[0.18, 0.08], [0.82, 0.94]], [[0.82, 0.08], [0.18, 0.94]]],
  Y: [[[0.16, 0.08], [0.5, 0.52], [0.84, 0.08]], [[0.5, 0.52], [0.5, 0.94]]],
  Z: [[[0.18, 0.1], [0.84, 0.1], [0.18, 0.92], [0.84, 0.92]]],
};

/**
 * Generates logical-pixel polylines for a short handwritten string centered at (cx, cy).
 */
export function generateHandwrittenTextStrokes(
  rawText: string,
  cx: number,
  cy: number,
  charHeight = 46
): Array<Array<{ x: number; y: number }>> {
  const normalized = rawText
    .replace(/[−–—]/g, "-")
    .replace(/[≈]/g, "=")
    .replace(/[·]/g, "*")
    .trim()
    .toUpperCase()
    .slice(0, 18);
  // Filter to spaces and supported glyphs so unknown symbols never leave awkward gaps or crash
  const text = Array.from(normalized)
    .filter((ch) => ch === " " || Boolean(HAND_GLYPHS[ch]))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return [];

  const charW = charHeight * 0.66;
  const gap = charHeight * 0.24;
  const totalW =
    text.split("").reduce((acc, ch) => acc + (ch === " " ? charW * 0.55 : charW + gap), 0) -
    gap;

  let cursorX = cx - totalW * 0.5;
  const topY = cy - charHeight * 0.5;
  const strokes: Array<Array<{ x: number; y: number }>> = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === " ") {
      cursorX += charW * 0.55;
      continue;
    }
    const glyph = HAND_GLYPHS[ch];
    if (glyph) {
      // Subtle per-character tilt/jitter so handwritten math looks organic
      const jitterY = Math.sin(i * 2.3) * 1.8;
      for (const stroke of glyph) {
        strokes.push(
          stroke.map(([gx, gy]) => ({
            x: cursorX + gx * charW,
            y: topY + gy * charHeight + jitterY,
          }))
        );
      }
    }
    cursorX += charW + gap;
  }

  return strokes;
}
