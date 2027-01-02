const socket = io({
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  // Client volgt de server-heartbeat (Engine.IO ping/pong)
  timeout: 20000
});

// Sessie behouden bij korte verbindingsonderbrekingen
let opgeslagenLogin = null; // { naam, wachtwoord }
let wasIngelogd = false;
let isHerinloggen = false;

// Extra app-level ping als backup (proxies / slapende tabs).
// Gebruikt socket.io "volatile" zodat het de buffer niet vol zet.
const APP_PING_MS = 15000;
let appPingTimer = null;

function startAppPing() {
  stopAppPing();
  appPingTimer = setInterval(() => {
    if (socket.connected) {
      // Volatile: mag wegvallen bij slechte verbinding, geen queue
      socket.volatile.emit('keepAlive', { t: Date.now() });
    }
  }, APP_PING_MS);
}

function stopAppPing() {
  if (appPingTimer) {
    clearInterval(appPingTimer);
    appPingTimer = null;
  }
}

function probeerOpnieuwInloggen() {
  if (!opgeslagenLogin || !wasIngelogd) return;
  if (!socket.connected) return;
  if (isHerinloggen) return;

  isHerinloggen = true;
  socket.emit('login', {
    naam: opgeslagenLogin.naam,
    wachtwoord: opgeslagenLogin.wachtwoord
  });
}

function herstelVerbinding() {
  if (!socket.connected) {
    socket.connect();
  } else {
    // Direct verkeer forceren + sessie herstellen
    socket.volatile.emit('keepAlive', { t: Date.now() });
    probeerOpnieuwInloggen();
  }
}

socket.on('connect', () => {
  startAppPing();
  // Na (re)connect: opnieuw inloggen zodat de server je weer kent
  probeerOpnieuwInloggen();
});

socket.on('disconnect', () => {
  stopAppPing();
  isHerinloggen = false;
  if (wasIngelogd) {
    melding('Verbinding verbroken. Bezig met opnieuw verbinden…');
  }
});

// Tab weer zichtbaar (na slaap / achtergrond): meteen herstellen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wasIngelogd) {
    herstelVerbinding();
  }
});

// Online na offline (Wi‑Fi terug)
window.addEventListener('online', () => {
  if (wasIngelogd) herstelVerbinding();
});

if (socket.connected) {
  startAppPing();
}


let isRegistreren = false;
let board = null;
let game = new Chess();

let huidigeRoom = null;
let mijnKleur = 'white';
let mijnNaam = '';
let priveNaar = null; // naam van ontvanger voor privébericht
let witSpeler = '';
let zwartSpeler = '';

let spelAfgelopen = false;
let partijGestart = false;
let remiseAangeboden = false;

// Klik-zetten & promotie
let geselecteerdVeld = null;
let wachtendePromotie = null; // { source, target } zolang de dialoog open is
let netGesleept = false;      // voorkomt dat mouseup-na-drag als klik telt
let sleepBron = null;         // veld waarvandaan gesleept wordt

// MELDINGEN
function melding(tekst) {
  const el = document.getElementById('melding');
  el.innerText = tekst;
  el.className = 'fout';
  el.style.display = 'block';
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
      document.getElementById('input-clubcode').value.trim();

    // Onthouden voor automatische herlogin na reconnect
    opgeslagenLogin = { naam, wachtwoord };

    socket.emit('register', {
      naam,
      wachtwoord,
      clubcode
    });
  } else {
    opgeslagenLogin = { naam, wachtwoord };

    socket.emit('login', {
      naam,
      wachtwoord
    });
  }
}

socket.on('authError', (msg) => {
  isHerinloggen = false;
  if (wasIngelogd && opgeslagenLogin) {
    // Herlogin mislukt (bijv. wachtwoord gewijzigd) — terug naar inlogscherm
    wasIngelogd = false;
    mijnNaam = '';
    opgeslagenLogin = null;
    document.getElementById('auth-scherm').style.display = 'block';
    document.getElementById('lobby-scherm').style.display = 'none';
    document.getElementById('game-scherm').style.display = 'none';
    melding(msg || 'Sessie verlopen. Log opnieuw in.');
  }
  document.getElementById('auth-fout').innerText = msg;
});

socket.on('loginSuccess', (naam) => {
  mijnNaam = naam;
  wasIngelogd = true;
  isHerinloggen = false;

  // Bij herlogin na reconnect: schermen niet opnieuw forceren
  const gameScherm = document.getElementById('game-scherm');
  const inPartij =
    gameScherm && gameScherm.style.display !== 'none' && !!huidigeRoom;

  if (!inPartij) {
    document.getElementById('auth-scherm').style.display = 'none';
    document.getElementById('lobby-scherm').style.display = 'block';
  }

  const naamEl = document.getElementById('speler-naam');
  if (naamEl) naamEl.innerText = naam;

  wisMelding();
  socket.emit('getOnline');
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
    const hostNaam = info.wachtend || info.wit;
    span.innerText = `${hostNaam} (${info.tempoLabel})`;

    const button = document.createElement('button');
    button.innerText = 'Meespelen';

    button.onclick = () => {
      const eigenBord =
        String(hostNaam).trim().toLowerCase() ===
        String(mijnNaam).trim().toLowerCase();

      if (eigenBord) {
        const el = document.getElementById('melding');

        el.innerText =
          'Je kunt niet tegen jezelf spelen. ' +
          'Log in met een ander account om mee te spelen.';

        el.className = 'fout';
        el.style.display = 'block';

        return;
      }

      wisMelding();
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

// ONLINE SPELERS
socket.on('onlineUpdate', (namen) => {
  const list = document.getElementById('online-list');
  const aantalEl = document.getElementById('online-aantal');
  if (!list || !aantalEl) return;

  aantalEl.innerText = String(namen.length);
  list.innerHTML = '';

  if (namen.length === 0) {
    list.innerHTML = '<li>Nog niemand online</li>';
    // Ontvanger is offline geworden
    if (priveNaar) {
      wisPriveOntvanger();
    }
    return;
  }

  const onlineLower = new Set(
    namen.map((n) => String(n).trim().toLowerCase())
  );

  // Als geselecteerde privé-ontvanger offline is: reset
  if (
    priveNaar &&
    !onlineLower.has(String(priveNaar).trim().toLowerCase())
  ) {
    wisPriveOntvanger();
  }

  for (const naam of namen) {
    const li = document.createElement('li');
    const isJij =
      String(naam).trim().toLowerCase() ===
      String(mijnNaam).trim().toLowerCase();
    const isGeselecteerd =
      priveNaar &&
      String(naam).trim().toLowerCase() ===
        String(priveNaar).trim().toLowerCase();

    if (isJij) {
      li.className = 'jij';
      li.innerHTML =
        '<span class="status-punt"></span>' +
        escapeHtml(naam) + ' (jij)';
    } else {
      li.className = 'klikbaar' + (isGeselecteerd ? ' geselecteerd' : '');
      li.title = 'Klik voor een privébericht';
      li.innerHTML =
        '<span class="status-punt"></span>' +
        '<span class="online-naam">' + escapeHtml(naam) + '</span>' +
        '<button type="button" class="pm-knop" title="Privébericht">✉</button>';
      li.addEventListener('click', () => {
        kiesPriveOntvanger(naam);
      });
    }

    list.appendChild(li);
  }
});

// ===== LOBBY-CHAT =====
function escapeHtml(tekst) {
  return String(tekst)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatChatTijd(ts) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function voegChatBerichtToe(bericht, scroll = true) {
  const box = document.getElementById('chat-berichten');
  if (!box) return;

  const isPrive = !!bericht.prive;
  const van = bericht.van || bericht.naam;
  const naar = bericht.naar || '';

  const isEigen =
    String(van).trim().toLowerCase() ===
    String(mijnNaam).trim().toLowerCase();

  const p = document.createElement('p');
  let classes = 'chat-regel';
  if (isEigen) classes += ' eigen';
  if (isPrive) classes += ' prive';
  p.className = classes;

  let label;
  if (isPrive) {
    if (isEigen) {
      label = `Privé aan ${escapeHtml(naar)}:`;
    } else {
      label = `Privé van ${escapeHtml(van)}:`;
    }
  } else if (isEigen) {
    label = `${escapeHtml(van)} (jij):`;
  } else {
    label = `${escapeHtml(van)}:`;
  }

  p.innerHTML =
    `<span class="chat-tijd">${formatChatTijd(bericht.tijd)}</span>` +
    `<span class="chat-naam">${label}</span> ` +
    escapeHtml(bericht.tekst);

  box.appendChild(p);

  if (scroll) {
    box.scrollTop = box.scrollHeight;
  }
}

function verstuurChat() {
  const input = document.getElementById('chat-input');
  if (!input) return;

  const tekst = input.value.trim();
  if (!tekst) return;

  if (!socket.connected || !mijnNaam) {
    melding('Je bent niet verbonden.');
    return;
  }

  if (priveNaar) {
    socket.emit('privateChat', { naar: priveNaar, tekst });
  } else {
    socket.emit('lobbyChat', tekst);
  }

  input.value = '';
  input.focus();
}

function kiesPriveOntvanger(naam) {
  if (!naam) return;
  if (
    String(naam).trim().toLowerCase() ===
    String(mijnNaam).trim().toLowerCase()
  ) {
    return;
  }

  // Toggle: opnieuw klikken op dezelfde naam = terug naar lobby-chat
  if (
    priveNaar &&
    String(priveNaar).trim().toLowerCase() ===
      String(naam).trim().toLowerCase()
  ) {
    wisPriveOntvanger();
    return;
  }

  priveNaar = naam;
  updatePriveUi();

  const input = document.getElementById('chat-input');
  if (input) input.focus();
}

function wisPriveOntvanger() {
  priveNaar = null;
  updatePriveUi();
}

function updatePriveUi() {
  const banner = document.getElementById('prive-banner');
  const input = document.getElementById('chat-input');
  const list = document.getElementById('online-list');

  if (banner) {
    if (priveNaar) {
      banner.style.display = 'flex';
      banner.innerHTML =
        '<span>Privébericht aan <strong>' +
        escapeHtml(priveNaar) +
        '</strong></span>' +
        '<button type="button" class="link-knop" onclick="wisPriveOntvanger()">Annuleren</button>';
    } else {
      banner.style.display = 'none';
      banner.innerHTML = '';
    }
  }

  if (input) {
    input.placeholder = priveNaar
      ? 'Privébericht aan ' + priveNaar + '...'
      : 'Bericht aan de lobby...';
  }

  // Highlight in online-lijst
  if (list) {
    for (const li of list.querySelectorAll('li.klikbaar')) {
      const naamEl = li.querySelector('.online-naam');
      const n = naamEl ? naamEl.textContent : '';
      const match =
        priveNaar &&
        String(n).trim().toLowerCase() ===
          String(priveNaar).trim().toLowerCase();
      li.classList.toggle('geselecteerd', !!match);
    }
  }
}

socket.on('lobbyChat', (bericht) => {
  voegChatBerichtToe(bericht, true);
});

socket.on('privateChat', (bericht) => {
  voegChatBerichtToe(bericht, true);
});

socket.on('privateChatError', (tekst) => {
  melding(tekst || 'Privébericht mislukt.');
});

// Enter = versturen (script staat onderaan de pagina, DOM is al klaar)
(function koppelChatInput() {
  const input = document.getElementById('chat-input');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        verstuurChat();
      }
    });
  }

  const partijInput = document.getElementById('partij-chat-input');
  if (partijInput) {
    partijInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        verstuurPartijChat();
      }
    });
  }
})();

// ===== PARTIJ-CHAT (alleen tegenstander) =====
function wisPartijChat() {
  const box = document.getElementById('partij-chat-berichten');
  if (box) box.innerHTML = '';
}

function voegPartijChatToe(bericht, scroll = true) {
  const box = document.getElementById('partij-chat-berichten');
  if (!box) return;

  const isEigen =
    String(bericht.naam).trim().toLowerCase() ===
    String(mijnNaam).trim().toLowerCase();

  const p = document.createElement('p');
  p.className = 'chat-regel' + (isEigen ? ' eigen' : '');
  p.innerHTML =
    `<span class="chat-tijd">${formatChatTijd(bericht.tijd)}</span>` +
    `<span class="chat-naam">${escapeHtml(bericht.naam)}:</span> ` +
    escapeHtml(bericht.tekst);

  box.appendChild(p);

  if (scroll) {
    box.scrollTop = box.scrollHeight;
  }
}

function verstuurPartijChat() {
  const input = document.getElementById('partij-chat-input');
  if (!input) return;

  const tekst = input.value.trim();
  if (!tekst) return;

  if (!socket.connected || !mijnNaam || !huidigeRoom) {
    return;
  }

  socket.emit('gameChat', {
    roomId: huidigeRoom,
    tekst
  });

  input.value = '';
  input.focus();
}

socket.on('gameChat', (bericht) => {
  voegPartijChatToe(bericht, true);
});

socket.on('gameChatHistory', (berichten) => {
  const box = document.getElementById('partij-chat-berichten');
  if (!box) return;

  box.innerHTML = '';
  for (const b of berichten) {
    voegPartijChatToe(b, false);
  }
  box.scrollTop = box.scrollHeight;
});

// NIEUW POTJE
function maakPotje() {
  if (!socket.connected) {
    melding('Geen verbinding met de server. Even geduld…');
    probeerOpnieuwInloggen();
    return;
  }
  if (!mijnNaam && opgeslagenLogin) {
    melding('Sessie herstellen…');
    probeerOpnieuwInloggen();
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
    melding('Geen verbinding met de schaakserver. Even geduld…');
    probeerOpnieuwInloggen();
    return;
  }

  if (!mijnNaam) {
    if (opgeslagenLogin) {
      melding('Sessie herstellen…');
      probeerOpnieuwInloggen();
      return;
    }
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
  // Kleur kan null zijn zolang de host op een tegenstander wacht
  mijnKleur = color || 'white';

  spelAfgelopen = false;
  partijGestart = !!gameInfo.started;
  remiseAangeboden = false;
  geselecteerdVeld = null;
  wachtendePromotie = null;
  verbergPromotieDialog();

  game.reset();

  witSpeler = gameInfo.wit || '';
  zwartSpeler = gameInfo.zwart || '';

  document.getElementById('lobby-scherm').style.display = 'none';
  document.getElementById('game-scherm').style.display = 'block';

  document.getElementById('naam-onder').innerText = mijnNaam;

  if (color) {
    document.getElementById('naam-boven').innerText =
      mijnKleur === 'white'
        ? (gameInfo.zwart || 'Tegenstander')
        : (gameInfo.wit || 'Tegenstander');
  } else {
    document.getElementById('naam-boven').innerText = 'Tegenstander';
  }

  document.getElementById('status-tekst').innerText =
    partijGestart
      ? 'Partij bezig'
      : 'Wachten op tegenstander (kleur volgt bij start)...';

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
  updateZettenlijst();
  wisPartijChat();
  socket.emit('getGameChat', roomId);
});

// PARTIJ START
socket.on('startGame', (info) => {
  witSpeler = info.wit;
  zwartSpeler = info.zwart;

  if (info.roomId) {
    huidigeRoom = info.roomId;
  }

  // Kleur: bij voorkeur expliciet van de server
  if (info.yourColor === 'white' || info.yourColor === 'black') {
    mijnKleur = info.yourColor;
  } else if (
    String(mijnNaam).trim().toLowerCase() ===
    String(info.wit).trim().toLowerCase()
  ) {
    mijnKleur = 'white';
  } else if (
    String(mijnNaam).trim().toLowerCase() ===
    String(info.zwart).trim().toLowerCase()
  ) {
    mijnKleur = 'black';
  }

  partijGestart = true;
  spelAfgelopen = false;

  document.getElementById('status-tekst').innerText =
    `Partij bezig (${info.tempoLabel}) — jij speelt ${
      mijnKleur === 'white' ? 'wit' : 'zwart'
    }`;

  document.getElementById('naam-onder').innerText = mijnNaam;
  document.getElementById('naam-boven').innerText =
    mijnKleur === 'white' ? info.zwart : info.wit;

  const knopRemise = document.getElementById('knop-remise');
  const knopOpgeven = document.getElementById('knop-opgeven');
  const knopLobby = document.getElementById('knop-lobby');
  if (knopRemise) {
    knopRemise.disabled = false;
    knopRemise.innerText = 'Remise aanbieden';
  }
  if (knopOpgeven) knopOpgeven.disabled = false;
  if (knopLobby) knopLobby.disabled = true;

  // Klok direct zetten (niet wachten op eerste tick)
  if (typeof info.whiteTime === 'number' && typeof info.blackTime === 'number') {
    updateKlokWeergave(info.whiteTime, info.blackTime, !!info.hasClock);
  } else if (info.hasClock === false) {
    updateKlokWeergave(0, 0, false);
  }

  // Bord draaien naar de toegewezen kleur
  if (board) {
    board.orientation(mijnKleur);
    board.position(game.fen(), false);
  } else {
    startBord();
  }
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

// ===== SCHAAKBORD =====
function startBord() {
  if (board) {
    board.destroy();
    board = null;
  }

  document.getElementById('myBoard').innerHTML = '';
  geselecteerdVeld = null;
  wachtendePromotie = null;
  wisSelectie();
  verbergPromotieDialog();

  board = Chessboard('myBoard', {
    draggable: true,
    orientation: mijnKleur,
    position: 'start',

    pieceTheme:
      'https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png',

    onDragStart: (source, piece) => {
      if (spelAfgelopen || !partijGestart || wachtendePromotie) {
        return false;
      }

      if (
        (game.turn() === 'w' && mijnKleur !== 'white') ||
        (game.turn() === 'b' && mijnKleur !== 'black')
      ) {
        return false;
      }

      // Alleen eigen stukken slepen
      if (
        (mijnKleur === 'white' && piece.search(/^b/) !== -1) ||
        (mijnKleur === 'black' && piece.search(/^w/) !== -1)
      ) {
        return false;
      }

      sleepBron = source;
      netGesleept = false;

      // Selecteer meteen bij mousedown (korte klik = selecteren)
      geselecteerdVeld = source;
      markeerSelectie(source);
      markeerMogelijkeZetten(source);

      return true;
    },

    onDrop: (source, target) => {
      // Losgelaten op hetzelfde veld = alleen een klik → selectie behouden
      if (!target || source === target) {
        netGesleept = true; // negeer de click die hierna kan komen
        setTimeout(() => { netGesleept = false; }, 50);
        // Selectie blijft staan
        return 'snapback';
      }

      // Echt gesleept naar een ander veld → zet proberen
      netGesleept = true;
      setTimeout(() => { netGesleept = false; }, 50);

      geselecteerdVeld = null;
      wisSelectie();
      sleepBron = null;

      return probeerZet(source, target, true);
    },

    onSnapEnd: () => {
      if (board && !wachtendePromotie) {
        board.position(game.fen());
      }
      // Na snapback de selectie-highlight opnieuw zetten
      if (geselecteerdVeld) {
        markeerSelectie(geselecteerdVeld);
        markeerMogelijkeZetten(geselecteerdVeld);
      }
    }
  });

  // Klik op leeg veld / doelveld (chessboard.js v1 heeft geen onSquareClick)
  koppelKlikHandlers();

  window.addEventListener('resize', board.resize);
}

function koppelKlikHandlers() {
  const boardEl = document.getElementById('myBoard');
  if (!boardEl) return;

  boardEl.removeEventListener('click', onBoardClick);
  boardEl.addEventListener('click', onBoardClick);
}

function onBoardClick(e) {
  // Na een sleep-actie negeren we de klik die mouseup nog kan genereren
  if (netGesleept) return;

  const squareEl = e.target.closest('.square-55d63');
  if (!squareEl || !document.getElementById('myBoard').contains(squareEl)) {
    return;
  }

  const squareClass = Array.from(squareEl.classList)
    .find(c => /^square-[a-h][1-8]$/.test(c));

  if (!squareClass) return;
  const square = squareClass.replace('square-', '');

  handleSquareClick(square);
}

function handleSquareClick(square) {
  if (spelAfgelopen || !partijGestart || wachtendePromotie) return;

  if (
    (game.turn() === 'w' && mijnKleur !== 'white') ||
    (game.turn() === 'b' && mijnKleur !== 'black')
  ) {
    return;
  }

  const piece = game.get(square);
  const mijnKleurLetter = mijnKleur === 'white' ? 'w' : 'b';

  // Nog niets geselecteerd → eigen stuk selecteren
  // (meestal al gedaan in onDragStart; dit vangt edge-cases op)
  if (!geselecteerdVeld) {
    if (piece && piece.color === mijnKleurLetter) {
      geselecteerdVeld = square;
      markeerSelectie(square);
      markeerMogelijkeZetten(square);
    }
    return;
  }

  // Zelfde veld opnieuw → deselecteren
  if (geselecteerdVeld === square) {
    geselecteerdVeld = null;
    wisSelectie();
    return;
  }

  // Ander eigen stuk → selectie wisselen
  if (piece && piece.color === mijnKleurLetter) {
    geselecteerdVeld = square;
    markeerSelectie(square);
    markeerMogelijkeZetten(square);
    return;
  }

  // Doelveld → zet proberen
  const source = geselecteerdVeld;
  geselecteerdVeld = null;
  wisSelectie();
  probeerZet(source, square, false);
}

/**
 * Probeert een zet.
 * @param {string} source
 * @param {string} target
 * @param {boolean} fromDrag - true als de zet via slepen komt
 * @returns {'snapback'|undefined} voor onDrop
 */
function probeerZet(source, target, fromDrag) {
  if (spelAfgelopen || !partijGestart || wachtendePromotie) {
    return 'snapback';
  }

  if (
    (game.turn() === 'w' && mijnKleur !== 'white') ||
    (game.turn() === 'b' && mijnKleur !== 'black')
  ) {
    return 'snapback';
  }

  const piece = game.get(source);
  const isPromotie =
    piece &&
    piece.type === 'p' &&
    ((piece.color === 'w' && target[1] === '8') ||
     (piece.color === 'b' && target[1] === '1'));

  if (isPromotie) {
    // Eerst controleren of de zet legaal is (tijdelijk met dame)
    const test = game.move({ from: source, to: target, promotion: 'q' });
    if (test === null) return 'snapback';

    // Zet terugdraaien; we wachten op de keuze van de speler
    game.undo();

    wachtendePromotie = { source, target };

    // Bord terugzetten naar de situatie vóór de zet
    // (bij slepen zorgt 'snapback' ervoor dat het stuk terugkomt)
    if (board) {
      board.position(game.fen());
    }

    toonPromotieDialog();

    // Bij slepen: snapback zodat het stuk netjes terug gaat
    // tot de speler een promotiestuk kiest.
    return fromDrag ? 'snapback' : undefined;
  }

  // Gewone (niet-promotie) zet
  const move = game.move({ from: source, to: target });
  if (move === null) return 'snapback';

  if (board) {
    board.position(game.fen());
  }

  stuurZet(move);
  return undefined;
}

function stuurZet(move) {
  socket.emit('move', {
    roomId: huidigeRoom,
    move
  });
  updateZettenlijst();
  controleerSpelEinde();
}

// Zettenlijst onder het bord (SAN, genummerd)
function updateZettenlijst() {
  const el = document.getElementById('zetten-lijst');
  if (!el) return;

  const history = game.history(); // ['e4', 'e5', 'Nf3', ...]

  if (history.length === 0) {
    el.innerHTML = '<span class="zetten-leeg">Nog geen zetten</span>';
    return;
  }

  let html = '';
  for (let i = 0; i < history.length; i += 2) {
    const nr = Math.floor(i / 2) + 1;
    const wit = history[i] || '';
    const zwart = history[i + 1] || '';
    const witLaatste = i === history.length - 1;
    const zwartLaatste = i + 1 === history.length - 1;

    html +=
      `<div class="zetten-rij">` +
      `<span class="zetten-nr">${nr}.</span>` +
      `<span class="zetten-wit${witLaatste ? ' zetten-laatste' : ''}">${wit}</span>` +
      `<span class="zetten-zwart${zwartLaatste ? ' zetten-laatste' : ''}">${zwart}</span>` +
      `</div>`;
  }

  el.innerHTML = html;
  el.scrollTop = el.scrollHeight;
}

// ===== Promotie =====
function toonPromotieDialog() {
  document.getElementById('promotie-dialog').classList.add('open');
}

function verbergPromotieDialog() {
  document.getElementById('promotie-dialog').classList.remove('open');
}

document.querySelectorAll('#promotie-dialog .promotie-knop').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!wachtendePromotie) return;

    const { source, target } = wachtendePromotie;
    const promotion = btn.dataset.piece; // q, r, b of n

    const move = game.move({
      from: source,
      to: target,
      promotion
    });

    wachtendePromotie = null;
    verbergPromotieDialog();
    wisSelectie();
    geselecteerdVeld = null;

    if (move === null) {
      if (board) board.position(game.fen());
      return;
    }

    if (board) board.position(game.fen());
    stuurZet(move);
  });
});

// ===== Visuele hulp =====
function markeerSelectie(square) {
  wisSelectie();
  const el = document.querySelector(`.square-${square}`);
  if (el) el.classList.add('highlight-select');
}

function markeerMogelijkeZetten(square) {
  const moves = game.moves({ square, verbose: true });
  moves.forEach(m => {
    const el = document.querySelector(`.square-${m.to}`);
    if (el) el.classList.add('highlight-move');
  });
}

function wisSelectie() {
  document.querySelectorAll('.highlight-select, .highlight-move')
    .forEach(el => {
      el.classList.remove('highlight-select');
      el.classList.remove('highlight-move');
    });
}

// Zetten van de tegenstander
socket.on('move', (move) => {
  if (spelAfgelopen) return;

  // Als we midden in een eigen promotiekeuze zaten, die afbreken
  if (wachtendePromotie) {
    wachtendePromotie = null;
    verbergPromotieDialog();
  }

  geselecteerdVeld = null;
  wisSelectie();

  const result = game.move(move);

  if (result && board) {
    board.position(game.fen());
    updateZettenlijst();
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

// PARTIJ AFGELOPEN
socket.on('gameOver', (reden) => {
  if (spelAfgelopen) return;

  spelAfgelopen = true;
  wachtendePromotie = null;
  geselecteerdVeld = null;
  verbergPromotieDialog();
  wisSelectie();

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
  geselecteerdVeld = null;
  wachtendePromotie = null;
  verbergPromotieDialog();
  wisSelectie();

  witSpeler = '';
  zwartSpeler = '';

  document.getElementById('game-scherm').style.display = 'none';
  document.getElementById('lobby-scherm').style.display = 'block';

  document.getElementById('status-tekst').innerText =
    'Wachten op tegenstander...';

  document.getElementById('einde-melding').style.display = 'none';
  document.getElementById('remise-melding').style.display = 'none';

  updateZettenlijst();
  wisPartijChat();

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
