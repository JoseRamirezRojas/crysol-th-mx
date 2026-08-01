import { useEffect } from "react";

/**
 * Paints a random, rotationally symmetric crossword pattern behind the app.
 * Runs only in the browser (after hydration) so SSR markup stays stable.
 */
export function CrosswordBackground() {
  useEffect(() => {
    const size = 15;
    const cellSize = 40;
    const totalSize = size * cellSize;

    const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

    for (let r = 0; r < Math.ceil(size / 2); r++) {
      for (let c = 0; c < size; c++) {
        if (r === Math.floor(size / 2) && c > Math.floor(size / 2)) continue;
        if (Math.random() < 0.15) {
          grid[r]![c] = true;
          grid[size - 1 - r]![size - 1 - c] = true;
        }
      }
    }

    const isDark = document.documentElement.classList.contains("dark");
    const inkRgb = isDark ? "255,255,255" : "0,0,0";

    let pathD = "";
    for (let i = 0; i <= size; i++) {
      pathD += `M${i * cellSize} 0 v${totalSize} M0 ${i * cellSize} h${totalSize} `;
    }

    let svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${totalSize}' height='${totalSize}'>`;
    svg += `<path d='${pathD}' stroke='rgba(${inkRgb},0.05)' stroke-width='1'/>`;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!grid[r]![c]) continue;
        const opacity = (0.04 + Math.random() * 0.04).toFixed(3);
        svg += `<rect x='${c * cellSize}' y='${r * cellSize}' width='${cellSize}' height='${cellSize}' fill='rgba(${inkRgb},${opacity})'/>`;
      }
    }
    svg += `</svg>`;

    const encoded = encodeURIComponent(svg);
    const previous = document.body.style.backgroundImage;
    document.body.style.backgroundImage = `url("data:image/svg+xml,${encoded}")`;
    document.body.style.backgroundSize = `${totalSize}px ${totalSize}px`;
    document.body.style.backgroundPosition = "center top";

    return () => {
      document.body.style.backgroundImage = previous;
      document.body.style.backgroundSize = "";
      document.body.style.backgroundPosition = "";
    };
  }, []);

  return null;
}
