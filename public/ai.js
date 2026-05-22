(function () {
  const { ROWS, COLS, getDropRow, findWin } = window.Game;

  // Search depth: deep enough to block threats, take wins and see short
  // tactics, but shallow enough that an attentive player can still win.
  const SEARCH_DEPTH = 4;
  // Among moves of near-equal value, pick randomly so the AI is not robotic
  // and the same game is not repeatable move-for-move.
  const CHOICE_MARGIN = 6;

  function validColumns(board) {
    const cols = [];
    for (let c = 0; c < COLS; c++) {
      if (board[0][c] === 0) cols.push(c);
    }
    // center-out ordering makes alpha-beta pruning much more effective
    cols.sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3));
    return cols;
  }

  function scoreWindow(a, b, c, d, ai, human) {
    let me = 0;
    let opp = 0;
    let empty = 0;
    for (const v of [a, b, c, d]) {
      if (v === ai) me++;
      else if (v === human) opp++;
      else empty++;
    }
    if (me > 0 && opp > 0) return 0;
    if (me === 3 && empty === 1) return 9;
    if (me === 2 && empty === 2) return 3;
    if (opp === 3 && empty === 1) return -11;
    if (opp === 2 && empty === 2) return -3;
    return 0;
  }

  function evaluate(board, ai, human) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) {
      if (board[r][3] === ai) score += 4;
    }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        score += scoreWindow(board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3], ai, human);
      }
    }
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r <= ROWS - 4; r++) {
        score += scoreWindow(board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c], ai, human);
      }
    }
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 0; c <= COLS - 4; c++) {
        score += scoreWindow(board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3], ai, human);
      }
    }
    for (let r = 0; r <= ROWS - 4; r++) {
      for (let c = 3; c < COLS; c++) {
        score += scoreWindow(board[r][c], board[r + 1][c - 1], board[r + 2][c - 2], board[r + 3][c - 3], ai, human);
      }
    }
    return score;
  }

  function minimax(board, depth, alpha, beta, maximizing, ai, human) {
    const cols = validColumns(board);
    if (cols.length === 0) return 0;
    if (depth === 0) return evaluate(board, ai, human);

    if (maximizing) {
      let best = -Infinity;
      for (const col of cols) {
        const r = getDropRow(board, col);
        board[r][col] = ai;
        const score = findWin(board, r, col)
          ? 100000 + depth
          : minimax(board, depth - 1, alpha, beta, false, ai, human);
        board[r][col] = 0;
        if (score > best) best = score;
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }

    let best = Infinity;
    for (const col of cols) {
      const r = getDropRow(board, col);
      board[r][col] = human;
      const score = findWin(board, r, col)
        ? -100000 - depth
        : minimax(board, depth - 1, alpha, beta, true, ai, human);
      board[r][col] = 0;
      if (score < best) best = score;
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  function bestMove(board, aiPlayer) {
    const human = aiPlayer === 1 ? 2 : 1;
    const cols = validColumns(board);
    if (cols.length === 0) return -1;

    const scored = [];
    for (const col of cols) {
      const r = getDropRow(board, col);
      board[r][col] = aiPlayer;
      const score = findWin(board, r, col)
        ? 1000000
        : minimax(board, SEARCH_DEPTH - 1, -Infinity, Infinity, false, aiPlayer, human);
      board[r][col] = 0;
      scored.push({ col: col, score: score });
    }

    let best = -Infinity;
    for (const s of scored) {
      if (s.score > best) best = s.score;
    }
    const pool = scored.filter((s) => s.score >= best - CHOICE_MARGIN);
    return pool[Math.floor(Math.random() * pool.length)].col;
  }

  window.AI = { bestMove };
})();
