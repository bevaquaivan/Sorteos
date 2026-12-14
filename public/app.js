/* ==========================================================================
   Uciron TCG — Sorteos Live (Motor Front-End Puro — 2 Modos: Manual + IG)
   Sin dependencias externas. Aleatoriedad criptográfica + Web Audio + Confeti.
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'uciron_sorteos_live_v3';
  const LEGACY_STORAGE_KEYS = ['uciron_sorteos_live_v2', 'uciron_sorteos_live_v1'];

  // Estado principal
  const state = {
    mode: 'manual',     // 'manual' | 'instagram'
    participants: [],   // [{ id, number, name, source?, username?, comment?, mentions? }]
    eliminated: [],     // [{ id, number, name, source?, username?, comment?, mentions?, eliminatedAt }]
    history: [],        // [{ id, participantId, number, name, comment?, prize, status, at }]
    totalDraws: 0,
    prizeTitle: '',
    theme: 'principal',
    durationMs: 5000,
    soundEnabled: true,
    isSpinning: false,
    currentWinner: null,
    lastHistoryEntryId: null,
    igFilters: {
      minMentions: 1,
      keyword: '',
      exclude: 'ucirontcg',
      noSelfTag: true,
      uniqueUsers: false,
    },
  };

  // Referencias del DOM
  const els = {
    prizeTitleInput: document.getElementById('prizeTitleInput'),
    sourceTabBtn: document.getElementById('sourceTabBtn'),
    bulkInput: document.getElementById('bulkInput'),
    parsePreviewText: document.getElementById('parsePreviewText'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    replaceListBtn: document.getElementById('replaceListBtn'),
    appendListBtn: document.getElementById('appendListBtn'),
    // Modo Instagram
    openIgGuideBtn: document.getElementById('openIgGuideBtn'),
    igDropZone: document.getElementById('igDropZone'),
    igCsvInput: document.getElementById('igCsvInput'),
    igCsvBtn: document.getElementById('igCsvBtn'),
    igCsvFileBadge: document.getElementById('igCsvFileBadge'),
    loadIgSampleBtn: document.getElementById('loadIgSampleBtn'),
    igBulkInput: document.getElementById('igBulkInput'),
    igKeywordInput: document.getElementById('igKeywordInput'),
    igExcludeInput: document.getElementById('igExcludeInput'),
    igNoSelfTag: document.getElementById('igNoSelfTag'),
    igUniqueUsers: document.getElementById('igUniqueUsers'),
    igParsePreviewText: document.getElementById('igParsePreviewText'),
    replaceIgListBtn: document.getElementById('replaceIgListBtn'),
    appendIgListBtn: document.getElementById('appendIgListBtn'),
    // Listas y escenario
    singleAddForm: document.getElementById('singleAddForm'),
    singleNumInput: document.getElementById('singleNumInput'),
    singleNameInput: document.getElementById('singleNameInput'),
    searchActiveInput: document.getElementById('searchActiveInput'),
    clearAllBtn: document.getElementById('clearAllBtn'),
    activeListEl: document.getElementById('activeListEl'),
    historyListEl: document.getElementById('historyListEl'),
    restoreAllBtn: document.getElementById('restoreAllBtn'),
    copyHistoryBtn: document.getElementById('copyHistoryBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    tabActiveCount: document.getElementById('tabActiveCount'),
    tabHistoryCount: document.getElementById('tabHistoryCount'),
    stageKicker: document.getElementById('stageKicker'),
    stageTitle: document.getElementById('stageTitle'),
    statActive: document.getElementById('statActive'),
    statEliminated: document.getElementById('statEliminated'),
    statDraws: document.getElementById('statDraws'),
    reelViewport: document.getElementById('reelViewport'),
    reelTrack: document.getElementById('reelTrack'),
    reelEmpty: document.getElementById('reelEmpty'),
    spinBtn: document.getElementById('spinBtn'),
    spinBtnText: document.getElementById('spinBtnText'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundIcon: document.getElementById('soundIcon'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    liveModeBtn: document.getElementById('liveModeBtn'),
    liveFloatingBar: document.getElementById('liveFloatingBar'),
    liveSoundBtn: document.getElementById('liveSoundBtn'),
    liveFullscreenBtn: document.getElementById('liveFullscreenBtn'),
    exitLiveBtn: document.getElementById('exitLiveBtn'),
    winnerModal: document.getElementById('winnerModal'),
    modalCloseX: document.getElementById('modalCloseX'),
    winnerPrizeLabel: document.getElementById('winnerPrizeLabel'),
    winnerNumberBadge: document.getElementById('winnerNumberBadge'),
    winnerNameText: document.getElementById('winnerNameText'),
    winnerCommentBox: document.getElementById('winnerCommentBox'),
    winnerCommentText: document.getElementById('winnerCommentText'),
    winnerMentionsRow: document.getElementById('winnerMentionsRow'),
    winnerRemainingNote: document.getElementById('winnerRemainingNote'),
    eliminateAndSpinBtn: document.getElementById('eliminateAndSpinBtn'),
    respinKeepBtn: document.getElementById('respinKeepBtn'),
    cancelWinnerBtn: document.getElementById('cancelWinnerBtn'),
    eliminateOnlyBtn: document.getElementById('eliminateOnlyBtn'),
    igGuideModal: document.getElementById('igGuideModal'),
    closeIgGuideX: document.getElementById('closeIgGuideX'),
    closeIgGuideBtn: document.getElementById('closeIgGuideBtn'),
    toast: document.getElementById('toast'),
    confettiCanvas: document.getElementById('confettiCanvas'),
  };

  let audioCtx = null;
  let toastTimer = null;
  let confettiAnimId = null;

  /* ------------------------------------------------------------------------
     Utilidades
     ------------------------------------------------------------------------ */
  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function cryptoRandomInt(max) {
    if (max <= 1) return 0;
    const array = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let rand;
    do {
      window.crypto.getRandomValues(array);
      rand = array[0];
    } while (rand >= limit);
    return rand % max;
  }

  function formatNumberDisplay(num) {
    const clean = String(num || '').trim();
    if (!clean) return '#?';
    return clean.startsWith('#') ? clean : `#${clean}`;
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function cleanHandle(raw) {
    return String(raw || '')
      .trim()
      .replace(/^@+/, '')
      .replace(/[.,;:!?)]+$/, '')
      .trim();
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3000);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------------
     Parser 1: Listado manual (números + nombres)
     ------------------------------------------------------------------------ */
  function parseBulkText(rawText, startAutoIndex = 1) {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const parsed = [];
    let autoCounter = startAutoIndex;

    for (const line of lines) {
      let number = '';
      let name = '';

      if (line.includes('\t')) {
        const parts = line.split('\t').map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          if (/^#?\d+[a-zA-Z]?$/.test(parts[0])) {
            number = parts[0].replace(/^#/, '');
            name = parts.slice(1).join(' ');
          } else if (/^#?\d+[a-zA-Z]?$/.test(parts[parts.length - 1])) {
            number = parts[parts.length - 1].replace(/^#/, '');
            name = parts.slice(0, -1).join(' ');
          } else {
            number = String(autoCounter++);
            name = parts.join(' ');
          }
        } else {
          number = String(autoCounter++);
          name = parts[0] || line;
        }
      } else {
        const leadingMatch = line.match(/^#?(\d+)\s*(?:[-–—.:;),/|]+|\s+)\s*(.+)$/);
        const trailingMatch = !leadingMatch
          ? line.match(/^(.+?)\s*(?:[-–—:;|/]+|\()\s*#?(\d+)\)?$/)
          : null;

        if (leadingMatch) {
          number = leadingMatch[1];
          name = leadingMatch[2].trim();
        } else if (trailingMatch) {
          name = trailingMatch[1].trim();
          number = trailingMatch[2];
        } else if (/^#?\d+$/.test(line)) {
          number = line.replace(/^#/, '');
          name = `Participante ${number}`;
        } else {
          number = String(autoCounter++);
          name = line;
        }
      }

      if (!name) name = `Participante ${number}`;

      parsed.push({
        id: uid(),
        number: String(number),
        name,
        source: 'manual',
      });
    }

    return parsed;
  }

  /* ------------------------------------------------------------------------
     Parser 2: Comentarios de Instagram (CSV de exportadores + pegado directo)
     ------------------------------------------------------------------------ */
  function detectCsvDelimiter(firstLine) {
    const commas = (firstLine.match(/,/g) || []).length;
    const semis = (firstLine.match(/;/g) || []).length;
    const tabs = (firstLine.match(/\t/g) || []).length;
    if (tabs >= commas && tabs >= semis && tabs > 0) return '\t';
    if (semis > commas) return ';';
    return ',';
  }

  function parseCsvRows(text, delimiter) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    const clean = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      rows.push(row);
    }

    return rows.filter((r) => r.some((cell) => cell.length > 0));
  }

  function looksLikeCsvHeader(cells) {
    if (cells.length < 2) return false;
    const lowered = cells.map((c) => normalizeText(c).replace(/[^a-z0-9_ ]/g, ''));
    const hasUserCol = lowered.some((c) =>
      ['username', 'user', 'usuario', 'author', 'owner', 'handle', 'commenter', 'from', 'user name', 'owner username'].includes(c)
    );
    const hasCommentCol = lowered.some((c) =>
      ['comment', 'text', 'comentario', 'content', 'body', 'message', 'mensaje', 'comment text'].includes(c)
    );
    return hasUserCol && hasCommentCol;
  }

  function isIgNoiseLine(line) {
    const t = line.trim();
    if (!t) return true;
    const norm = normalizeText(t);
    if (
      /^(responder|reply|me gusta|like|ver traduccion|see translation|editado|edited|autor|author|ocultar respuestas|hide replies)$/i.test(norm)
    ) {
      return true;
    }
    if (/^(\d+\s*(me gusta|likes?|respuestas?|replies|h|min|m|s|d|sem|w|y))$/.test(norm)) {
      return true;
    }
    if (/^(ver\s+las?\s+\d*\s*respuestas?|view\s+(all\s+)?\d*\s*replies|foto\s+del\s+perfil\s+de|profile\s+picture)/i.test(norm)) {
      return true;
    }
    return false;
  }

  function parseRawIgComments(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return [];

    // 1) Intentar modo CSV si tiene cabecera estándar de exportadores de IG
    const firstLine = trimmed.split(/\r?\n/)[0] || '';
    const delim = detectCsvDelimiter(firstLine);
    const firstCells = parseCsvRows(firstLine, delim)[0] || [];
    if (looksLikeCsvHeader(firstCells)) {
      const rows = parseCsvRows(trimmed, delim);
      const headers = rows[0].map((c) => normalizeText(c).replace(/[^a-z0-9_ ]/g, ''));
      const userIdx = headers.findIndex((c) =>
        ['username', 'user', 'usuario', 'author', 'owner', 'handle', 'commenter', 'from', 'user name', 'owner username'].includes(c)
      );
      const textIdx = headers.findIndex((c) =>
        ['comment', 'text', 'comentario', 'content', 'body', 'message', 'mensaje', 'comment text'].includes(c)
      );

      const results = [];
      for (let i = 1; i < rows.length; i++) {
        const u = cleanHandle(rows[i][userIdx] || '');
        const c = (rows[i][textIdx] || '').trim();
        if (u && c) {
          results.push({ username: u, comment: c });
        }
      }
      return results;
    }

    // 2) Formato línea por línea ("@usuario: texto", "usuario - texto", "usuario\ttexto")
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => !isIgNoiseLine(l));
    const singleLineEntries = [];
    let singleLineMatches = 0;

    for (const line of lines) {
      let m = null;
      if (line.includes('\t')) {
        const parts = line.split('\t').map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2 && /^@?[a-zA-Z0-9._]{1,30}$/.test(parts[0])) {
          m = [line, parts[0], parts.slice(1).join(' ')];
        }
      } else {
        m = line.match(/^@?([a-zA-Z0-9._]{1,30})\s*(?::|—|–|\s-\s)\s*(.+)$/);
      }

      if (m) {
        singleLineMatches++;
        singleLineEntries.push({
          username: cleanHandle(m[1]),
          comment: m[2].trim(),
        });
      }
    }

    if (singleLineMatches > 0 && singleLineMatches >= lines.length * 0.5) {
      return singleLineEntries;
    }

    // 3) Formato copiado directo de Instagram Web (usuario en una línea, comentario en la siguiente)
    const blockEntries = [];
    let pendingUser = null;
    let pendingCommentLines = [];

    function flushBlock() {
      if (pendingUser && pendingCommentLines.length > 0) {
        blockEntries.push({
          username: pendingUser,
          comment: pendingCommentLines.join(' ').trim(),
        });
      }
      pendingUser = null;
      pendingCommentLines = [];
    }

    for (const line of lines) {
      const isHandleOnly = /^@?[a-zA-Z0-9._]{2,30}$/.test(line) && !line.includes(' ');
      if (isHandleOnly && (!pendingUser || pendingCommentLines.length > 0)) {
        flushBlock();
        pendingUser = cleanHandle(line);
      } else if (pendingUser) {
        pendingCommentLines.push(line);
      }
    }
    flushBlock();

    return blockEntries;
  }

  function extractMentions(commentText) {
    const found = [];
    const seen = new Set();
    const regex = /@([a-zA-Z0-9._]{1,30})/g;
    let m;
    while ((m = regex.exec(commentText)) !== null) {
      const handle = cleanHandle(m[1]);
      const key = handle.toLowerCase();
      if (handle && !seen.has(key)) {
        seen.add(key);
        found.push(handle);
      }
    }
    return found;
  }

  function filterIgComments(rawText, startAutoIndex = 1) {
    const rawEntries = parseRawIgComments(rawText);
    const { minMentions, keyword, exclude, noSelfTag, uniqueUsers } = state.igFilters;

    const excludedSet = new Set(
      String(exclude || '')
        .split(/[\s,;]+/)
        .map((s) => cleanHandle(s).toLowerCase())
        .filter(Boolean)
    );
    const keywordNorm = normalizeText(keyword).trim();
    const seenUsers = new Set();
    const valid = [];
    let counter = startAutoIndex;

    for (const item of rawEntries) {
      const userLower = item.username.toLowerCase();
      if (!userLower) continue;

      // Excluir comentarios de cuentas excluidas (ej. @ucirontcg)
      if (excludedSet.has(userLower)) continue;

      // Filtro de palabra clave opcional (sin tildes ni mayúsculas)
      if (keywordNorm && !normalizeText(item.comment).includes(keywordNorm)) continue;

      // Extraer menciones válidas
      const rawMentions = extractMentions(item.comment);
      const validMentions = rawMentions.filter((m) => {
        const ml = m.toLowerCase();
        if (noSelfTag && (ml === userLower || excludedSet.has(ml))) return false;
        return true;
      });

      if (validMentions.length < minMentions) continue;

      // 1 chance por usuario si está tildado
      if (uniqueUsers) {
        if (seenUsers.has(userLower)) continue;
        seenUsers.add(userLower);
      }

      valid.push({
        id: uid(),
        number: String(counter++),
        name: `@${item.username}`,
        username: item.username,
        comment: item.comment,
        mentions: validMentions,
        source: 'instagram',
      });
    }

    return {
      totalRaw: rawEntries.length,
      valid,
      filteredOut: Math.max(0, rawEntries.length - valid.length),
    };
  }

  /* ------------------------------------------------------------------------
     Audio sintetizado (Web Audio API)
     ------------------------------------------------------------------------ */
  function ensureAudioContext() {
    if (!state.soundEnabled) return null;
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTickSound(progress = 0.5) {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freq = 760 - progress * 260;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.04);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function playWinnerFanfare() {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (idx === notes.length - 1 ? 0.65 : 0.28));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  /* ------------------------------------------------------------------------
     Confeti en colores oficiales de Uciron TCG
     ------------------------------------------------------------------------ */
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    cancelAnimationFrame(confettiAnimId);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const paletteByTheme = {
      principal: ['#3e44fb', '#c63ff2', '#ff51ff', '#ffffff', '#7b80ff'],
      concursos: ['#f6be45', '#ff1db9', '#ffffff', '#c63ff2', '#ffe082'],
    };
    const colors = paletteByTheme[state.theme] || paletteByTheme.principal;

    const pieces = Array.from({ length: 135 }, () => {
      const fromLeft = Math.random() < 0.5;
      return {
        x: fromLeft ? canvas.width * (0.15 + Math.random() * 0.25) : canvas.width * (0.6 + Math.random() * 0.25),
        y: canvas.height * 0.45,
        vx: (Math.random() - 0.5) * 16,
        vy: -8 - Math.random() * 13,
        size: 6 + Math.random() * 8,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        gravity: 0.28 + Math.random() * 0.14,
        alpha: 1,
      };
    });

    const startTime = performance.now();

    function frame(now) {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let alive = 0;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.992;
        p.rotation += p.vRot;
        if (elapsed > 1900) {
          p.alpha = Math.max(0, p.alpha - 0.024);
        }

        if (p.alpha > 0 && p.y < canvas.height + 40) {
          alive++;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.62);
          ctx.restore();
        }
      }

      if (alive > 0 && elapsed < 4200) {
        confettiAnimId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    confettiAnimId = requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------------
     Persistencia local
     ------------------------------------------------------------------------ */
  function saveState() {
    try {
      const payload = {
        mode: state.mode,
        participants: state.participants,
        eliminated: state.eliminated,
        history: state.history,
        totalDraws: state.totalDraws,
        prizeTitle: state.prizeTitle,
        theme: state.theme,
        durationMs: state.durationMs,
        soundEnabled: state.soundEnabled,
        igFilters: state.igFilters,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Silencioso si localStorage no está disponible
    }
  }

  function loadState() {
    try {
      const currentRaw = localStorage.getItem(STORAGE_KEY);
      let raw = currentRaw;
      let isCurrentVersion = Boolean(currentRaw);

      if (!raw) {
        for (const legacyKey of LEGACY_STORAGE_KEYS) {
          const found = localStorage.getItem(legacyKey);
          if (found) {
            raw = found;
            break;
          }
        }
      }
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (['manual', 'instagram'].includes(parsed.mode)) state.mode = parsed.mode;
      if (Array.isArray(parsed.participants)) state.participants = parsed.participants;
      if (Array.isArray(parsed.eliminated)) state.eliminated = parsed.eliminated;
      if (Array.isArray(parsed.history)) state.history = parsed.history;
      if (typeof parsed.totalDraws === 'number') state.totalDraws = parsed.totalDraws;
      if (typeof parsed.prizeTitle === 'string') state.prizeTitle = parsed.prizeTitle;
      // Al migrar desde versiones anteriores (donde Concursos era default), estrenar Principal por defecto
      if (isCurrentVersion && ['principal', 'concursos'].includes(parsed.theme)) {
        state.theme = parsed.theme;
      }
      if ([3000, 5000, 7000].includes(parsed.durationMs)) state.durationMs = parsed.durationMs;
      if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
      if (parsed.igFilters && typeof parsed.igFilters === 'object') {
        state.igFilters = {
          ...state.igFilters,
          ...parsed.igFilters,
        };
      }
    } catch {
      // Ignora estado corrupto
    }
  }

  /* ------------------------------------------------------------------------
     Renderizado de la Ruleta (Manual e Instagram)
     ------------------------------------------------------------------------ */
  function createReelCardElement(participant) {
    const card = document.createElement('div');
    const isIg = participant.source === 'instagram' || Boolean(participant.comment);
    card.className = isIg ? 'reel-card is-ig-card' : 'reel-card';
    card.dataset.id = participant.id;

    if (isIg) {
      card.innerHTML = `
        <span class="reel-card-ig-ticket">${escapeHtml(formatNumberDisplay(participant.number))}</span>
        <span class="reel-card-ig-user">${escapeHtml(participant.name)}</span>
        <span class="reel-card-ig-comment">${escapeHtml(participant.comment || '')}</span>
        <img src="assets/logos/cirulo-logo-02-negativo.png" alt="" class="reel-card-crest" aria-hidden="true" />
      `;
    } else {
      card.innerHTML = `
        <span class="reel-card-num">${escapeHtml(formatNumberDisplay(participant.number))}</span>
        <span class="reel-card-name">${escapeHtml(participant.name)}</span>
        <img src="assets/logos/cirulo-logo-02-negativo.png" alt="" class="reel-card-crest" aria-hidden="true" />
      `;
    }
    return card;
  }

  function renderIdleReel() {
    const list = state.participants;
    els.reelTrack.innerHTML = '';
    els.reelTrack.style.transform = 'translate3d(0px, 0px, 0px)';

    if (list.length === 0) {
      els.reelEmpty.hidden = false;
      return;
    }

    els.reelEmpty.hidden = true;

    const previewCount = Math.max(7, Math.min(list.length, 11));
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < previewCount; i++) {
      const p = list[i % list.length];
      fragment.appendChild(createReelCardElement(p));
    }
    els.reelTrack.appendChild(fragment);

    requestAnimationFrame(() => {
      const cards = els.reelTrack.children;
      if (!cards.length) return;
      const midIndex = Math.floor(cards.length / 2);
      const midCard = cards[midIndex];
      const viewportCenter = els.reelViewport.clientWidth / 2;
      const cardCenter = midCard.offsetLeft + midCard.offsetWidth / 2;
      const offset = viewportCenter - cardCenter;
      els.reelTrack.style.transform = `translate3d(${offset}px, 0px, 0px)`;
      midCard.classList.add('is-center');
    });
  }

  /* ------------------------------------------------------------------------
     Motor de Animación del Sorteo
     ------------------------------------------------------------------------ */
  function getIdleStageKicker() {
    return state.mode === 'instagram' ? 'SORTEO INSTAGRAM · COMENTARIOS' : 'SORTEO EN VIVO';
  }

  function startSpin() {
    if (state.isSpinning) return;
    if (state.participants.length === 0) {
      showToast('No hay participantes activos para sortear.');
      return;
    }

    closeWinnerModal(false);
    closeIgGuideModal();
    ensureAudioContext();

    const pool = state.participants;
    state.isSpinning = true;
    els.spinBtn.disabled = true;
    els.spinBtnText.textContent = 'SORTEANDO...';
    els.stageKicker.textContent =
      pool.length === 1
        ? 'SORTEANDO CON 1 PARTICIPACIÓN...'
        : `SORTEANDO ENTRE ${pool.length} PARTICIPACIONES...`;

    const winnerIdx = cryptoRandomInt(pool.length);
    const winner = pool[winnerIdx];
    state.currentWinner = winner;

    const totalCards = state.durationMs >= 7000 ? 84 : state.durationMs >= 5000 ? 64 : 44;
    const targetIndex = totalCards - 6;

    const strip = [];
    let lastPickedId = null;

    for (let i = 0; i < totalCards; i++) {
      if (i === targetIndex) {
        strip.push(winner);
        lastPickedId = winner.id;
      } else {
        let candidate = pool[cryptoRandomInt(pool.length)];
        if (pool.length > 1) {
          let guard = 0;
          while (
            (candidate.id === lastPickedId || (i === targetIndex - 1 && candidate.id === winner.id)) &&
            guard < 6
          ) {
            candidate = pool[cryptoRandomInt(pool.length)];
            guard++;
          }
        }
        strip.push(candidate);
        lastPickedId = candidate.id;
      }
    }

    els.reelEmpty.hidden = true;
    els.reelTrack.innerHTML = '';
    const frag = document.createDocumentFragment();
    strip.forEach((p) => frag.appendChild(createReelCardElement(p)));
    els.reelTrack.appendChild(frag);

    const cards = Array.from(els.reelTrack.children);
    const startCard = cards[2];
    const targetCard = cards[targetIndex];
    const viewportCenter = els.reelViewport.clientWidth / 2;

    const startOffset = viewportCenter - (startCard.offsetLeft + startCard.offsetWidth / 2);
    const endOffset = viewportCenter - (targetCard.offsetLeft + targetCard.offsetWidth / 2);
    const totalDelta = endOffset - startOffset;

    els.reelTrack.style.transform = `translate3d(${startOffset}px, 0px, 0px)`;

    const duration = state.durationMs;
    const startTime = performance.now();
    let lastCenteredIdx = 2;

    function easeOutExpoQuint(t) {
      return 1 - Math.pow(1 - t, 4.35);
    }

    function animate(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = easeOutExpoQuint(progress);
      const currentX = startOffset + totalDelta * eased;

      els.reelTrack.style.transform = `translate3d(${currentX}px, 0px, 0px)`;

      const trackCenterPos = viewportCenter - currentX;
      let closestIdx = lastCenteredIdx;
      let minDist = Infinity;

      const scanStart = Math.max(0, lastCenteredIdx - 2);
      const scanEnd = Math.min(cards.length - 1, lastCenteredIdx + 8);
      for (let i = scanStart; i <= scanEnd; i++) {
        const c = cards[i];
        const center = c.offsetLeft + c.offsetWidth / 2;
        const dist = Math.abs(center - trackCenterPos);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = i;
        }
      }

      if (closestIdx !== lastCenteredIdx) {
        if (cards[lastCenteredIdx]) cards[lastCenteredIdx].classList.remove('is-center');
        if (cards[closestIdx]) cards[closestIdx].classList.add('is-center');
        lastCenteredIdx = closestIdx;
        playTickSound(progress);
      }

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        els.reelTrack.style.transform = `translate3d(${endOffset}px, 0px, 0px)`;
        cards.forEach((c) => c.classList.remove('is-center'));
        targetCard.classList.add('is-winner');

        state.totalDraws += 1;
        const historyId = uid();
        state.lastHistoryEntryId = historyId;
        state.history.unshift({
          id: historyId,
          participantId: winner.id,
          username: winner.username || null,
          number: winner.number,
          name: winner.name,
          comment: winner.comment || '',
          prize: state.prizeTitle.trim() || 'Sorteo Uciron TCG',
          status: 'kept',
          at: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
        });

        saveState();
        renderStatsAndLists();

        setTimeout(() => {
          state.isSpinning = false;
          els.spinBtn.disabled = state.participants.length === 0;
          els.spinBtnText.textContent = '¡SORTEAR AHORA!';
          els.stageKicker.textContent = getIdleStageKicker();
          playWinnerFanfare();
          launchConfetti();
          openWinnerModal(winner);
        }, 380);
      }
    }

    requestAnimationFrame(animate);
  }

  /* ------------------------------------------------------------------------
     Cartel / Modal de Ganador (Manual + Comentario Instagram)
     ------------------------------------------------------------------------ */
  function openWinnerModal(winner) {
    const isIg = winner.source === 'instagram' || Boolean(winner.comment);
    const defaultLabel = isIg ? 'SORTEO INSTAGRAM · UCIRON TCG' : 'SORTEO EN VIVO · UCIRON TCG';
    els.winnerPrizeLabel.textContent = (state.prizeTitle.trim() || defaultLabel).toUpperCase();
    els.winnerNumberBadge.textContent = isIg
      ? `📸 ${formatNumberDisplay(winner.number)}`
      : formatNumberDisplay(winner.number);
    els.winnerNameText.textContent = winner.name;

    if (isIg && winner.comment) {
      els.winnerCommentText.textContent = `“${winner.comment}”`;
      els.winnerCommentBox.hidden = false;

      if (Array.isArray(winner.mentions) && winner.mentions.length > 0) {
        els.winnerMentionsRow.innerHTML = winner.mentions
          .map((m) => `<span class="mention-chip">@${escapeHtml(m)}</span>`)
          .join('');
        els.winnerMentionsRow.hidden = false;
      } else {
        els.winnerMentionsRow.innerHTML = '';
        els.winnerMentionsRow.hidden = true;
      }
    } else {
      els.winnerCommentBox.hidden = true;
      els.winnerMentionsRow.hidden = true;
    }

    // Calcular cuántos quedan si eliminamos al ganador (en IG quita todas las chances de ese @usuario)
    let remainingAfterElim;
    if (isIg && winner.username) {
      const uLower = winner.username.toLowerCase();
      remainingAfterElim = state.participants.filter(
        (p) => (p.username || '').toLowerCase() !== uLower
      ).length;
    } else {
      remainingAfterElim = Math.max(0, state.participants.length - 1);
    }

    els.winnerRemainingNote.textContent =
      remainingAfterElim === 0
        ? 'Es el último participante activo en el sorteo'
        : remainingAfterElim === 1
          ? 'Si lo eliminás, quedará 1 participación activa'
          : `Si lo eliminás, quedarán ${remainingAfterElim} participaciones activas`;

    els.winnerModal.hidden = false;
  }

  function closeWinnerModal(resetReelHighlight = true) {
    els.winnerModal.hidden = true;
    if (resetReelHighlight) {
      els.reelTrack.querySelectorAll('.is-winner').forEach((c) => c.classList.remove('is-winner'));
    }
  }

  function eliminateCurrentWinner() {
    const winner = state.currentWinner;
    if (!winner) {
      closeWinnerModal();
      return null;
    }

    const nowStr = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    const isIg = winner.source === 'instagram' && winner.username;
    let removedCount = 0;

    if (isIg) {
      // En modo Instagram, quitar todas las participaciones de ese mismo @usuario para no repetir ganador
      const uLower = winner.username.toLowerCase();
      const kept = [];
      for (const p of state.participants) {
        if ((p.username || '').toLowerCase() === uLower) {
          state.eliminated.unshift({ ...p, eliminatedAt: nowStr });
          removedCount++;
        } else {
          kept.push(p);
        }
      }
      state.participants = kept;
    } else {
      const idx = state.participants.findIndex((p) => p.id === winner.id);
      if (idx !== -1) {
        const [removed] = state.participants.splice(idx, 1);
        state.eliminated.unshift({ ...removed, eliminatedAt: nowStr });
        removedCount = 1;
      }
    }

    const histEntry = state.history.find((h) => h.id === state.lastHistoryEntryId);
    if (histEntry) {
      histEntry.status = 'eliminated';
    }

    state.currentWinner = null;
    saveState();
    renderStatsAndLists();
    closeWinnerModal();

    const label = isIg ? winner.name : `${formatNumberDisplay(winner.number)} ${winner.name}`;
    const extra = isIg && removedCount > 1 ? ` (${removedCount} comentarios)` : '';
    return { label, extra };
  }

  function handleEliminateAndRespin() {
    const res = eliminateCurrentWinner();
    if (!res) return;

    if (state.participants.length > 0) {
      showToast(`${res.label}${res.extra} eliminado. ¡Nueva tirada!`);
      setTimeout(() => startSpin(), 120);
    } else {
      renderIdleReel();
      showToast(`${res.label}${res.extra} eliminado. No quedan más participantes.`);
    }
  }

  function handleEliminateOnly() {
    const res = eliminateCurrentWinner();
    if (!res) return;
    renderIdleReel();
    showToast(`${res.label}${res.extra} eliminado del listado.`);
  }

  function handleRespinKeep() {
    closeWinnerModal();
    if (state.participants.length > 0) {
      setTimeout(() => startSpin(), 100);
    } else {
      showToast('No quedan participantes activos.');
    }
  }

  function handleCancelWinnerModal() {
    closeWinnerModal();
  }

  function openIgGuideModal() {
    if (els.igGuideModal) els.igGuideModal.hidden = false;
  }

  function closeIgGuideModal() {
    if (els.igGuideModal) els.igGuideModal.hidden = true;
  }

  /* ------------------------------------------------------------------------
     Modo Manual vs Modo Comentarios IG + Tabs
     ------------------------------------------------------------------------ */
  function activateTab(tabName) {
    const resolvedTab = tabName === 'paste' && state.mode === 'instagram' ? 'ig' : tabName;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const isSource = b.dataset.tab === 'paste' && (resolvedTab === 'paste' || resolvedTab === 'ig');
      const active = isSource || b.dataset.tab === resolvedTab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `tab-${resolvedTab}`);
    });
  }

  function applyMode(modeName) {
    state.mode = modeName === 'instagram' ? 'instagram' : 'manual';
    document.querySelectorAll('[data-mode-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.modeBtn === state.mode);
    });

    els.sourceTabBtn.textContent = state.mode === 'instagram' ? 'Comentarios' : 'Pegar lista';
    if (!state.isSpinning) {
      els.stageKicker.textContent = getIdleStageKicker();
    }

    const emptyTitle = els.reelEmpty.querySelector('.empty-title');
    const emptySub = els.reelEmpty.querySelector('.empty-sub');
    if (emptyTitle && emptySub) {
      if (state.mode === 'instagram') {
        emptyTitle.textContent = 'Cargá los comentarios para arrancar';
        emptySub.innerHTML =
          'Subí un <strong>.CSV</strong> o pegá los comentarios, elegí el mínimo de <code>@etiquetas</code> y presioná <strong>Cargar válidos</strong>.';
      } else {
        emptyTitle.textContent = 'Cargá tu listado para arrancar';
        emptySub.innerHTML =
          'Pegá los números y nombres en el panel de participantes y presioná <strong>Cargar lista</strong>.';
      }
    }

    // Si estamos en la pestaña de carga, mostrar el pane del modo elegido
    const onSourceTab = els.sourceTabBtn.classList.contains('active');
    if (onSourceTab) {
      activateTab(state.mode === 'instagram' ? 'ig' : 'paste');
    }
    saveState();
  }

  /* ------------------------------------------------------------------------
     Renderizado de Paneles y Estadísticas
     ------------------------------------------------------------------------ */
  function renderStatsAndLists() {
    const activeCount = state.participants.length;
    const elimCount = state.eliminated.length;

    els.statActive.textContent = String(activeCount);
    els.statEliminated.textContent = String(elimCount);
    els.statDraws.textContent = String(state.totalDraws);

    els.tabActiveCount.textContent = String(activeCount);
    els.tabHistoryCount.textContent = String(state.history.length);

    els.spinBtn.disabled = state.isSpinning || activeCount === 0;

    const title = state.prizeTitle.trim();
    els.stageTitle.textContent = title ? title.toUpperCase() : 'GRAN SORTEO UCIRON TCG';

    const query = els.searchActiveInput.value.trim().toLowerCase();
    const filtered = query
      ? state.participants.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            String(p.number).toLowerCase().includes(query) ||
            String(p.comment || '').toLowerCase().includes(query)
        )
      : state.participants;

    if (filtered.length === 0) {
      els.activeListEl.innerHTML = `<li class="list-empty-msg">${
        activeCount === 0
          ? 'Todavía no cargaste participantes.'
          : 'Ningún participante coincide con tu búsqueda.'
      }</li>`;
    } else {
      els.activeListEl.innerHTML = filtered
        .map(
          (p) => `
          <li class="participant-item">
            <div class="participant-info" style="flex-direction:column;align-items:flex-start;gap:2px;">
              <div style="display:flex;align-items:center;gap:8px;max-width:100%;">
                <span class="num-tag">${escapeHtml(formatNumberDisplay(p.number))}</span>
                <span class="name-text" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
              </div>
              ${
                p.comment
                  ? `<span class="list-item-comment" title="${escapeHtml(p.comment)}">${escapeHtml(p.comment)}</span>`
                  : ''
              }
            </div>
            <button
              type="button"
              class="item-remove-btn"
              data-remove-id="${escapeHtml(p.id)}"
              title="Quitar de activos"
              aria-label="Quitar a ${escapeHtml(p.name)}"
            >✕</button>
          </li>`
        )
        .join('');
    }

    if (state.history.length === 0) {
      els.historyListEl.innerHTML =
        '<li class="list-empty-msg">Todavía no se realizó ninguna tirada.</li>';
    } else {
      els.historyListEl.innerHTML = state.history
        .map((h) => {
          const isStillEliminated = state.eliminated.some(
            (e) =>
              e.id === h.participantId ||
              (h.username && (e.username || '').toLowerCase() === h.username.toLowerCase())
          );
          return `
            <li class="history-item">
              <div class="history-top">
                <div class="participant-info">
                  <span class="num-tag">${escapeHtml(formatNumberDisplay(h.number))}</span>
                  <span class="name-text">${escapeHtml(h.name)}</span>
                </div>
                <span class="status-pill ${h.status === 'eliminated' ? 'status-eliminated' : 'status-kept'}">
                  ${h.status === 'eliminated' ? 'Eliminado' : 'En juego'}
                </span>
              </div>
              ${
                h.comment
                  ? `<span class="list-item-comment" title="${escapeHtml(h.comment)}">“${escapeHtml(h.comment)}”</span>`
                  : ''
              }
              <div class="history-meta">
                <span>${escapeHtml(h.prize)} · ${escapeHtml(h.at)}</span>
                ${
                  isStillEliminated
                    ? `<button type="button" class="link-btn" data-restore-id="${escapeHtml(h.participantId)}" data-restore-user="${escapeHtml(h.username || '')}">Restaurar</button>`
                    : ''
                }
              </div>
            </li>`;
        })
        .join('');
    }
  }

  function applyTheme(themeName) {
    state.theme = themeName === 'concursos' ? 'concursos' : 'principal';
    document.body.setAttribute('data-theme', state.theme);
    document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeBtn === state.theme);
    });
    saveState();
  }

  function applyDuration(ms) {
    state.durationMs = ms;
    document.querySelectorAll('[data-duration-btn]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.durationBtn) === ms);
    });
    saveState();
  }

  function applySoundUI() {
    const icon = state.soundEnabled ? '🔊' : '🔇';
    els.soundIcon.textContent = icon;
    els.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    if (els.liveSoundBtn) {
      els.liveSoundBtn.textContent = icon;
      els.liveSoundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
    }
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    applySoundUI();
    saveState();
    if (state.soundEnabled) playTickSound(0.2);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {
          showToast('Tu navegador bloqueó la pantalla completa automática.');
        });
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function applyIgFilterUI() {
    document.querySelectorAll('[data-ig-mentions]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.igMentions) === state.igFilters.minMentions);
    });
    els.igKeywordInput.value = state.igFilters.keyword;
    els.igExcludeInput.value = state.igFilters.exclude;
    els.igNoSelfTag.checked = Boolean(state.igFilters.noSelfTag);
    els.igUniqueUsers.checked = Boolean(state.igFilters.uniqueUsers);
  }

  function toggleLiveMode(forceValue) {
    const enabled = typeof forceValue === 'boolean'
      ? forceValue
      : !document.body.classList.contains('live-mode');
    document.body.classList.toggle('live-mode', enabled);
    if (els.liveFloatingBar) {
      els.liveFloatingBar.hidden = !enabled;
    }
    setTimeout(() => {
      if (!state.isSpinning) renderIdleReel();
    }, 60);
  }

  function handleCsvFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      els.igBulkInput.value = String(reader.result || '');
      els.igCsvFileBadge.innerHTML = `
        <span>📄 ${escapeHtml(file.name)}</span>
        <button type="button" class="csv-clear-btn" title="Quitar archivo" aria-label="Quitar archivo">✕</button>
      `;
      els.igCsvFileBadge.hidden = false;
      updateIgParsePreview();
      showToast(`Archivo "${file.name}" leído correctamente.`);
    };
    reader.readAsText(file, 'UTF-8');
  }

  async function copyHistoryToClipboard() {
    if (state.history.length === 0) {
      showToast('Todavía no hay ganadores para copiar.');
      return;
    }
    const ordered = [...state.history].reverse();
    const lines = ['🏆 GANADORES — UCIRON TCG', ''];
    ordered.forEach((h, idx) => {
      const idText = h.username ? h.name : `${formatNumberDisplay(h.number)} ${h.name}`;
      const prizeText = h.prize ? ` — ${h.prize}` : '';
      lines.push(`${idx + 1}. ${idText}${prizeText} (${h.at})`);
      if (h.comment) {
        lines.push(`   "${h.comment}"`);
      }
    });
    const text = lines.join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        document.body.removeChild(tmp);
      }
      showToast('¡Ganadores copiados! Pegalos en WhatsApp o IG Stories.');
    } catch {
      showToast('No se pudo copiar automáticamente al portapapeles.');
    }
  }

  function updateParsePreview() {
    const count = parseBulkText(els.bulkInput.value).length;
    els.parsePreviewText.textContent =
      count === 1 ? '1 participante detectado' : `${count} participantes detectados`;
  }

  function updateIgParsePreview() {
    const res = filterIgComments(els.igBulkInput.value, 1);
    if (res.totalRaw === 0) {
      els.igParsePreviewText.textContent = '0 comentarios válidos';
    } else {
      els.igParsePreviewText.textContent = `${res.totalRaw} leídos → ${res.valid.length} válidos (${res.filteredOut} filtrados)`;
    }
  }

  /* ------------------------------------------------------------------------
     Eventos de la Interfaz
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Selector de 2 modos
    document.querySelectorAll('[data-mode-btn]').forEach((btn) => {
      btn.addEventListener('click', () => applyMode(btn.dataset.modeBtn));
    });

    // Temas de marca
    document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeBtn));
    });

    // Duración de animación
    document.querySelectorAll('[data-duration-btn]').forEach((btn) => {
      btn.addEventListener('click', () => applyDuration(Number(btn.dataset.durationBtn)));
    });

    // Sonido y Pantalla completa
    els.soundToggleBtn.addEventListener('click', toggleSound);
    if (els.liveSoundBtn) els.liveSoundBtn.addEventListener('click', toggleSound);
    if (els.fullscreenBtn) els.fullscreenBtn.addEventListener('click', toggleFullscreen);
    if (els.liveFullscreenBtn) els.liveFullscreenBtn.addEventListener('click', toggleFullscreen);

    // Modo Live
    els.liveModeBtn.addEventListener('click', () => toggleLiveMode(true));
    els.exitLiveBtn.addEventListener('click', () => toggleLiveMode(false));

    // Título del sorteo / premio
    els.prizeTitleInput.addEventListener('input', () => {
      state.prizeTitle = els.prizeTitleInput.value;
      els.stageTitle.textContent = state.prizeTitle.trim()
        ? state.prizeTitle.trim().toUpperCase()
        : 'GRAN SORTEO UCIRON TCG';
      saveState();
    });

    // Tabs del sidebar
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => activateTab(btn.dataset.tab));
    });

    // --- Modo 1: Pegado masivo manual ---
    els.bulkInput.addEventListener('input', updateParsePreview);

    els.loadSampleBtn.addEventListener('click', () => {
      els.bulkInput.value = [
        '1 - Sofía Morales',
        '2 - Lucas Gómez',
        '3 - Valentina Díaz',
        '4 - Mateo Fernández',
        '5 - Camila Rossi',
        '6 - Julián Benítez',
        '7 - Martina Pereyra',
        '8 - Tomás Herrera',
        '9 - Florencia Ruiz',
        '10 - Nicolás Castro',
        '11 - Agostina Silva',
        '12 - Franco Méndez',
        '13 - Micaela Romero',
        '14 - Santiago Torres',
        '15 - Lucía Álvarez',
        '16 - Ezequiel Navarro',
      ].join('\n');
      updateParsePreview();
    });

    els.replaceListBtn.addEventListener('click', () => {
      const parsed = parseBulkText(els.bulkInput.value, 1);
      if (parsed.length === 0) {
        showToast('Pegá al menos un participante antes de cargar.');
        return;
      }
      state.participants = parsed;
      state.eliminated = [];
      saveState();
      renderStatsAndLists();
      renderIdleReel();
      showToast(`¡Listo! Se cargaron ${parsed.length} participantes.`);
    });

    els.appendListBtn.addEventListener('click', () => {
      const nextNum = state.participants.length + 1;
      const parsed = parseBulkText(els.bulkInput.value, nextNum);
      if (parsed.length === 0) {
        showToast('Pegá al menos un participante para sumar.');
        return;
      }
      state.participants.push(...parsed);
      saveState();
      renderStatsAndLists();
      renderIdleReel();
      showToast(`Se sumaron ${parsed.length} participantes (total: ${state.participants.length}).`);
    });

    // --- Modo 2: Comentarios de Instagram (CSV / Drag & Drop / Guía + Filtros) ---
    if (els.openIgGuideBtn) {
      els.openIgGuideBtn.addEventListener('click', openIgGuideModal);
    }
    if (els.closeIgGuideX) {
      els.closeIgGuideX.addEventListener('click', closeIgGuideModal);
    }
    if (els.closeIgGuideBtn) {
      els.closeIgGuideBtn.addEventListener('click', closeIgGuideModal);
    }
    if (els.igGuideModal) {
      els.igGuideModal.addEventListener('click', (e) => {
        if (e.target === els.igGuideModal) closeIgGuideModal();
      });
    }

    els.igCsvBtn.addEventListener('click', () => els.igCsvInput.click());

    els.igCsvInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleCsvFile(file);
      els.igCsvInput.value = '';
    });

    els.igCsvFileBadge.addEventListener('click', (e) => {
      if (e.target.closest('.csv-clear-btn')) {
        els.igBulkInput.value = '';
        els.igCsvFileBadge.hidden = true;
        els.igCsvFileBadge.innerHTML = '';
        updateIgParsePreview();
        showToast('Archivo quitado.');
      }
    });

    if (els.igDropZone) {
      ['dragenter', 'dragover'].forEach((evtName) => {
        els.igDropZone.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          els.igDropZone.classList.add('is-dragover');
        });
      });

      ['dragleave', 'drop'].forEach((evtName) => {
        els.igDropZone.addEventListener(evtName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          els.igDropZone.classList.remove('is-dragover');
        });
      });

      els.igDropZone.addEventListener('drop', (e) => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) {
          handleCsvFile(file);
        }
      });
    }

    els.loadIgSampleBtn.addEventListener('click', () => {
      els.igCsvFileBadge.hidden = true;
      els.igBulkInput.value = [
        '@sofia_poke: ¡Participo! @lucas_tcg @martu_ush',
        '@lucas_tcg: Quiero ese sobre @fran_tdf',
        '@valen_ush: ¡Me re sumo! @cami_rossi @mateo_fer',
        '@sofia_poke: Otra chance @nico_castro',
        '@tomas_h: Que lindo premio!!',
        '@ucirontcg: ¡Suerte a todos en el sorteo!',
        '@julian_b: Participando @julian_b',
        '@cami_rossi: ¡Vamos! @valen_ush @agostina_s',
        '@fran_tdf: Quiero ganar @ucirontcg',
        '@martu_ush: ¡Me anoto! @sofia_poke',
        '@santi_torres: ¡Tremendo! @eze_navarro @mica_romero',
        '@lucia_alv: ¡Suerte! @flor_ruiz',
      ].join('\n');
      updateIgParsePreview();
    });

    els.igBulkInput.addEventListener('input', updateIgParsePreview);

    document.querySelectorAll('[data-ig-mentions]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.igFilters.minMentions = Number(btn.dataset.igMentions);
        applyIgFilterUI();
        updateIgParsePreview();
        saveState();
      });
    });

    els.igKeywordInput.addEventListener('input', () => {
      state.igFilters.keyword = els.igKeywordInput.value;
      updateIgParsePreview();
      saveState();
    });

    els.igExcludeInput.addEventListener('input', () => {
      state.igFilters.exclude = els.igExcludeInput.value;
      updateIgParsePreview();
      saveState();
    });

    els.igNoSelfTag.addEventListener('change', () => {
      state.igFilters.noSelfTag = els.igNoSelfTag.checked;
      updateIgParsePreview();
      saveState();
    });

    els.igUniqueUsers.addEventListener('change', () => {
      state.igFilters.uniqueUsers = els.igUniqueUsers.checked;
      updateIgParsePreview();
      saveState();
    });

    els.replaceIgListBtn.addEventListener('click', () => {
      const res = filterIgComments(els.igBulkInput.value, 1);
      if (res.valid.length === 0) {
        showToast('No hay comentarios válidos con los filtros actuales.');
        return;
      }
      state.participants = res.valid;
      state.eliminated = [];
      saveState();
      renderStatsAndLists();
      renderIdleReel();
      showToast(`¡Listo! Se cargaron ${res.valid.length} comentarios válidos (${res.filteredOut} filtrados).`);
    });

    els.appendIgListBtn.addEventListener('click', () => {
      const nextNum = state.participants.length + 1;
      const res = filterIgComments(els.igBulkInput.value, nextNum);
      if (res.valid.length === 0) {
        showToast('No hay comentarios válidos para sumar.');
        return;
      }
      state.participants.push(...res.valid);
      saveState();
      renderStatsAndLists();
      renderIdleReel();
      showToast(`Se sumaron ${res.valid.length} comentarios (total: ${state.participants.length}).`);
    });

    // --- Agregar individual y gestión de listas ---
    els.singleAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.singleNameInput.value.trim();
      const rawNum = els.singleNumInput.value.trim().replace(/^#/, '');
      if (!name && !rawNum) return;

      const number = rawNum || String(state.participants.length + 1);
      const finalName = name || `Participante ${number}`;
      state.participants.push({ id: uid(), number, name: finalName, source: 'manual' });
      els.singleNumInput.value = '';
      els.singleNameInput.value = '';
      els.singleNumInput.focus();
      saveState();
      renderStatsAndLists();
      renderIdleReel();
    });

    els.searchActiveInput.addEventListener('input', renderStatsAndLists);

    els.activeListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-id]');
      if (!btn) return;
      const id = btn.dataset.removeId;
      state.participants = state.participants.filter((p) => p.id !== id);
      saveState();
      renderStatsAndLists();
      if (!state.isSpinning) renderIdleReel();
    });

    els.clearAllBtn.addEventListener('click', () => {
      if (state.participants.length === 0) return;
      if (!window.confirm('¿Querés vaciar toda la lista de participantes activos?')) return;
      state.participants = [];
      saveState();
      renderStatsAndLists();
      renderIdleReel();
      showToast('Lista de participantes vaciada.');
    });

    els.historyListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-restore-id]');
      if (!btn) return;
      const pid = btn.dataset.restoreId;
      const pUser = (btn.dataset.restoreUser || '').toLowerCase();

      const keptElim = [];
      let restoredCount = 0;
      let restoredName = '';

      for (const item of state.eliminated) {
        const match = item.id === pid || (pUser && (item.username || '').toLowerCase() === pUser);
        if (match) {
          const { eliminatedAt, ...cleanItem } = item;
          state.participants.push(cleanItem);
          restoredCount++;
          restoredName = cleanItem.name;
        } else {
          keptElim.push(item);
        }
      }

      if (restoredCount === 0) return;
      state.eliminated = keptElim;
      saveState();
      renderStatsAndLists();
      if (!state.isSpinning) renderIdleReel();
      showToast(`${restoredName} volvió al sorteo.`);
    });

    els.restoreAllBtn.addEventListener('click', () => {
      if (state.eliminated.length === 0) {
        showToast('No hay participantes eliminados para restaurar.');
        return;
      }
      const count = state.eliminated.length;
      state.eliminated.forEach((p) => {
        const { eliminatedAt, ...cleanItem } = p;
        state.participants.push(cleanItem);
      });
      state.eliminated = [];
      saveState();
      renderStatsAndLists();
      if (!state.isSpinning) renderIdleReel();
      showToast(`Se restauraron ${count} participaciones al sorteo.`);
    });

    if (els.copyHistoryBtn) {
      els.copyHistoryBtn.addEventListener('click', copyHistoryToClipboard);
    }

    els.clearHistoryBtn.addEventListener('click', () => {
      if (state.history.length === 0) return;
      state.history = [];
      state.totalDraws = 0;
      saveState();
      renderStatsAndLists();
      showToast('Historial limpiado.');
    });

    // Botón principal de sorteo
    els.spinBtn.addEventListener('click', startSpin);

    // Acciones del modal de ganador
    els.eliminateAndSpinBtn.addEventListener('click', handleEliminateAndRespin);
    els.respinKeepBtn.addEventListener('click', handleRespinKeep);
    els.cancelWinnerBtn.addEventListener('click', handleCancelWinnerModal);
    els.modalCloseX.addEventListener('click', handleCancelWinnerModal);
    if (els.eliminateOnlyBtn) {
      els.eliminateOnlyBtn.addEventListener('click', handleEliminateOnly);
    }

    els.winnerModal.addEventListener('click', (e) => {
      if (e.target === els.winnerModal) {
        handleCancelWinnerModal();
      }
    });

    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
      const guideOpen = els.igGuideModal && !els.igGuideModal.hidden;
      const winnerOpen = !els.winnerModal.hidden;

      if (e.key === 'Escape') {
        if (guideOpen) {
          closeIgGuideModal();
        } else if (winnerOpen) {
          handleCancelWinnerModal();
        } else if (document.body.classList.contains('live-mode')) {
          toggleLiveMode(false);
        }
        return;
      }

      if (isTyping || guideOpen || winnerOpen) return;

      if (e.code === 'Space' && !state.isSpinning && state.participants.length > 0) {
        e.preventDefault();
        startSpin();
      } else if (e.key === 'l' || e.key === 'L') {
        toggleLiveMode();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!state.isSpinning) renderIdleReel();
      }, 120);
    });
  }

  /* ------------------------------------------------------------------------
     Inicialización
     ------------------------------------------------------------------------ */
  function init() {
    loadState();
    els.prizeTitleInput.value = state.prizeTitle;
    applyTheme(state.theme);
    applyDuration(state.durationMs);
    applySoundUI();
    applyIgFilterUI();
    applyMode(state.mode);
    updateParsePreview();
    updateIgParsePreview();
    renderStatsAndLists();
    renderIdleReel();
    bindEvents();
  }

  init();
})();
