const express = require('express');
const http = require('http');
const path = require('path');
const bcrypt = require('bcryptjs');
const { createClient } = require('@libsql/client');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Geheime registratiecode voor nieuwe clubleden (pas dit eventueel aan)
const CLUB_REGISTRATIE_CODE = process.env.CLUB_REGISTRATIE_CODE;

// Verbinding met de permanente Turso cloud-database
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function initDb() {
  await db.execute(`CREATE TABLE IF NOT EXISTS leden (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    naam TEXT UNIQUE,
    wachtwoord TEXT
  )`);
}
initDb();

app.use(express.static(path.join(__dirname, 'public')));

let games = {};

// Elke seconde de klokken bijwerken voor actieve potjes
setInterval(() => {
  for (const [roomId, g] of Object.entries(games)) {
    if (g.started && !g.finished && g.hasClock) {
      if (g.turn === 'w') {
        g.whiteTime--;
        if (g.whiteTime <= 0) {
          g.whiteTime = 0;
          g.finished = true;
          io.to(roomId).emit('gameOver', 'Door de vlag! Zwart wint op tijd.');
        }
      } else {
        g.blackTime--;
        if (g.blackTime <= 0) {
          g.blackTime = 0;
          g.finished = true;
          io.to(roomId).emit('gameOver', 'Door de vlag! Wit wint op tijd.');
        }
      }
      io.to(roomId).emit('clockUpdate', { whiteTime: g.whiteTime, blackTime: g.blackTime });
    }
  }
}, 1000);

io.on('connection', (socket) => {

  // 1. REGISTREREN MET CLUBCODE
  socket.on('register', async ({ naam, wachtwoord, clubcode }) => {
    const schoneNaam = naam.trim();
    if (!schoneNaam || wachtwoord.length < 4) {
      return socket.emit('authError', 'Vul een naam in en een wachtwoord van minimaal 4 tekens.');
    }
    if (clubcode.trim() !== CLUB_REGISTRATIE_CODE) {
      return socket.emit('authError', 'Ongeldige clubcode.');
    }

    try {
      const hash = await bcrypt.hash(wachtwoord, 10);
      await db.execute({
        sql: "INSERT INTO leden (naam, wachtwoord) VALUES (?, ?)",
        args: [schoneNaam, hash]
      });
      socket.playerName = schoneNaam;
      socket.emit('loginSuccess', socket.playerName);
      socket.emit('lobbyUpdate', getPublicLobby());
    } catch (err) {
      socket.emit('authError', 'Deze spelersnaam bestaat al. Kies een andere of log in.');
    }
  });

  // 2. INLOGGEN
  socket.on('login', async ({ naam, wachtwoord }) => {
    const schoneNaam = naam.trim();
    try {
      const res = await db.execute({
        sql: "SELECT * FROM leden WHERE naam = ?",
        args: [schoneNaam]
      });
      const row = res.rows[0];
      if (!row) {
        return socket.emit('authError', 'Speler niet gevonden. Registreer je eerst.');
      }
      const match = await bcrypt.compare(wachtwoord, row.wachtwoord);
      if (match) {
        socket.playerName = row.naam;
        socket.emit('loginSuccess', socket.playerName);
        socket.emit('lobbyUpdate', getPublicLobby());
      } else {
        socket.emit('authError', 'Onjuist wachtwoord.');
      }
    } catch (err) {
      socket.emit('authError', 'Databasefout bij inloggen.');
    }
  });

  // 3. NIEUW POTJE AANMAKEN
  socket.on('createGame', ({ minutes, increment }) => {
    if (!socket.playerName) return;
    const roomId = 'tsc-' + Math.random().toString(36).substring(2, 7);
    const hasClock = minutes > 0;
    const tempoLabel = hasClock ? `${minutes}+${increment}` : 'Zonder klok';

    games[roomId] = {
      wit: socket.playerName,
      zwart: null,
      hasClock,
      tempoLabel,
      whiteTime: minutes * 60,
      blackTime: minutes * 60,
      increment: increment,
      turn: 'w',
      started: false,
      finished: false
    };

    socket.join(roomId);
    socket.emit('gameJoined', { roomId, color: 'white', gameInfo: games[roomId] });
    io.emit('lobbyUpdate', getPublicLobby());
  });

  // 4. MEEDOEN AAN POTJE
  socket.on('joinGame', (roomId) => {
    if (!socket.playerName) return;
    const g = games[roomId];
    if (g && !g.zwart) {
      g.zwart = socket.playerName;
      g.started = true;
      socket.join(roomId);
      socket.emit('gameJoined', { roomId, color: 'black', gameInfo: g });
      io.to(roomId).emit('startGame', g);
      io.emit('lobbyUpdate', getPublicLobby());
    }
  });

  // 5. ZET VERWERKEN
  socket.on('move', ({ roomId, move }) => {
    const g = games[roomId];
    if (!g || g.finished) return;

    if (g.hasClock) {
      if (g.turn === 'w') g.whiteTime += g.increment;
      else g.blackTime += g.increment;
    }
    g.turn = g.turn === 'w' ? 'b' : 'w';

    socket.to(roomId).emit('move', move);
    io.to(roomId).emit('clockUpdate', { whiteTime: g.whiteTime, blackTime: g.blackTime });
  });

  // 6. OPGEVEN & REMISE
  socket.on('resign', (roomId) => {
    const g = games[roomId];
    if (!g || g.finished || !g.started) return;
    g.finished = true;
    const winnaar = socket.playerName === g.wit ? g.zwart : g.wit;
    io.to(roomId).emit('gameOver', `${socket.playerName} heeft opgegeven. ${winnaar} wint!`);
  });

  socket.on('offerDraw', (roomId) => {
    const g = games[roomId];
    if (!g || g.finished || !g.started) return;
    socket.to(roomId).emit('drawOffered', socket.playerName);
  });

  socket.on('acceptDraw', (roomId) => {
    const g = games[roomId];
    if (!g || g.finished || !g.started) return;
    g.finished = true;
    io.to(roomId).emit('gameOver', 'Remise overeengekomen!');
  });

  socket.on('declineDraw', (roomId) => {
    const g = games[roomId];
    if (!g || g.finished) return;
    socket.to(roomId).emit('drawDeclined');
  });

  // 7. SPELER VERLAAT DE PAGINA
  socket.on('disconnect', () => {
    for (const [roomId, g] of Object.entries(games)) {
      if (g.wit === socket.playerName || g.zwart === socket.playerName) {
        if (!g.started) {
          delete games[roomId];
          io.emit('lobbyUpdate', getPublicLobby());
        } else if (!g.finished) {
          g.finished = true;
          io.to(roomId).emit('gameOver', `${socket.playerName} heeft de verbinding verbroken.`);
        }
      }
    }
  });
});

function getPublicLobby() {
  const open = {};
  for (const [id, g] of Object.entries(games)) {
    if (!g.zwart) open[id] = { wit: g.wit, tempoLabel: g.tempoLabel };
  }
  return open;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`TSC Schaakserver actief op poort ${PORT}`));
