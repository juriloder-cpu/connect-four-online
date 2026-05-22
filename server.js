const path = require('path');
const http = require('http');
const os = require('os');
const express = require('express');
const { WebSocket, WebSocketServer } = require('ws');
const Game = require('./public/game.js');

const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// code -> { players: WebSocket[], board, turn, rematch: Set<playerNum> }
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
  } while (rooms.has(code));
  return code;
}

function send(ws, msg) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room, msg, except) {
  for (const p of room.players) {
    if (p !== except) send(p, msg);
  }
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type === 'create') {
      const code = makeCode();
      rooms.set(code, { players: [ws], board: Game.createBoard(), turn: 1, rematch: new Set() });
      ws.roomCode = code;
      ws.playerNum = 1;
      send(ws, { type: 'created', code });
      return;
    }

    if (msg.type === 'join') {
      const code = String(msg.code || '').toUpperCase();
      const room = rooms.get(code);
      if (!room) return send(ws, { type: 'error', reason: 'not_found' });
      if (room.players.length >= 2) return send(ws, { type: 'error', reason: 'full' });
      room.players.push(ws);
      ws.roomCode = code;
      ws.playerNum = 2;
      room.board = Game.createBoard();
      room.turn = 1;
      room.rematch = new Set();
      for (const p of room.players) send(p, { type: 'start', player: p.playerNum });
      return;
    }

    const room = rooms.get(ws.roomCode);
    if (!room) return;

    if (msg.type === 'move') {
      if (room.players.length < 2) return;
      if (room.turn !== ws.playerNum) return;
      const col = Number(msg.col);
      if (!Number.isInteger(col) || !Game.isValidMove(room.board, col)) return;
      const r = Game.getDropRow(room.board, col);
      room.board[r][col] = ws.playerNum;
      room.turn = ws.playerNum === 1 ? 2 : 1;
      broadcast(room, { type: 'move', col, player: ws.playerNum }, ws);
      return;
    }

    if (msg.type === 'rematch') {
      if (room.players.length < 2) return;
      room.rematch.add(ws.playerNum);
      if (room.rematch.size >= 2) {
        room.board = Game.createBoard();
        room.turn = 1;
        room.rematch = new Set();
        broadcast(room, { type: 'restart' });
      } else {
        broadcast(room, { type: 'rematch_offer' }, ws);
      }
      return;
    }
  });

  ws.on('close', () => {
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    room.players = room.players.filter((p) => p !== ws);
    if (room.players.length === 0) rooms.delete(ws.roomCode);
    else broadcast(room, { type: 'opponent_left' });
  });
});

function lanAddress() {
  for (const iface of Object.values(os.networkInterfaces())) {
    for (const net of iface || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

server.listen(PORT, () => {
  const lan = lanAddress();
  console.log(`Connect Four running at http://localhost:${PORT}`);
  if (lan) console.log(`On your network (e.g. phone): http://${lan}:${PORT}`);
});
