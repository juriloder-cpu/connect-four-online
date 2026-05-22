(function () {
  const { ROWS, COLS, createBoard, isValidMove, getDropRow, isBoardFull, findWin } = window.Game;

  const screens = {
    menu: document.getElementById('menu'),
    lobby: document.getElementById('lobby'),
    game: document.getElementById('game'),
  };
  const boardEl = document.getElementById('board');
  const statusEl = document.getElementById('status');
  const restartBtn = document.getElementById('restart');
  const lobbyBody = document.getElementById('lobby-body');

  const COLOR_NAME = { 1: 'Red', 2: 'Yellow' };

  let state = null;
  let socket = null;
  let currentScreen = 'menu';

  // ---------- Screens ----------
  function showScreen(name) {
    currentScreen = name;
    for (const key of Object.keys(screens)) {
      screens[key].classList.toggle('hidden', key !== name);
    }
  }

  // ---------- Board DOM ----------
  function buildBoard() {
    boardEl.innerHTML = '';
    boardEl.classList.remove('has-win');
    for (let c = 0; c < COLS; c++) {
      const column = document.createElement('div');
      column.className = 'column';
      for (let r = 0; r < ROWS; r++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        const piece = document.createElement('div');
        piece.className = 'piece';
        cell.appendChild(piece);
        column.appendChild(cell);
      }
      const col = c;
      column.addEventListener('click', () => onColumnClick(col));
      column.addEventListener('mouseenter', () => showGhost(col));
      column.addEventListener('mouseleave', clearGhost);
      boardEl.appendChild(column);
    }
  }

  function pieceAt(r, c) {
    return boardEl.children[c].children[r].firstElementChild;
  }

  // ---------- Game flow ----------
  function startGame(mode, myPlayer) {
    state = {
      mode: mode,
      board: createBoard(),
      current: 1,
      over: false,
      winner: 0,
      winCells: null,
      myPlayer: myPlayer || 1,
      aiThinking: false,
      disconnected: false,
      rematchRequested: false,
      rematchOffered: false,
    };
    buildBoard();
    showScreen('game');
    updateStatus();
  }

  function resetGame() {
    if (!state) return;
    state.board = createBoard();
    state.current = 1;
    state.over = false;
    state.winner = 0;
    state.winCells = null;
    state.aiThinking = false;
    state.disconnected = false;
    state.rematchRequested = false;
    state.rematchOffered = false;
    buildBoard();
    updateStatus();
  }

  function onColumnClick(col) {
    if (!state || state.over || state.aiThinking) return;
    if (!isValidMove(state.board, col)) return;

    if (state.mode === 'online') {
      if (state.current !== state.myPlayer) return;
      processMove(col, state.myPlayer);
      sendWs({ type: 'move', col: col });
      return;
    }
    if (state.mode === 'ai' && state.current !== state.myPlayer) return;
    processMove(col, state.current);
  }

  function processMove(col, player) {
    if (!state || state.over) return;
    const r = getDropRow(state.board, col);
    if (r < 0) return;

    clearGhost();
    state.board[r][col] = player;
    dropPiece(r, col, player);

    const win = findWin(state.board, r, col);
    if (win) {
      state.over = true;
      state.winner = player;
      state.winCells = win;
      highlightWin(r);
    } else if (isBoardFull(state.board)) {
      state.over = true;
      state.winner = 0;
    } else {
      state.current = player === 1 ? 2 : 1;
    }

    updateStatus();

    if (!state.over && state.mode === 'ai' && state.current !== state.myPlayer) {
      scheduleAi();
    }
  }

  function dropPiece(r, c, player) {
    const piece = pieceAt(r, c);
    piece.style.setProperty('--from', (-122 * (r + 1)) + '%');
    piece.style.setProperty('--dur', (0.24 + 0.055 * (r + 1)).toFixed(3) + 's');
    piece.classList.add('p' + player);
  }

  function highlightWin(landingRow) {
    const delay = (0.24 + 0.055 * (landingRow + 1)) * 1000 + 80;
    const cells = state.winCells;
    setTimeout(function () {
      if (!state || state.winCells !== cells) return;
      for (const cell of cells) pieceAt(cell.r, cell.c).classList.add('win');
      boardEl.classList.add('has-win');
    }, delay);
  }

  function scheduleAi() {
    state.aiThinking = true;
    updateStatus();
    setTimeout(function () {
      if (!state || state.over || state.mode !== 'ai' || !state.aiThinking) return;
      const aiPlayer = state.myPlayer === 1 ? 2 : 1;
      const col = window.AI.bestMove(state.board, aiPlayer);
      state.aiThinking = false;
      if (col >= 0) processMove(col, aiPlayer);
      else updateStatus();
    }, 480);
  }

  // ---------- Hover preview ----------
  function showGhost(col) {
    if (!state || state.over || state.aiThinking) return;
    if (state.mode !== 'local' && state.current !== state.myPlayer) return;
    if (!isValidMove(state.board, col)) return;
    const r = getDropRow(state.board, col);
    pieceAt(r, col).classList.add('ghost', 'g' + state.current);
  }

  function clearGhost() {
    for (const g of boardEl.querySelectorAll('.ghost')) {
      g.classList.remove('ghost', 'g1', 'g2');
    }
  }

  // ---------- Status & buttons ----------
  function setStatusMessage(text) {
    statusEl.innerHTML = '<div class="status-line"><span>' + text + '</span></div>';
  }

  function updateStatus() {
    if (!state) return;
    let main = '';
    let sub = '';
    let disc = state.current;

    if (state.over) {
      if (state.winner === 0) {
        main = 'Draw';
        disc = 0;
      } else {
        disc = state.winner;
        if (state.mode === 'local') main = COLOR_NAME[state.winner] + ' wins!';
        else if (state.mode === 'ai') main = state.winner === state.myPlayer ? 'You win!' : 'Computer wins!';
        else main = state.winner === state.myPlayer ? 'You win!' : 'Opponent wins!';
      }
      if (state.mode === 'online' && state.rematchOffered && !state.rematchRequested) {
        sub = 'Opponent wants a rematch';
      }
    } else if (state.aiThinking) {
      main = 'Computer is thinking …';
      disc = state.myPlayer === 1 ? 2 : 1;
    } else if (state.mode === 'local') {
      main = COLOR_NAME[state.current] + "'s turn";
    } else if (state.mode === 'ai') {
      main = state.current === state.myPlayer ? 'Your turn' : 'Computer is thinking …';
    } else {
      main = state.current === state.myPlayer ? 'Your turn' : "Opponent's turn";
      sub = 'You are ' + COLOR_NAME[state.myPlayer];
    }

    let html = '<div class="status-line">';
    if (disc) html += '<span class="turn-disc p' + disc + '"></span>';
    html += '<span>' + main + '</span></div>';
    if (sub) html += '<span class="sub">' + sub + '</span>';
    statusEl.innerHTML = html;

    updateRestartButton();
  }

  function updateRestartButton() {
    if (!state) return;
    if (state.disconnected) {
      restartBtn.textContent = 'Back to Menu';
      restartBtn.disabled = false;
    } else if (state.rematchRequested) {
      restartBtn.textContent = 'Waiting for opponent …';
      restartBtn.disabled = true;
    } else {
      restartBtn.disabled = false;
      restartBtn.textContent = state.mode === 'online' && state.over ? 'Play Again' : 'New Game';
    }
  }

  // ---------- Online ----------
  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return proto + '//' + location.host;
  }

  function sendWs(msg) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(msg));
    }
  }

  function closeSocket() {
    if (socket) {
      socket._bye = true;
      try { socket.close(); } catch (e) {}
      socket = null;
    }
  }

  function openSocket(onOpen) {
    closeSocket();
    socket = new WebSocket(wsUrl());
    socket.addEventListener('open', onOpen);
    socket.addEventListener('message', function (e) {
      let msg;
      try { msg = JSON.parse(e.data); } catch (err) { return; }
      onServerMessage(msg);
    });
    socket.addEventListener('close', function (e) {
      if (e.target && e.target._bye) return;
      if (currentScreen === 'game') endGameDisconnected('Connection lost');
      else if (currentScreen === 'lobby') renderLobby({ status: 'error', text: 'Lost connection to the server.' });
    });
    socket.addEventListener('error', function () {});
  }

  function hostOnline() {
    showScreen('lobby');
    renderLobby({ status: 'connecting' });
    openSocket(function () { sendWs({ type: 'create' }); });
  }

  function joinOnline(code) {
    showScreen('lobby');
    renderLobby({ status: 'joining' });
    openSocket(function () { sendWs({ type: 'join', code: code }); });
  }

  function onServerMessage(msg) {
    switch (msg.type) {
      case 'created':
        renderLobby({ status: 'waiting', code: msg.code });
        break;
      case 'start':
        startGame('online', msg.player);
        break;
      case 'move':
        processMove(msg.col, msg.player);
        break;
      case 'rematch_offer':
        if (state) {
          state.rematchOffered = true;
          updateStatus();
        }
        break;
      case 'restart':
        resetGame();
        break;
      case 'opponent_left':
        endGameDisconnected('Your opponent left the game');
        break;
      case 'error':
        renderLobby({
          status: 'error',
          text: msg.reason === 'full'
            ? 'This game is already full.'
            : 'Game not found — the link may have expired.',
        });
        break;
    }
  }

  function endGameDisconnected(text) {
    if (currentScreen !== 'game' || !state) return;
    state.over = true;
    state.disconnected = true;
    state.rematchRequested = false;
    state.rematchOffered = false;
    setStatusMessage(text);
    updateRestartButton();
  }

  function renderLobby(opts) {
    if (opts.status === 'connecting' || opts.status === 'joining') {
      lobbyBody.innerHTML =
        '<div class="lobby-card"><div class="spinner"></div><p>' +
        (opts.status === 'joining' ? 'Joining game …' : 'Connecting …') +
        '</p></div>';
      return;
    }

    if (opts.status === 'error') {
      lobbyBody.innerHTML =
        '<div class="lobby-card"><h2>Oops</h2><p>' + opts.text +
        '</p><button class="btn btn-primary" data-action="leave">Back to Menu</button></div>';
      return;
    }

    const link = location.origin + location.pathname + '?room=' + opts.code;
    lobbyBody.innerHTML =
      '<div class="lobby-card">' +
        '<h2>Game created</h2>' +
        '<p>Send the link to your friend. The game starts as soon as they join.</p>' +
        '<div class="code-badge">' + opts.code + '</div>' +
        '<div class="share-row"><input type="text" readonly id="share-input" /><button class="btn" id="copy-btn">Copy</button></div>' +
        (navigator.share ? '<button class="btn btn-primary" id="share-btn">Share link</button>' : '') +
        '<div class="waiting-text"><span class="spinner small"></span> Waiting for opponent …</div>' +
      '</div>';

    const input = document.getElementById('share-input');
    input.value = link;
    const copyBtn = document.getElementById('copy-btn');
    copyBtn.addEventListener('click', function () {
      copyText(link, input);
      copyBtn.textContent = 'Copied!';
      setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1600);
    });
    const shareBtn = document.getElementById('share-btn');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        navigator.share({ title: 'Connect Four Online', text: 'Play Connect Four with me!', url: link }).catch(function () {});
      });
    }
  }

  function copyText(text, input) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () { legacyCopy(input); });
    } else {
      legacyCopy(input);
    }
  }

  function legacyCopy(input) {
    input.focus();
    input.select();
    try { document.execCommand('copy'); } catch (e) {}
  }

  function leaveToMenu() {
    closeSocket();
    state = null;
    clearGhost();
    showScreen('menu');
  }

  // ---------- Init ----------
  for (const btn of document.querySelectorAll('.mode')) {
    btn.addEventListener('click', function () {
      const mode = btn.dataset.mode;
      if (mode === 'online') hostOnline();
      else startGame(mode, 1);
    });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-action="leave"]')) leaveToMenu();
  });

  restartBtn.addEventListener('click', function () {
    if (!state) return;
    if (state.disconnected) { leaveToMenu(); return; }
    if (state.mode === 'online') {
      sendWs({ type: 'rematch' });
      state.rematchRequested = true;
      updateStatus();
    } else {
      resetGame();
    }
  });

  const room = new URLSearchParams(location.search).get('room');
  if (room) {
    history.replaceState(null, '', location.pathname);
    joinOnline(room.toUpperCase().slice(0, 8));
  } else {
    showScreen('menu');
  }
})();
