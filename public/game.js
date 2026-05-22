(function (root, factory) {
  const Game = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = Game;
  else root.Game = Game;
})(typeof self !== 'undefined' ? self : this, function () {
  const ROWS = 6;
  const COLS = 7;

  function createBoard() {
    return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
  }

  function isValidMove(board, col) {
    return col >= 0 && col < COLS && board[0][col] === 0;
  }

  function getDropRow(board, col) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r][col] === 0) return r;
    }
    return -1;
  }

  function isBoardFull(board) {
    for (let c = 0; c < COLS; c++) {
      if (board[0][c] === 0) return false;
    }
    return true;
  }

  const DIRECTIONS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  // Returns the list of winning cells [{r,c}, ...] through (row,col), or null.
  function findWin(board, row, col) {
    const player = board[row][col];
    if (!player) return null;
    for (const [dr, dc] of DIRECTIONS) {
      const line = [{ r: row, c: col }];
      let r = row + dr;
      let c = col + dc;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r][c] === player) {
        line.push({ r, c });
        r += dr;
        c += dc;
      }
      r = row - dr;
      c = col - dc;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r][c] === player) {
        line.unshift({ r, c });
        r -= dr;
        c -= dc;
      }
      if (line.length >= 4) return line;
    }
    return null;
  }

  return { ROWS, COLS, createBoard, isValidMove, getDropRow, isBoardFull, findWin };
});
