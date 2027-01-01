
<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Twellose Schaakclub - Online Lobby</title>

  <link rel="stylesheet" href="https://unpkg.com/@chrisoakman/chessboardjs@1.0.0/dist/chessboard-1.0.0.min.css">

  <style>
    body {
      font-family: Arial, sans-serif;
      max-width: 600px;
      margin: 20px auto;
      padding: 0 15px;
      background: #f4f4f4;
    }

    .kaart {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 5px rgba(0,0,0,0.1);
    }

    input, select, button {
      padding: 10px;
      margin: 6px 0;
      font-size: 15px;
      box-sizing: border-box;
    }

    input {
      width: 100%;
      border: 1px solid #ccc;
      border-radius: 4px;
    }

    button {
      background: #0056b3;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
    }

    button:hover {
      opacity: 0.9;
    }

    button:disabled {
      background: #ccc;
      cursor: not-allowed;
    }

    .link-knop {
      background: none;
      color: #0056b3;
      text-decoration: underline;
      padding: 0;
      font-size: 14px;
    }

    ul {
      list-style: none;
      padding: 0;
    }

    li {
      padding: 10px;
      border-bottom: 1px solid #eee;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }

    .klok-balk {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #222;
      color: #fff;
      padding: 8px 14px;
      border-radius: 4px;
      margin: 8px auto;
      max-width: 450px;
      font-weight: bold;
    }

    .tijd {
      font-family: monospace;
      font-size: 20px;
      background: #444;
      padding: 2px 8px;
      border-radius: 4px;
    }

    .knoppen-rij {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
      margin-top: 15px;
    }

    #remise-melding {
      background: #fff3cd;
      border: 1px solid #ffeeba;
      padding: 12px;
      border-radius: 6px;
      margin: 10px auto;
      max-width: 450px;
      text-align: center;
    }

    #einde-melding {
      display: none;
      background: #d4edda;
      border: 1px solid #c3e6cb;
      padding: 12px;
      border-radius: 6px;
      margin: 10px auto;
      text-align: center;
      color: #155724;
      font-weight: bold;
    }

    #melding {
      margin-top: 10px;
      padding: 10px;
      border-radius: 5px;
      display: none;
    }

    #melding.fout {
      display: block;
      color: #842029;
      background: #f8d7da;
    }
  </style>
</head>

<body>

  <!-- INLOGGEN -->
  <div id="auth-scherm" class="kaart">
    <h2 id="auth-titel">Twellose Schaakclub - Inloggen</h2>

    <input type="text" id="input-naam"
      placeholder="Jouw voor- en achternaam">

    <input type="password" id="input-wachtwoord"
      placeholder="Wachtwoord">

    <div id="registratie-veld" style="display:none;">
      <input type="text" id="input-clubcode"
        placeholder="Clubcode">
    </div>

    <button id="actie-knop" onclick="verstuurAuth()">
      Inloggen
    </button>

    <p id="auth-fout" style="color:red;font-size:14px;"></p>

    <p style="margin-top:15px;font-size:14px;">
      <span id="wissel-tekst">Nog geen account?</span>
      <button class="link-knop" onclick="wisselModus()" id="wissel-knop">
        Registreer met clubcode
      </button>
    </p>
  </div>

  <!-- LOBBY -->
  <div id="lobby-scherm" class="kaart" style="display:none;">
    <h2>Welkom, <span id="speler-naam"></span>!</h2>

    <div style="background:#eef4fb;padding:12px;border-radius:6px;margin-bottom:15px;">
      <strong>Nieuw potje starten:</strong><br>

      <select id="tempo-keuze">
        <option value="3,0">Blitz: 3 min</option>
        <option value="3,2">Blitz: 3 min + 2 sec</option>
        <option value="5,0" selected>Blitz: 5 min</option>
        <option value="5,3">Blitz: 5 min + 3 sec</option>
        <option value="10,0">Rapid: 10 min</option>
        <option value="15,5">Rapid: 15 min + 5 sec</option>
        <option value="0,0">Vrij schaken (zonder klok)</option>
      </select>

      <button onclick="maakPotje()">Start bord</button>
    </div>

    <h3>Openstaande borden:</h3>
    <ul id="games-list">
      <li>Laden...</li>
    </ul>
  </div>

  <!-- SCHAAKBORD -->
  <div id="game-scherm" class="kaart" style="display:none;">

    <p id="status-tekst" style="text-align:center;font-weight:bold;">
      Wachten op tegenstander...
    </p>

    <div id="einde-melding">
      De partij is afgelopen. Je kunt terug naar de lobby.
    </div>

    <div id="remise-melding" style="display:none;">
      <p>
        <strong>
          <span id="remise-aanbieder"></span> biedt remise aan!
        </strong>
      </p>

      <button onclick="beantwoordRemise(true)" style="background:#28a745;">
        Accepteren (½-½)
      </button>

      <button onclick="beantwoordRemise(false)" style="background:#dc3545;">
        Weigeren
      </button>
    </div>

    <div class="klok-balk">
      <span id="naam-boven">Tegenstander</span>
      <span id="klok-boven" class="tijd">--:--</span>
    </div>

    <div id="myBoard"
      style="width:100%;max-width:450px;margin:0 auto;">
    </div>

    <div class="klok-balk">
      <span id="naam-onder">Jij</span>
      <span id="klok-onder" class="tijd">--:--</span>
    </div>

    <div class="knoppen-rij">

      <button id="knop-remise"
        onclick="biedRemise()"
        style="background:#e0a800;color:#000;"
        disabled>
        Remise aanbieden
      </button>

      <button id="knop-opgeven"
        onclick="geefOp()"
        style="background:#dc3545;"
        disabled>
        Opgeven
      </button>

      <button onclick="downloadPGN()"
        style="background:#28a745;">
        Download PGN
      </button>

      <button id="knop-lobby"
        onclick="terugNaarLobby()"
        style="background:#666;"
        disabled>
        Terug naar lobby
      </button>
    </div>
  </div>

  <div id="melding"></div>
          

<script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js"></script>
<script src="https://unpkg.com/@chrisoakman/chessboardjs@1.0.0/dist/chessboard-1.0.0.min.js"></script>
<script src="/socket.io/socket.io.js"></script>

<script>
const socket = io();

let isRegistreren = false;
let board = null;
let game = new Chess();

let huidigeRoom = null;
let mijnKleur = 'white';
let mijnNaam = '';
let witSpeler = '';
let zwartSpeler = '';

let spelAfgelopen = false;
let partijGestart = false;
let remiseAangeboden = false;

// MELDINGEN
function melding(tekst) {
  const el = document.getElementById('melding');
  el.innerText = tekst;
  el.className = 'fout';
}

function wisMelding() {
  const el = document.getElementById('melding');
  el.innerText = '';
  el.className = '';
  el.style.display = 'none';
}

// INLOGGEN EN REGISTREREN
function wisselModus() {
  isRegistreren = !isRegistreren;

  document.getElementById('auth-fout').innerText = '';

  document.getElementById('registratie-veld').style.display =
    isRegistreren ? 'block' : 'none';

  document.getElementById('auth-titel').innerText =
    isRegistreren ? 'Account aanmaken' :
    'Twellose Schaakclub - Inloggen';

  document.getElementById('actie-knop').innerText =
    isRegistreren ? 'Registreren' : 'Inloggen';

  document.getElementById('wissel-tekst').innerText =
    isRegistreren ? 'Al een account?' : 'Nog geen account?';

  document.getElementById('wissel-knop').innerText =
    isRegistreren ? 'Log hier in' :
    'Registreer met clubcode';
}

function verstuurAuth() {
  const naam = document.getElementById('input-naam').value.trim();
  const wachtwoord =
    document.getElementById('input-wachtwoord').value;

  if (!naam || !wachtwoord) {
    document.getElementById('auth-fout').innerText =
      'Vul je naam en wachtwoord in.';
    return;
  }

  if (!socket.connected) {
    document.getElementById('auth-fout').innerText =
      'Geen verbinding met de server.';
    return;
  }

  if (isRegistreren) {
    const clubcode =
      document.getElementById('input-clubcode').value;

    socket.emit('register', {
      naam,
      wachtwoord,
      clubcode
    });
  } else {
    socket.emit('login', {
      naam,
      wachtwoord
    });
  }
}

socket.on('authError', (msg) => {
  document.getElementById('auth-fout').innerText = msg;
});

socket.on('loginSuccess', (naam) => {
  mijnNaam = naam;

  document.getElementById('auth-scherm').style.display = 'none';
  document.getElementById('lobby-scherm').style.display = 'block';
  document.getElementById('speler-naam').innerText = naam;

  wisMelding();
});

// VERBINDING
socket.on('connect_error', () => {
  melding('Verbinding met de schaakserver mislukt.');
});

// LOBBY
socket.on('lobbyUpdate', (games) => {
  const list = document.getElementById('games-list');
  list.innerHTML = '';

  for (const [id, info] of Object.entries(games)) {
    const li = document.createElement('li');

    const span = document.createElement('span');
    span.innerText =
      `${info.wit} (${info.tempoLabel})`;

    const button = document.createElement('button');
    button.innerText = 'Meespelen';

    button.onclick = () => {
      doeMee(id);
    };

    li.appendChild(span);
    li.appendChild(button);

    list.appendChild(li);
  }

  if (Object.keys(games).length === 0) {
    list.innerHTML =
      '<li>Geen openstaande potjes. Start er zelf een!</li>';
  }
});

// NIEUW POTJE
function maakPotje() {
  if (!socket.connected) {
    melding('Geen verbinding met de server.');
    return;
  }

  const [min, inc] =
    document.getElementById('tempo-keuze')
      .value.split(',').map(Number);

  wisMelding();

  socket.emit('createGame', {
    minutes: min,
    increment: inc
  });
}

// MEESPELEN
function doeMee(roomId) {
  if (!socket.connected) {
    melding('Geen verbinding met de schaakserver.');
    return;
  }

  if (!mijnNaam) {
    melding('Je bent niet ingelogd.');
    return;
  }

  wisMelding();

  socket.emit('joinGame', roomId);
}

socket.on('joinGameError', (msg) => {
  melding(msg);
});

socket.on('createGameError', (msg) => {
  melding(msg);
});

// PARTIJ OPENEN
socket.on('gameJoined', ({ roomId, color, gameInfo }) => {
  huidigeRoom = roomId;
  mijnKleur = color;

  spelAfgelopen = false;
  partijGestart = !!gameInfo.started;
  remiseAangeboden = false;

  game.reset();

  witSpeler = gameInfo.wit || '';
  zwartSpeler = gameInfo.zwart || '';

  document.getElementById('lobby-scherm').style.display = 'none';
  document.getElementById('game-scherm').style.display = 'block';

  document.getElementById('naam-onder').innerText = mijnNaam;

  document.getElementById('naam-boven').innerText =
    mijnKleur === 'white'
      ? (gameInfo.zwart || 'Tegenstander')
      : (gameInfo.wit || 'Tegenstander');

  document.getElementById('status-tekst').innerText =
    partijGestart
      ? 'Partij bezig'
      : 'Wachten op tegenstander...';

  document.getElementById('einde-melding').style.display = 'none';
  document.getElementById('remise-melding').style.display = 'none';

  document.getElementById('knop-remise').disabled = !partijGestart;
  document.getElementById('knop-opgeven').disabled = !partijGestart;

  // Terug naar de lobby mag als de partij nog niet gestart is.
  document.getElementById('knop-lobby').disabled = partijGestart;

  updateKlokWeergave(
    gameInfo.whiteTime,
    gameInfo.blackTime,
    gameInfo.hasClock
  );

  startBord();
});

// PARTIJ START
socket.on('startGame', (info) => {
  witSpeler = info.wit;
  zwartSpeler = info.zwart;

  partijGestart = true;

  document.getElementById('status-tekst').innerText =
    `Partij bezig (${info.tempoLabel})`;

  document.getElementById('naam-boven').innerText =
    mijnKleur === 'white' ? info.zwart : info.wit;

  document.getElementById('knop-remise').disabled = false;
  document.getElementById('knop-opgeven').disabled = false;

  // Tijdens de actieve partij is teruggaan geblokkeerd.
  document.getElementById('knop-lobby').disabled = true;
});

// KLOK
socket.on('clockUpdate', ({ whiteTime, blackTime }) => {
  updateKlokWeergave(whiteTime, blackTime, true);
});

function updateKlokWeergave(wSec, bSec, hasClock) {
  if (!hasClock) {
    document.getElementById('klok-boven').innerText = 'Geen klok';
    document.getElementById('klok-onder').innerText = 'Geen klok';
    return;
  }

  const mijnTijd =
    mijnKleur === 'white' ? wSec : bSec;

  const tegenTijd =
    mijnKleur === 'white' ? bSec : wSec;

  document.getElementById('klok-onder').innerText =
    formatTijd(mijnTijd);

  document.getElementById('klok-boven').innerText =
    formatTijd(tegenTijd);
}

function formatTijd(sec) {
  sec = Math.max(0, Number(sec) || 0);

  const m = Math.floor(sec / 60);
  const s = sec % 60;

  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// OPGEVEN
function geefOp() {
  if (spelAfgelopen || !partijGestart) return;

  if (confirm('Weet je zeker dat je wilt opgeven?')) {
    socket.emit('resign', huidigeRoom);
  }
}

// REMISE AANBIEDEN
function biedRemise() {
  if (spelAfgelopen || !partijGestart || remiseAangeboden) return;

  socket.emit('offerDraw', huidigeRoom);

  remiseAangeboden = true;

  const knop = document.getElementById('knop-remise');
  knop.innerText = 'Remise aangeboden...';
  knop.disabled = true;
}

// REMISE ONTVANGEN
socket.on('drawOffered', (aanbieder) => {
  if (spelAfgelopen) return;

  document.getElementById('remise-aanbieder').innerText = aanbieder;
  document.getElementById('remise-melding').style.display = 'block';
});

// REMISE BEANTWOORDEN
function beantwoordRemise(geaccepteerd) {
  document.getElementById('remise-melding').style.display = 'none';

  if (geaccepteerd) {
    socket.emit('acceptDraw', huidigeRoom);
  } else {
    socket.emit('declineDraw', huidigeRoom);
  }
}

socket.on('drawDeclined', () => {
  alert('Je tegenstander heeft het remise-aanbod afgewezen.');

  remiseAangeboden = false;

  const knop = document.getElementById('knop-remise');
  knop.innerText = 'Remise aanbieden';
  knop.disabled = spelAfgelopen;
});

// SCHAAKBORD
function startBord() {
  if (board) {
    board.destroy();
    board = null;
  }

  document.getElementById('myBoard').innerHTML = '';

  board = Chessboard('myBoard', {
    draggable: true,
    orientation: mijnKleur,
    position: 'start',

    pieceTheme:
      'https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png',

    onDrop: (source, target) => {
      if (spelAfgelopen || !partijGestart) {
        return 'snapback';
      }

      if (
        (game.turn() === 'w' && mijnKleur !== 'white') ||
        (game.turn() === 'b' && mijnKleur !== 'black')
      ) {
        return 'snapback';
      }

      const move = game.move({
        from: source,
        to: target,
        promotion: 'q'
      });

      if (move === null) return 'snapback';

      socket.emit('move', {
        roomId: huidigeRoom,
        move
      });

      controleerSpelEinde();

      return undefined;
    }
  });

  window.addEventListener('resize', board.resize);
}

socket.on('move', (move) => {
  if (spelAfgelopen) return;

  const result = game.move(move);

  if (result && board) {
    board.position(game.fen());
    controleerSpelEinde();
  }
});

// PARTIJEINDE CONTROLEREN
function controleerSpelEinde() {
  if (spelAfgelopen || !partijGestart) return;

  if (game.in_checkmate()) {
    socket.emit('finishGame', {
      roomId: huidigeRoom,
      reden: 'Schaakmat!'
    });
  } else if (game.in_draw()) {
    socket.emit('finishGame', {
      roomId: huidigeRoom,
      reden: 'Remise!'
    });
  }
}
</script>


<script>
// PARTIJ AFGELOPEN
socket.on('gameOver', (reden) => {
  if (spelAfgelopen) return;

  spelAfgelopen = true;

  document.getElementById('status-tekst').innerText = reden;

  document.getElementById('remise-melding').style.display = 'none';
  document.getElementById('einde-melding').style.display = 'block';

  document.getElementById('knop-remise').disabled = true;
  document.getElementById('knop-opgeven').disabled = true;

  // Na afloop mag terug naar de lobby.
  document.getElementById('knop-lobby').disabled = false;

  alert(reden);
});

// TERUG NAAR DE LOBBY
function terugNaarLobby() {
  if (!huidigeRoom) return;

  if (partijGestart && !spelAfgelopen) {
    melding('Je kunt tijdens een actieve partij niet terug naar de lobby.');
    return;
  }

  socket.emit('returnToLobby', huidigeRoom);
}

socket.on('returnToLobbyError', (msg) => {
  melding(msg);
});

// TERUGKEER BEVESTIGD
socket.on('returnedToLobby', () => {
  if (board) {
    board.destroy();
    board = null;
  }

  document.getElementById('myBoard').innerHTML = '';

  game.reset();

  huidigeRoom = null;
  spelAfgelopen = false;
  partijGestart = false;
  remiseAangeboden = false;

  witSpeler = '';
  zwartSpeler = '';

  document.getElementById('game-scherm').style.display = 'none';
  document.getElementById('lobby-scherm').style.display = 'block';

  document.getElementById('status-tekst').innerText =
    'Wachten op tegenstander...';

  document.getElementById('einde-melding').style.display = 'none';
  document.getElementById('remise-melding').style.display = 'none';

  document.getElementById('knop-lobby').disabled = true;
  document.getElementById('knop-remise').disabled = true;
  document.getElementById('knop-opgeven').disabled = true;

  document.getElementById('knop-remise').innerText =
    'Remise aanbieden';

  document.getElementById('klok-boven').innerText = '--:--';
  document.getElementById('klok-onder').innerText = '--:--';

  wisMelding();

  // BELANGRIJK:
  // We loggen niet uit.
  // We verbreken de socketverbinding niet.
  // De speler blijft ingelogd.
});

// PGN DOWNLOADEN
function downloadPGN() {
  game.header(
    'Event', 'Twellose Schaakclub Online',
    'White', witSpeler || 'Wit',
    'Black', zwartSpeler || 'Zwart'
  );

  const blob = new Blob([game.pgn()], {
    type: 'text/plain'
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  a.href = url;
  a.download =
    `TSC-partij-${new Date().toISOString().slice(0,10)}.pgn`;

  a.click();

  URL.revokeObjectURL(url);
}
</script>

</body>
</html>
