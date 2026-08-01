import { ALPHABET, type Lexicon, type TrieNode } from "./lexicon";

export type Direction = "H" | "V";

export interface Placement {
  word: string;
  row: number;
  col: number;
  direction: Direction;
  length: number;
}

export type SelectionMode = "deterministic" | "softmax";

export interface EngineOptions {
  size?: number;
  selectionMode?: SelectionMode;
  temperature?: number;
  minTemperature?: number;
  coolingRate?: number;
  randomSeed?: number;
}

/** Deterministic PRNG so a run can be reproduced from its seed. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LETTERS = new Set(ALPHABET.split(""));

export class CrosswordEngine {
  lexicon: Lexicon;
  size: number;
  grid: string[][];
  foundWords: Array<[string, number]> = [];
  minWordLen = 3;
  usedWords = new Set<string>();
  placementHistory: Placement[] = [];
  isTransposed = false;
  selectionMode: SelectionMode;
  initialTemperature: number;
  minTemperature: number;
  coolingRate: number;
  currentTemperature: number;
  private random: () => number;

  constructor(lexicon: Lexicon, options: EngineOptions = {}) {
    const {
      size = 15,
      selectionMode = "deterministic",
      temperature = 1,
      minTemperature = 0.2,
      coolingRate = 0.98,
      randomSeed,
    } = options;

    this.lexicon = lexicon;
    this.size = size;
    this.grid = Array.from({ length: size }, () => Array.from({ length: size }, () => " "));
    this.selectionMode = selectionMode === "softmax" ? "softmax" : "deterministic";
    this.initialTemperature = Math.max(1e-6, temperature);
    this.minTemperature = Math.max(1e-6, minTemperature);
    this.coolingRate = Math.min(1, Math.max(1e-6, coolingRate));
    this.currentTemperature = Math.max(this.minTemperature, this.initialTemperature);
    this.random = mulberry32(randomSeed ?? Math.floor(Math.random() * 2 ** 32));
  }

  /** Cell accessors keep index reads total under strict index checking. */
  cell(row: number, col: number): string {
    return this.grid[row]![col]!;
  }

  setCell(row: number, col: number, value: string) {
    this.grid[row]![col] = value;
  }

  resetTemperature() {
    this.currentTemperature = Math.max(this.minTemperature, this.initialTemperature);
  }

  coolDown(steps = 1) {
    for (let i = 0; i < Math.max(0, steps); i++) {
      this.currentTemperature = Math.max(
        this.minTemperature,
        this.currentTemperature * this.coolingRate,
      );
    }
  }

  private recordPlacement(word: string, rowIdx: number, startCol: number) {
    const row = this.isTransposed ? startCol : rowIdx;
    const col = this.isTransposed ? rowIdx : startCol;
    const direction: Direction = this.isTransposed ? "V" : "H";
    this.placementHistory.push({ word, row, col, direction, length: word.length });
  }

  private softmaxPick<T>(candidates: T[], scores: number[]): T | null {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0]!;

    const temp = Math.max(this.minTemperature, this.currentTemperature);
    const scaled = scores.map((score) => score / temp);
    const maxScaled = Math.max(...scaled);
    const weights = scaled.map((value) => {
      const weight = Math.exp(value - maxScaled);
      return Number.isFinite(weight) ? weight : 0;
    });

    const total = weights.reduce((acc, weight) => acc + weight, 0);
    if (total <= 0) return candidates[Math.floor(this.random() * candidates.length)]!;

    let threshold = this.random() * total;
    for (let i = 0; i < candidates.length; i++) {
      threshold -= weights[i]!;
      if (threshold <= 0) return candidates[i]!;
    }
    return candidates[candidates.length - 1]!;
  }

  selectSlotWord(candidates: string[]): string | null {
    if (candidates.length === 0) return null;
    if (this.selectionMode === "deterministic") return [...candidates].sort()[0]!;
    return this.softmaxPick(
      candidates,
      candidates.map((word) => word.length),
    );
  }

  selectFoundMove(moves: Array<[string, number]>, rowIdx: number): [string, number] | null {
    if (moves.length === 0) return null;

    const moveScore = ([word, startCol]: [string, number]) => {
      let newCells = 0;
      for (let i = 0; i < word.length; i++) {
        if (this.cell(rowIdx, startCol + i) === " ") newCells++;
      }
      return 2 * newCells + word.length;
    };

    if (this.selectionMode === "deterministic") {
      return moves.reduce((best, item) => {
        const a = moveScore(item);
        const b = moveScore(best);
        if (a > b) return item;
        if (a === b && item[0] > best[0]) return item;
        return best;
      });
    }

    return this.softmaxPick(moves, moves.map(moveScore));
  }

  recordMove(word: string, startCol: number) {
    if (this.usedWords.has(word)) return;
    if (!this.foundWords.some(([w, c]) => w === word && c === startCol)) {
      this.foundWords.push([word, startCol]);
    }
  }

  /** Step 1: build possible prefixes to the left of the anchor. */
  leftPart(
    partialWord: string,
    node: TrieNode,
    limit: number,
    anchorPos: number,
    rowIdx: number,
    crossChecks: Set<string>[],
  ) {
    const startCol = anchorPos - partialWord.length;
    this.extendRight(partialWord, node, anchorPos, rowIdx, startCol, crossChecks);

    if (limit > 0) {
      for (const [char, nextNode] of node.children) {
        this.leftPart(partialWord + char, nextNode, limit - 1, anchorPos, rowIdx, crossChecks);
      }
    }
  }

  /** Step 2: extend the word to the right. */
  extendRight(
    partialWord: string,
    node: TrieNode,
    currCol: number,
    rowIdx: number,
    startCol: number,
    crossChecks: Set<string>[],
  ) {
    if (currCol >= this.size || this.cell(rowIdx, currCol) === "#") {
      const leftIsBoundary = startCol === 0 || this.cell(rowIdx, startCol - 1) === "#";
      if (node.isTerminal && leftIsBoundary && partialWord.length >= this.minWordLen) {
        this.recordMove(partialWord, startCol);
      }
      return;
    }

    const current = this.cell(rowIdx, currCol);
    if (current !== " " && current !== "#") {
      const nextNode = node.children.get(current);
      if (nextNode) {
        this.extendRight(
          partialWord + current,
          nextNode,
          currCol + 1,
          rowIdx,
          startCol,
          crossChecks,
        );
      }
      return;
    }

    const allowed = crossChecks[currCol] ?? LETTERS;
    for (const [char, nextNode] of node.children) {
      if (allowed.has(char)) {
        this.extendRight(partialWord + char, nextNode, currCol + 1, rowIdx, startCol, crossChecks);
      }
    }
  }

  setupGrid(seedWord: string) {
    this.usedWords = new Set();
    this.placementHistory = [];
    this.isTransposed = false;
    this.resetTemperature();

    const size = this.size;
    const minLen = this.minWordLen;
    const maxSlotLen = Math.max(minLen, size - 2);

    // 1. Symmetric random black blocks.
    const p = 0.38;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (this.random() < p) {
          this.setCell(r, c, "#");
          this.setCell(size - 1 - r, size - 1 - c, "#");
        }
      }
    }

    const openCell = (r: number, c: number) => {
      if (this.cell(r, c) !== "#") return false;
      this.setCell(r, c, " ");
      const sr = size - 1 - r;
      const sc = size - 1 - c;
      if (this.cell(sr, sc) === "#") this.setCell(sr, sc, " ");
      return true;
    };

    const blockCell = (r: number, c: number) => {
      if (this.cell(r, c) !== " ") return false;
      this.setCell(r, c, "#");
      const sr = size - 1 - r;
      const sc = size - 1 - c;
      if (this.cell(sr, sc) === " ") this.setCell(sr, sc, "#");
      return true;
    };

    const ensureMinRunsLine = (idx: number, isRow: boolean) => {
      const cellAt = (pos: number) => (isRow ? this.cell(idx, pos) : this.cell(pos, idx));
      const openAt = (pos: number) => (isRow ? openCell(idx, pos) : openCell(pos, idx));

      const blockRunIfPossible = (start: number, end: number) => {
        const coords: number[] = [];
        for (let pos = start; pos <= end; pos++) {
          const value = cellAt(pos);
          if (value !== " " && value !== "#") return false;
          if (value === " ") coords.push(pos);
        }
        if (coords.length === 0) return false;

        let blockedAny = false;
        for (const pos of coords) {
          const blocked = isRow ? blockCell(idx, pos) : blockCell(pos, idx);
          blockedAny = blocked || blockedAny;
        }
        return blockedAny;
      };

      const mergedLenIfOpen = (blockPos: number) => {
        if (blockPos < 0 || blockPos >= size || cellAt(blockPos) !== "#") return null;
        let left = blockPos - 1;
        while (left >= 0 && cellAt(left) !== "#") left--;
        let right = blockPos + 1;
        while (right < size && cellAt(right) !== "#") right++;
        return right - left - 1;
      };

      let changed = false;
      let lineChanged = true;
      while (lineChanged) {
        lineChanged = false;
        let j = 0;

        while (j < size) {
          if (cellAt(j) === "#") {
            j++;
            continue;
          }

          let start = j;
          while (j < size && cellAt(j) !== "#") j++;
          let end = j - 1;

          let runLen = end - start + 1;
          if (runLen >= minLen) continue;

          let grew = false;
          let need = minLen - runLen;

          while (need > 0) {
            const candidates: Array<[number, number, number, number, number]> = [];
            const sides: Array<[number, number]> = [
              [0, start - 1],
              [1, end + 1],
            ];
            for (const [sideBias, pos] of sides) {
              const mergedLen = mergedLenIfOpen(pos);
              if (mergedLen === null) continue;
              const exceeds = mergedLen > maxSlotLen ? 1 : 0;
              const borderDistance = Math.min(pos, size - 1 - pos);
              candidates.push([exceeds, borderDistance, mergedLen, sideBias, pos]);
            }

            if (candidates.length === 0) break;

            candidates.sort((a, b) => {
              for (let i = 0; i < a.length; i++) {
                if (a[i]! !== b[i]!) return a[i]! - b[i]!;
              }
              return 0;
            });

            const best = candidates[0]!;
            if (best[0]) break;
            if (!openAt(best[4])) break;

            changed = true;
            lineChanged = true;
            grew = true;

            while (start - 1 >= 0 && cellAt(start - 1) !== "#") start--;
            while (end + 1 < size && cellAt(end + 1) !== "#") end++;
            runLen = end - start + 1;
            need = Math.max(0, minLen - runLen);
          }

          if (runLen < minLen && blockRunIfPossible(start, end)) {
            changed = true;
            lineChanged = true;
            break;
          }

          if (grew && lineChanged) break;
        }
      }

      return changed;
    };

    // 2/3. Guarantee minimum run lengths on rows and columns.
    for (let r = 0; r < size; r++) ensureMinRunsLine(r, true);
    for (let c = 0; c < size; c++) ensureMinRunsLine(c, false);

    // 4. Insert the seed word in the middle row.
    const word = seedWord.toUpperCase();
    const startCol = Math.floor((size - word.length) / 2);
    const midRow = Math.floor(size / 2);
    for (let i = 0; i < word.length; i++) {
      const c = startCol + i;
      if (c < 0 || c >= size) continue;
      if (this.cell(midRow, c) === "#") {
        this.setCell(midRow, c, " ");
        const sr = size - 1 - midRow;
        const sc = size - 1 - c;
        if (this.cell(sr, sc) === "#") this.setCell(sr, sc, " ");
      }
      this.setCell(midRow, c, word[i]!);
    }
    this.usedWords.add(word);
    this.recordPlacement(word, midRow, startCol);

    // 5. Re-validate runs after the seed insertion.
    for (let r = 0; r < size; r++) ensureMinRunsLine(r, true);
    for (let c = 0; c < size; c++) ensureMinRunsLine(c, false);

    // 6. Ensure the central row/column contain at least one block.
    const midCol = Math.floor(size / 2);
    let centralRowHasBlock = false;
    for (let cc = 0; cc < size; cc++) {
      if (this.cell(midRow, cc) === "#") centralRowHasBlock = true;
    }
    if (!centralRowHasBlock) {
      let placed = false;
      for (let cc = 0; cc < size; cc++) {
        if (cc >= startCol && cc < startCol + word.length) continue;
        if (this.cell(midRow, cc) === " ") {
          const sr = size - 1 - midRow;
          const sc = size - 1 - cc;
          if (this.cell(sr, sc) === " ") {
            this.setCell(midRow, cc, "#");
            this.setCell(sr, sc, "#");
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        for (let cc = 0; cc < size; cc++) {
          if (cc >= startCol && cc < startCol + word.length) continue;
          if (this.cell(midRow, cc) === " ") {
            this.setCell(midRow, cc, "#");
            break;
          }
        }
      }
    }

    let centralColHasBlock = false;
    for (let rr = 0; rr < size; rr++) {
      if (this.cell(rr, midCol) === "#") centralColHasBlock = true;
    }
    if (!centralColHasBlock) {
      let placed = false;
      for (let rr = 0; rr < size; rr++) {
        if (this.cell(rr, midCol) === " ") {
          const sr = size - 1 - rr;
          const sc = size - 1 - midCol;
          if (this.cell(sr, sc) === " ") {
            this.setCell(rr, midCol, "#");
            this.setCell(sr, sc, "#");
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        for (let rr = 0; rr < size; rr++) {
          if (this.cell(rr, midCol) === " ") {
            this.setCell(rr, midCol, "#");
            break;
          }
        }
      }
    }

    // 7. Remove isolated empty cells.
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (this.cell(r, c) !== " ") continue;
          const neighbors: Array<[number, number]> = [
            [r - 1, c],
            [r + 1, c],
            [r, c - 1],
            [r, c + 1],
          ];
          const inBounds = neighbors.filter(
            ([nr, nc]) => nr >= 0 && nr < size && nc >= 0 && nc < size,
          );
          if (inBounds.length === 0) continue;
          if (inBounds.every(([nr, nc]) => this.cell(nr, nc) === "#")) {
            const sr = size - 1 - r;
            const sc = size - 1 - c;
            this.setCell(r, c, "#");
            if (this.cell(sr, sc) === " ") this.setCell(sr, sc, "#");
            changed = true;
          }
        }
      }
    }

    for (let r = 0; r < size; r++) ensureMinRunsLine(r, true);
    for (let c = 0; c < size; c++) ensureMinRunsLine(c, false);
  }

  getVerticalSegment(row: number, col: number): [string, string] {
    let up = "";
    let r = row - 1;
    while (r >= 0 && this.cell(r, col) !== " " && this.cell(r, col) !== "#") {
      up = this.cell(r, col) + up;
      r--;
    }

    let down = "";
    r = row + 1;
    while (r < this.size && this.cell(r, col) !== " " && this.cell(r, col) !== "#") {
      down += this.cell(r, col);
      r++;
    }
    return [up, down];
  }

  computeRowCrossChecks(rowIdx: number): Set<string>[] {
    const rowChecks: Set<string>[] = [];
    for (let colIdx = 0; colIdx < this.size; colIdx++) {
      const current = this.cell(rowIdx, colIdx);
      if (current !== " ") {
        rowChecks.push(new Set([current]));
        continue;
      }

      const [up, down] = this.getVerticalSegment(rowIdx, colIdx);
      if (!up && !down) {
        rowChecks.push(LETTERS);
        continue;
      }

      const allowed = new Set<string>();
      for (const char of ALPHABET) {
        if (this.lexicon.contains(up + char + down)) allowed.add(char);
      }
      rowChecks.push(allowed);
    }
    return rowChecks;
  }

  placeWord(word: string, rowIdx: number, startCol: number) {
    for (let i = 0; i < word.length; i++) {
      if (this.cell(rowIdx, startCol + i) === " ") {
        this.setCell(rowIdx, startCol + i, word[i]!);
      }
    }
    this.usedWords.add(word);
    this.recordPlacement(word, rowIdx, startCol);
  }

  private findWordForSlot(
    rowIdx: number,
    startCol: number,
    endCol: number,
    rowChecks: Set<string>[],
  ) {
    const slotLen = endCol - startCol + 1;
    const pattern: string[] = [];
    for (let c = startCol; c <= endCol; c++) pattern.push(this.cell(rowIdx, c));
    const candidates: string[] = [];

    const dfs = (node: TrieNode, pos: number, built: string[]) => {
      if (pos === slotLen) {
        const word = built.join("");
        if (node.isTerminal && word.length >= this.minWordLen && !this.usedWords.has(word)) {
          candidates.push(word);
        }
        return;
      }

      const col = startCol + pos;
      const existing = pattern[pos]!;

      if (existing !== " " && existing !== "#") {
        const nextNode = node.children.get(existing);
        if (nextNode) dfs(nextNode, pos + 1, [...built, existing]);
        return;
      }

      const allowed = rowChecks[col] ?? LETTERS;
      for (const [char, nextNode] of node.children) {
        if (allowed.has(char)) dfs(nextNode, pos + 1, [...built, char]);
      }
    };

    dfs(this.lexicon.root, 0, []);
    return this.selectSlotWord(candidates);
  }

  fillLeftmostTopmostSlot(): [string, number, number] | null {
    for (let rowIdx = 0; rowIdx < this.size; rowIdx++) {
      const rowChecks = this.computeRowCrossChecks(rowIdx);
      let colIdx = 0;

      while (colIdx < this.size) {
        if (this.cell(rowIdx, colIdx) === "#") {
          colIdx++;
          continue;
        }

        const startCol = colIdx;
        while (colIdx < this.size && this.cell(rowIdx, colIdx) !== "#") colIdx++;
        const endCol = colIdx - 1;

        if (endCol - startCol + 1 < this.minWordLen) continue;

        let hasBlank = false;
        for (let c = startCol; c <= endCol; c++) {
          if (this.cell(rowIdx, c) === " ") hasBlank = true;
        }
        if (!hasBlank) continue;

        const word = this.findWordForSlot(rowIdx, startCol, endCol, rowChecks);
        if (word) {
          this.placeWord(word, rowIdx, startCol);
          return [word, rowIdx, startCol];
        }
      }
    }
    return null;
  }

  findAnchors(rowIdx: number) {
    const anchors: number[] = [];
    for (let colIdx = 0; colIdx < this.size; colIdx++) {
      if (this.cell(rowIdx, colIdx) !== " ") continue;

      let isAdj = false;
      const deltas: Array<[number, number]> = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ];
      for (const [dr, dc] of deltas) {
        const nr = rowIdx + dr;
        const nc = colIdx + dc;
        if (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size) {
          const neighbor = this.cell(nr, nc);
          if (neighbor !== " " && neighbor !== "#") {
            isAdj = true;
            break;
          }
        }
      }
      if (!isAdj) continue;

      let left = colIdx;
      while (left - 1 >= 0 && this.cell(rowIdx, left - 1) !== "#") left--;
      let right = colIdx;
      while (right + 1 < this.size && this.cell(rowIdx, right + 1) !== "#") right++;
      if (right - left + 1 < this.minWordLen) continue;

      anchors.push(colIdx);
    }
    return anchors;
  }

  transposeGrid() {
    const newGrid = Array.from({ length: this.size }, () =>
      Array.from({ length: this.size }, () => " "),
    );
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) newGrid[c]![r] = this.cell(r, c);
    }
    this.grid = newGrid;
    this.isTransposed = !this.isTransposed;
  }
}
