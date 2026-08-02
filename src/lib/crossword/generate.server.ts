import type { Lexicon } from "./lexicon";
import { getBundledLexicon } from "./lexicon-store.server";
import { CrosswordEngine, type Placement } from "./engine";

const SELECTION_MODE = "softmax" as const;
const INITIAL_TEMPERATURE = 1.25;
const MIN_TEMPERATURE = 0.25;
const COOLING_RATE = 0.97;
const TARGET_FILL_RATIO = 0.91;
const MAX_ITERATIONS = 60;

export function getLexicon(): Lexicon {
  return getBundledLexicon();
}


export interface GridMetrics {
  totalCells: number;
  blockedCells: number;
  filledCells: number;
  freeCells: number;
  blackPercentage: number;
  whitePercentage: number;
  symmetryPercentage: number;
}

export interface CrosswordResult {
  grid: string[][];
  placements: Placement[];
  entries: Array<{
    index: number;
    number: number;
    word: string;
    row: number;
    col: number;
    direction: "H" | "V";
    length: number;
  }>;
  fillRatio: number;
  iterations: number;
  metrics: GridMetrics;
  elapsedMs: number;
}

export function calculateSymmetry(grid: string[][]): number {
  const size = grid.length;
  if (size === 0) return 0;
  let matching = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const isBlock1 = grid[r]![c] === "#";
      const isBlock2 = grid[size - 1 - r]![size - 1 - c] === "#";
      if (isBlock1 === isBlock2) matching++;
    }
  }
  return (matching / (size * size)) * 100;
}

export function generateCrossword(
  seedWord: string,
  gridSize: number,
  providedLexicon?: Lexicon,
): CrosswordResult {
  const lexicon = providedLexicon ?? getLexicon();
  const startTime = Date.now();


  const engine = new CrosswordEngine(lexicon, {
    size: gridSize,
    selectionMode: SELECTION_MODE,
    temperature: INITIAL_TEMPERATURE,
    minTemperature: MIN_TEMPERATURE,
    coolingRate: COOLING_RATE,
    randomSeed: Math.floor(Math.random() * 2 ** 32),
  });

  engine.setupGrid(seedWord);

  const currentFillRatio = () => {
    let totalFree = 0;
    let filled = 0;
    for (let r = 0; r < engine.size; r++) {
      for (let c = 0; c < engine.size; c++) {
        const cell = engine.cell(r, c);
        if (cell !== "#") {
          totalFree++;
          if (cell !== " ") filled++;
        }
      }
    }
    return totalFree === 0 ? 1 : filled / totalFree;
  };

  let iteration = 0;
  let stagnationCount = 0;
  const stagnationLimit = 3;
  let lastFillRatio: number | null = null;
  let reachedStagnation = false;

  while (currentFillRatio() < TARGET_FILL_RATIO && iteration < MAX_ITERATIONS) {
    for (let r = 0; r < engine.size; r++) {
      for (;;) {
        const rowChecks = engine.computeRowCrossChecks(r);
        const anchors = engine.findAnchors(r);
        let placedInThisPass = false;

        for (const anchor of anchors) {
          engine.foundWords = [];
          let limit = 0;
          let idx = anchor - 1;
          while (idx >= 0 && engine.cell(r, idx) === " ") {
            limit++;
            idx--;
          }

          engine.leftPart("", lexicon.root, limit, anchor, r, rowChecks);

          if (engine.foundWords.length > 0) {
            const selected = engine.selectFoundMove(engine.foundWords, r);
            if (!selected) continue;
            const [bestWord, startCol] = selected;

            let currentStr = "";
            for (let i = 0; i < bestWord.length; i++) currentStr += engine.cell(r, startCol + i);

            if (currentStr !== bestWord) {
              engine.placeWord(bestWord, r, startCol);
              placedInThisPass = true;
              break;
            }
          }
        }

        if (!placedInThisPass) break;
      }
    }

    const fillRatio = currentFillRatio();
    engine.coolDown();

    if (lastFillRatio !== null && fillRatio === lastFillRatio) {
      const forced = engine.fillLeftmostTopmostSlot();
      if (forced) {
        if (currentFillRatio() === lastFillRatio) stagnationCount++;
        else stagnationCount = 0;
      } else {
        stagnationCount++;
      }
    } else {
      stagnationCount = 0;
    }

    lastFillRatio = fillRatio;

    if (stagnationCount >= stagnationLimit + 1) {
      reachedStagnation = true;
      break;
    }

    engine.transposeGrid();
    iteration++;
  }

  if (engine.isTransposed) engine.transposeGrid();

  // Fill remaining blanks with blocks.
  if (reachedStagnation && currentFillRatio() < TARGET_FILL_RATIO) {
    for (let r = 0; r < engine.size; r++) {
      for (let c = 0; c < engine.size; c++) {
        if (engine.cell(r, c) === " ") engine.setCell(r, c, "#");
      }
    }
  }

  const totalCells = engine.size * engine.size;
  let blockedCells = 0;
  let filledCells = 0;
  for (let r = 0; r < engine.size; r++) {
    for (let c = 0; c < engine.size; c++) {
      const cell = engine.cell(r, c);
      if (cell === "#") blockedCells++;
      else if (cell !== " ") filledCells++;
    }
  }
  const freeCells = totalCells - blockedCells;

  return {
    grid: engine.grid.map((row) => [...row]),
    placements: engine.placementHistory,
    entries: buildEntries(engine.placementHistory),
    fillRatio: currentFillRatio(),
    iterations: iteration,
    metrics: {
      totalCells,
      blockedCells,
      filledCells,
      freeCells,
      blackPercentage: totalCells === 0 ? 0 : (blockedCells / totalCells) * 100,
      whitePercentage: totalCells === 0 ? 0 : (freeCells / totalCells) * 100,
      symmetryPercentage: calculateSymmetry(engine.grid),
    },
    elapsedMs: Date.now() - startTime,
  };
}

/** Numbering mirrors the original build_clue_dict ordering. */
function buildEntries(placements: Placement[]) {
  const ordered = [...placements].sort((a, b) => {
    if (a.row !== b.row) return a.row - b.row;
    if (a.col !== b.col) return a.col - b.col;
    if (a.direction !== b.direction) return a.direction < b.direction ? -1 : 1;
    return a.word < b.word ? -1 : a.word > b.word ? 1 : 0;
  });

  const seen = new Set<string>();
  const unique: Placement[] = [];
  for (const item of ordered) {
    const key = `${item.word}|${item.row}|${item.col}|${item.direction}|${item.length}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  const numberByStart = new Map<string, number>();
  return unique.map((item, i) => {
    const startKey = `${item.row}|${item.col}`;
    let number = numberByStart.get(startKey);
    if (number === undefined) {
      number = numberByStart.size + 1;
      numberByStart.set(startKey, number);
    }
    return {
      index: i + 1,
      number,
      word: item.word,
      row: item.row,
      col: item.col,
      direction: item.direction,
      length: item.length,
    };
  });
}
