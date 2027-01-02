
const express = require('express');
const http = require('http');
const path = require('path');
const bcrypt = require('bcryptjs');
const { createClient } = require('@libsql/client');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // Engine.IO heartbeat: server stuurt ping, client antwoordt met pong
  // Strakker dan default (25s) zodat proxies de verbinding open houden
  pingInterval: 10000,  // elke 10s een ping
  pingTimeout: 20000,   // 20s wachten op pong, daarna disconnect
  connectTimeout: 20000
});

// CLUBREGISTRATIE
const CLUB_REGISTRATIE_CODE = process.env.CLUB_REGISTRATIE_CODE;

// DATABASE
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function initDb() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS leden (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      naam TEXT UNIQUE,
      wachtwoord TEXT
    )
  `);
}

initDb().catch(err => {
  console.error('Database initialisatie mislukt:', err);
});

app.use(express.static(path.join(__dirname, 'public')));

// ACTIEVE PARTIJEN
let games = {};

// Lobby-chat: geen geschiedenis — alleen live berichten

// ONLINE SPELERS — altijd afgeleid van actieve sockets met playerName
function getOnlineLijst() {
  const namen = new Set();

  for (const sock of io.of('/').sockets.values()) {
    if (sock.playerName) {
      namen.add(sock.playerName);
    }
  }

  return [...namen].sort((a, b) =>
    a.localeCompare(b, 'nl', { sensitivity: 'base' })
  );
}

function updateOnline() {
  const lijst = getOnlineLijst();
  io.emit('onlineUpdate', lijst);
}


// Elke partij opnieuw 50/50 random
function kiesKleurenVoorHost() {
  return Math.random() < 0.5;
}

function findSocketsByName(naam) {
  const doel = String(naam || '').trim().toLowerCase();
  if (!doel) return [];
  const hits = [];
  for (const sock of io.of('/').sockets.values()) {
    if (
      sock.playerName &&
      sock.playerName.trim().toLowerCase() === doel
    ) {
      hits.push(sock);
    }
  }
  return hits;
}


// LOBBY OVERZICHT
function getPublicLobby() {
  const open = {};

  for (const [id, g] of Object.entries(games)) {
    // Open bord: nog niet gestart, host wacht op tegenstander
    if (!g.started && !g.finished && g.host && (!g.wit || !g.zwart)) {
      open[id] = {
        wachtend: g.host,
        wit: g.host, // backwards compatible voor de client-lobby
        tempoLabel: g.tempoLabel,
        openKleur: null // kleur volgt pas bij meespelen
      };
    }
  }

  return open;
}

function updateLobby() {
  io.emit('lobbyUpdate', getPublicLobby());
  // Online-lijst altijd meegestuurd bij lobby-updates
  updateOnline();
}

function isSpelerVanPartij(socket, g) {
  return (
    socket.playerName &&
    (socket.playerName === g.wit ||
     socket.playerName === g.zwart ||
     socket.playerName === g.host)
  );
}

function zitInRoom(socket, roomId) {
  return socket.rooms.has(roomId);
}

function verwijderPartijAlsIedereenVertrokkenIs(roomId, g) {
  const room = io.sockets.adapter.rooms.get(roomId);

  if (!room || room.size === 0) {
    delete games[roomId];
    updateLobby();
  }
}

// KLOKKEN
setInterval(() => {
  for (const [roomId, g] of Object.entries(games)) {
    if (g.started && !g.finished && g.hasClock) {

      if (g.turn === 'w') {
        g.whiteTime--;

        if (g.whiteTime <= 0) {
          g.whiteTime = 0;
          g.finished = true;

          io.to(roomId).emit(
            'gameOver',
            'Door de vlag! Zwart wint op tijd.'
          );

          updateLobby();
        }

      } else {
        g.blackTime--;

        if (g.blackTime <= 0) {
          g.blackTime = 0;
          g.finished = true;

          io.to(roomId).emit(
            'gameOver',
            'Door de vlag! Wit wint op tijd.'
          );

          updateLobby();
        }
      }

      io.to(roomId).emit('clockUpdate', {
        whiteTime: g.whiteTime,
        blackTime: g.blackTime
      });
    }
  }
}, 1000);

// SOCKET.IO
io.on('connection', (socket) => {

  // Keep-alive van de client (houdt verbinding actief achter proxies)
  socket.on('keepAlive', () => {
    socket.lastKeepAlive = Date.now();
  });


  // 1. REGISTREREN
  socket.on('register', async ({ naam, wachtwoord, clubcode } = {}) => {
    const schoneNaam = (naam || '').trim();

    if (!schoneNaam || !wachtwoord || wachtwoord.length < 4) {
      return socket.emit(
        'authError',
        'Vul een naam in en een wachtwoord van minimaal 4 tekens.'
      );
    }

    if (
      !CLUB_REGISTRATIE_CODE ||
      (clubcode || '').trim() !== CLUB_REGISTRATIE_CODE
    ) {
      return socket.emit('authError', 'Ongeldige clubcode.');
    }

    try {
      const hash = await bcrypt.hash(wachtwoord, 10);

      await db.execute({
        sql: 'INSERT INTO leden (naam, wachtwoord) VALUES (?, ?)',
        args: [schoneNaam, hash]
      });

      socket.playerName = schoneNaam;

      socket.emit('loginSuccess', socket.playerName);
      socket.emit('lobbyUpdate', getPublicLobby());
      // Direct naar deze client + broadcast naar iedereen
      socket.emit('onlineUpdate', getOnlineLijst());
      updateOnline();

    } catch (err) {
      console.error('Registratiefout:', err);

      socket.emit(
        'authError',
        'Deze spelersnaam bestaat al. Kies een andere of log in.'
      );
    }
  });

  // 2. INLOGGEN
  socket.on('login', async ({ naam, wachtwoord } = {}) => {
    const schoneNaam = (naam || '').trim();

    if (!schoneNaam || !wachtwoord) {
      return socket.emit(
        'authError',
        'Vul je naam en wachtwoord in.'
      );
    }

    try {
      const res = await db.execute({
        sql: 'SELECT * FROM leden WHERE naam = ?',
        args: [schoneNaam]
      });

      const row = res.rows[0];

      if (!row) {
        return socket.emit(
          'authError',
          'Speler niet gevonden. Registreer je eerst.'
        );
      }

      const match = await bcrypt.compare(
        wachtwoord,
        row.wachtwoord
      );

      if (!match) {
        return socket.emit('authError', 'Onjuist wachtwoord.');
      }

      socket.playerName = row.naam;

      socket.emit('loginSuccess', socket.playerName);
      socket.emit('lobbyUpdate', getPublicLobby());
      // Direct naar deze client + broadcast naar iedereen
      socket.emit('onlineUpdate', getOnlineLijst());
      updateOnline();

    } catch (err) {
      console.error('Inlogfout:', err);
      socket.emit('authError', 'Databasefout bij inloggen.');
    }
  });

  // Online-lijst op verzoek (bijv. na page-load / login)
  socket.on('getOnline', () => {
    socket.emit('onlineUpdate', getOnlineLijst());
  });

  // Lobby-chat bericht
  socket.on('lobbyChat', (tekst) => {
    if (!socket.playerName) return;

    const schoon = String(tekst || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 300);

    if (!schoon) return;

    const bericht = {
      naam: socket.playerName,
      tekst: schoon,
      tijd: Date.now()
    };

    io.emit('lobbyChat', bericht);
  });


  // Privébericht naar één online lid
  socket.on('privateChat', ({ naar, tekst } = {}) => {
    if (!socket.playerName) return;

    const doelNaam = String(naar || '').trim();
    if (!doelNaam) return;

    if (
      doelNaam.trim().toLowerCase() ===
      socket.playerName.trim().toLowerCase()
    ) {
      return socket.emit(
        'privateChatError',
        'Je kunt geen privébericht naar jezelf sturen.'
      );
    }

    const schoon = String(tekst || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 300);

    if (!schoon) return;

    const ontvangers = findSocketsByName(doelNaam);
    if (ontvangers.length === 0) {
      return socket.emit(
        'privateChatError',
        doelNaam + ' is niet (meer) online.'
      );
    }

    // Gebruik de echte naam zoals op de socket (juiste schrijfwijze)
    const echteNaam = ontvangers[0].playerName;

    const bericht = {
      van: socket.playerName,
      naar: echteNaam,
      tekst: schoon,
      tijd: Date.now(),
      prive: true
    };

    // Naar alle sockets van de ontvanger
    for (const s of ontvangers) {
      s.emit('privateChat', bericht);
    }
    // Bevestiging naar afzender (ook bij meerdere eigen tabs)
    socket.emit('privateChat', bericht);
  });


  // Partij-chat: alleen naar de room (jij + tegenstander)
  socket.on('gameChat', ({ roomId, tekst } = {}) => {
    if (!socket.playerName || !roomId) return;

    const g = games[roomId];
    if (!g) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;

    const schoon = String(tekst || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 300);

    if (!schoon) return;

    const bericht = {
      naam: socket.playerName,
      tekst: schoon,
      tijd: Date.now()
    };

    if (!Array.isArray(g.chat)) g.chat = [];
    g.chat.push(bericht);
    if (g.chat.length > 100) g.chat.shift();

    io.to(roomId).emit('gameChat', bericht);
  });

  socket.on('getGameChat', (roomId) => {
    if (!socket.playerName || !roomId) return;
    const g = games[roomId];
    if (!g || !zitInRoom(socket, roomId) || !isSpelerVanPartij(socket, g)) {
      return;
    }
    socket.emit('gameChatHistory', g.chat || []);
  });

  // 3. NIEUW POTJE AANMAKEN
  socket.on('createGame', ({ minutes, increment } = {}) => {
    if (!socket.playerName) {
      return socket.emit('createGameError', 'Je bent niet ingelogd.');
    }

    minutes = Number(minutes);
    increment = Number(increment);

    if (
      !Number.isFinite(minutes) ||
      !Number.isFinite(increment) ||
      minutes < 0 ||
      minutes > 180 ||
      increment < 0 ||
      increment > 60
    ) {
      return socket.emit('createGameError', 'Ongeldige speeltijd.');
    }

    // Een speler kan niet meerdere openstaande borden maken.
    const bestaand = Object.entries(games).find(([id, g]) =>
      (g.host === socket.playerName ||
        g.wit === socket.playerName ||
        g.zwart === socket.playerName) &&
      !g.started &&
      !g.finished
    );

    if (bestaand) {
      return socket.emit(
        'createGameError',
        'Je hebt al een openstaand bord.'
      );
    }

    const roomId =
      'tsc-' + Math.random().toString(36).substring(2, 10);

    const hasClock = minutes > 0;

    const tempoLabel = hasClock
      ? `${minutes}+${increment}`
      : 'Zonder klok';

    // Kleur wordt pas bepaald als iemand meespeelt
    games[roomId] = {
      host: socket.playerName,
      hostSocket: socket.id,

      wit: null,
      zwart: null,
      witSocket: null,
      zwartSocket: null,

      hasClock,
      tempoLabel,

      whiteTime: minutes * 60,
      blackTime: minutes * 60,

      increment,
      turn: 'w',

      started: false,
      finished: false,

      // Privé-chat alleen voor deze partij
      chat: []
    };

    socket.join(roomId);

    socket.emit('gameJoined', {
      roomId,
      color: null, // nog onbekend
      waiting: true,
      gameInfo: games[roomId]
    });

    updateLobby();
  });

  // 4. MEESPELEN

socket.on('joinGame', (roomId) => {
  console.log('Meespelen aangevraagd:', roomId);
  console.log('Speler:', socket.playerName);

  if (!socket.playerName) {
    return socket.emit('joinGameError',
      'Je bent niet ingelogd.');
  }

  const g = games[roomId];

  if (!g) {
    return socket.emit('joinGameError',
      'Dit bord bestaat niet meer. Vernieuw de lobby.');
  }

  if (g.finished || g.started || (g.wit && g.zwart)) {
    return socket.emit('joinGameError',
      'Dit bord is niet meer beschikbaar.');
  }

  const hostNaam = g.host || g.wit || g.zwart;

  if (
    hostNaam &&
    hostNaam.trim().toLowerCase() ===
      socket.playerName.trim().toLowerCase()
  ) {
    return socket.emit('joinGameError',
      'Je kunt niet tegen jezelf spelen. Log in met een ander account om mee te spelen.');
  }

  // Kleur pas nu: iedere partij opnieuw random (50/50)
  const hostIsWhite = kiesKleurenVoorHost();
  const hostColor = hostIsWhite ? 'white' : 'black';
  const joinerColor = hostIsWhite ? 'black' : 'white';

  // Host-sockets opnieuw in de room (na reconnect kan hostSocket verouderd zijn)
  const hostSocks = findSocketsByName(hostNaam);
  for (const s of hostSocks) {
    s.join(roomId);
  }
  const hostSocketId = hostSocks[0] ? hostSocks[0].id : (g.hostSocket || null);
  g.hostSocket = hostSocketId;

  if (hostIsWhite) {
    g.wit = hostNaam;
    g.zwart = socket.playerName;
    g.witSocket = hostSocketId;
    g.zwartSocket = socket.id;
  } else {
    g.zwart = hostNaam;
    g.wit = socket.playerName;
    g.zwartSocket = hostSocketId;
    g.witSocket = socket.id;
  }

  g.started = true;

  socket.join(roomId);

  console.log(
    'Kleurverdeling', roomId,
    '| host', hostNaam, '=', hostColor,
    '| joiner', socket.playerName, '=', joinerColor
  );

  // Joiner: scherm openen met EXPLICIETE kleur (nooit default wit)
  socket.emit('gameJoined', {
    roomId,
    color: joinerColor,
    gameInfo: {
      wit: g.wit,
      zwart: g.zwart,
      started: true,
      finished: false,
      hasClock: g.hasClock,
      tempoLabel: g.tempoLabel,
      whiteTime: g.whiteTime,
      blackTime: g.blackTime
    }
  });

  // Beide spelers: startGame met hun eigen kleur
  for (const s of hostSocks) {
    s.emit('startGame', {
      wit: g.wit,
      zwart: g.zwart,
      tempoLabel: g.tempoLabel,
      hasClock: g.hasClock,
      whiteTime: g.whiteTime,
      blackTime: g.blackTime,
      yourColor: hostColor,
      roomId
    });
  }

  socket.emit('startGame', {
    wit: g.wit,
    zwart: g.zwart,
    tempoLabel: g.tempoLabel,
    hasClock: g.hasClock,
    whiteTime: g.whiteTime,
    blackTime: g.blackTime,
    yourColor: joinerColor,
    roomId
  });

  // Klok meteen een tick-update sturen zodat clients synchroon starten
  if (g.hasClock) {
    io.to(roomId).emit('clockUpdate', {
      whiteTime: g.whiteTime,
      blackTime: g.blackTime
    });
  }

  updateLobby();

  console.log(
    'Partij gestart:', roomId,
    '— host', hostColor, ', joiner', joinerColor
  );
});

  // 5. ZETTEN
  socket.on('move', ({ roomId, move } = {}) => {
    const g = games[roomId];

    if (!g || g.finished || !g.started) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;
    if (!move || !move.from || !move.to) return;

    const spelerAanZet =
      g.turn === 'w' ? g.wit : g.zwart;

    if (socket.playerName !== spelerAanZet) {
      return;
    }

    // Extra tijd na een zet.
    if (g.hasClock) {
      if (g.turn === 'w') {
        g.whiteTime += g.increment;
      } else {
        g.blackTime += g.increment;
      }
    }

    g.turn = g.turn === 'w' ? 'b' : 'w';

    // Zet naar de tegenstander sturen.
    socket.to(roomId).emit('move', move);

    io.to(roomId).emit('clockUpdate', {
      whiteTime: g.whiteTime,
      blackTime: g.blackTime
    });
  });

  // 6. PARTIJ BEËINDIGEN
  socket.on('finishGame', ({ roomId, reden } = {}) => {
    const g = games[roomId];

    if (!g || g.finished || !g.started) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;

    g.finished = true;

    io.to(roomId).emit(
      'gameOver',
      reden || 'De partij is afgelopen.'
    );

    updateLobby();
  });

  // 7. OPGEVEN
  socket.on('resign', (roomId) => {
    const g = games[roomId];

    if (!g || g.finished || !g.started) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;

    g.finished = true;

    const winnaar =
      socket.playerName === g.wit ? g.zwart : g.wit;

    io.to(roomId).emit(
      'gameOver',
      `${socket.playerName} heeft opgegeven. ${winnaar} wint!`
    );

    updateLobby();
  });

  // 8. REMISE AANBIEDEN
  socket.on('offerDraw', (roomId) => {
    const g = games[roomId];

    if (!g || g.finished || !g.started) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;

    socket.to(roomId).emit(
      'drawOffered',
      socket.playerName
    );
  });

  // 9. REMISE ACCEPTEREN
  socket.on('acceptDraw', (roomId) => {
    const g = games[roomId];

    if (!g || g.finished || !g.started) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;

    g.finished = true;

    io.to(roomId).emit(
      'gameOver',
      'Remise overeengekomen!'
    );

    updateLobby();
  });

  // 10. REMISE WEIGEREN
  socket.on('declineDraw', (roomId) => {
    const g = games[roomId];

    if (!g || g.finished || !g.started) return;
    if (!zitInRoom(socket, roomId)) return;
    if (!isSpelerVanPartij(socket, g)) return;

    socket.to(roomId).emit('drawDeclined');
  });

  // 11. TERUG NAAR DE LOBBY
  socket.on('returnToLobby', (roomId) => {
    const g = games[roomId];

    if (!socket.playerName) {
      return socket.emit(
        'returnToLobbyError',
        'Je bent niet ingelogd.'
      );
    }

    if (!g) {
      return socket.emit(
        'returnToLobbyError',
        'Dit bord bestaat niet meer.'
      );
    }

    if (!zitInRoom(socket, roomId) || !isSpelerVanPartij(socket, g)) {
      return socket.emit(
        'returnToLobbyError',
        'Je hoort niet bij deze partij.'
      );
    }

    // Een actieve partij mag niet verlaten worden.
    if (g.started && !g.finished) {
      return socket.emit(
        'returnToLobbyError',
        'Je kunt pas terug naar de lobby als de partij afgelopen is.'
      );
    }

    // Een openstaand bord verlaten.
    if (!g.started && !g.finished) {
      // Alleen de host kan het openstaande bord verlaten.
      if (
        socket.playerName !== g.host &&
        socket.playerName !== g.wit &&
        socket.playerName !== g.zwart
      ) {
        return socket.emit(
          'returnToLobbyError',
          'Je kunt dit bord niet verlaten.'
        );
      }

      socket.leave(roomId);
      delete games[roomId];

      socket.emit('returnedToLobby');
      updateLobby();

      return;
    }

    // Afgelopen partij verlaten.
    socket.leave(roomId);

    socket.emit('returnedToLobby');

    // Partij verwijderen zodra beide spelers weg zijn.
    verwijderPartijAlsIedereenVertrokkenIs(roomId, g);

    updateLobby();
  });

  // 12. VERBINDING VERBROKEN
  socket.on('disconnect', () => {
    // playerName blijft tot de socket weg is; update ná cleanup via tick
    // We broadcast na een microtask zodat deze socket uit io.sockets is
    setImmediate(() => updateOnline());

    for (const [roomId, g] of Object.entries(games)) {

      const isWit = g.witSocket === socket.id;
      const isZwart = g.zwartSocket === socket.id;
      const isHost = g.hostSocket === socket.id;

      if (!isWit && !isZwart && !isHost) continue;

      // Openstaand bord verwijderen als de host wegvalt.
      if (!g.started) {
        delete games[roomId];
        updateLobby();
        continue;
      }

      // Actieve partij beëindigen bij verbindingsverlies.
      if (!g.finished) {
        g.finished = true;

        io.to(roomId).emit(
          'gameOver',
          `${socket.playerName || 'Een speler'} heeft de verbinding verbroken.`
        );

        updateLobby();
      }

      // Een afgelopen partij wordt opgeruimd als iedereen weg is.
      verwijderPartijAlsIedereenVertrokkenIs(roomId, g);
    }
  });

});

// SERVER STARTEN
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(
    `TSC Schaakserver actief op poort ${PORT}`
  );
});
