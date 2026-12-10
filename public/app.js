/* ==========================================================================
   Uciron TCG — Sorteos Live (Motor Front-End Puro)
   Sin dependencias externas. Aleatoriedad criptográfica + Web Audio + Confeti.
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'uciron_sorteos_live_v1';

  // Estado principal
  const state = {
    participants: [], // [{ id, number, name }]
    eliminated: [],   // [{ id, number, name, eliminatedAt }]
    history: [],      // [{ id, participantId, number, name, prize, status: 'kept'|'eliminated', at }]
    totalDraws: 0,
    prizeTitle: '',
    theme: 'concursos',
    durationMs: 5000,
    soundEnabled: true,
    isSpinning: false,
    currentWinner: null, // { id, number, name }
    lastHistoryEntryId: null,
  };

  // Referencias del DOM
  const els = {
    prizeTitleInput: document.getElementById('prizeTitleInput'),
    bulkInput: document.getElementById('bulkInput'),
    parsePreviewText: document.getElementById('parsePreviewText'),
    loadSampleBtn: document.getElementById('loadSampleBtn'),
    replaceListBtn: document.getElementById('replaceListBtn'),
    appendListBtn: document.getElementById('appendListBtn'),
    singleAddForm: document.getElementById('singleAddForm'),
    singleNumInput: document.getElementById('singleNumInput'),
    singleNameInput: document.getElementById('singleNameInput'),
    searchActiveInput: document.getElementById('searchActiveInput'),
    clearAllBtn: document.getElementById('clearAllBtn'),
    activeListEl: document.getElementById('activeListEl'),
    historyListEl: document.getElementById('historyListEl'),
    restoreAllBtn: document.getElementById('restoreAllBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    tabActiveCount: document.getElementById('tabActiveCount'),
    tabHistoryCount: document.getElementById('tabHistoryCount'),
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
    liveModeBtn: document.getElementById('liveModeBtn'),
    exitLiveBtn: document.getElementById('exitLiveBtn'),
    winnerModal: document.getElementById('winnerModal'),
    modalCloseX: document.getElementById('modalCloseX'),
    winnerPrizeLabel: document.getElementById('winnerPrizeLabel'),
    winnerNumberBadge: document.getElementById('winnerNumberBadge'),
    winnerNameText: document.getElementById('winnerNameText'),
    winnerRemainingNote: document.getElementById('winnerRemainingNote'),
    eliminateAndSpinBtn: document.getElementById('eliminateAndSpinBtn'),
    respinKeepBtn: document.getElementById('respinKeepBtn'),
    cancelWinnerBtn: document.getElementById('cancelWinnerBtn'),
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

  // Entero aleatorio uniforme criptográficamente justo [0, max - 1]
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

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2800);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------------
     Parser inteligente de pegado masivo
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

      // 1) Formato tabulado de Excel / Google Sheets: "12\tJuan Pérez" o "Juan Pérez\t12"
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
      }
      // 2) Número al principio: "1 - Juan", "01. Juan", "1) Juan", "#12: Juan", "12, Juan", "12 Juan"
      else {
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
          // Solo un número sin nombre
          number = line.replace(/^#/, '');
          name = `Participante ${number}`;
        } else {
          // Solo nombre -> autogenera número correlativo
          number = String(autoCounter++);
          name = line;
        }
      }

      if (!name) name = `Participante ${number}`;

      parsed.push({
        id: uid(),
        number: String(number),
        name,
      });
    }

    return parsed;
  }

  /* ------------------------------------------------------------------------
     Audio sintetizado (Web Audio API — cero archivos externos)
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

    // Tono ligeramente más agudo al inicio y más grave/tenso al frenar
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

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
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
      concursos: ['#f6be45', '#ff1db9', '#ffffff', '#c63ff2', '#ffe082'],
      principal: ['#3e44fb', '#c63ff2', '#ffffff', '#6d7cff', '#ff5ce1'],
      navidad: ['#3ebc6d', '#e63946', '#f6be45', '#ffffff', '#7df0a5'],
    };
    const colors = paletteByTheme[state.theme] || paletteByTheme.concursos;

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
     Persistencia local (evita perder la lista si se refresca en el Live)
     ------------------------------------------------------------------------ */
  function saveState() {
    try {
      const payload = {
        participants: state.participants,
        eliminated: state.eliminated,
        history: state.history,
        totalDraws: state.totalDraws,
        prizeTitle: state.prizeTitle,
        theme: state.theme,
        durationMs: state.durationMs,
        soundEnabled: state.soundEnabled,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Silencioso si localStorage no está disponible
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.participants)) state.participants = parsed.participants;
      if (Array.isArray(parsed.eliminated)) state.eliminated = parsed.eliminated;
      if (Array.isArray(parsed.history)) state.history = parsed.history;
      if (typeof parsed.totalDraws === 'number') state.totalDraws = parsed.totalDraws;
      if (typeof parsed.prizeTitle === 'string') state.prizeTitle = parsed.prizeTitle;
      if (['concursos', 'principal', 'navidad'].includes(parsed.theme)) state.theme = parsed.theme;
      if ([3000, 5000, 7000].includes(parsed.durationMs)) state.durationMs = parsed.durationMs;
      if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
    } catch {
      // Ignora estado corrupto
    }
  }

  /* ------------------------------------------------------------------------
     Renderizado de la Ruleta (Idle y durante la tirada)
     ------------------------------------------------------------------------ */
  function createReelCardElement(participant) {
    const card = document.createElement('div');
    card.className = 'reel-card';
    card.dataset.id = participant.id;
    card.innerHTML = `
      <span class="reel-card-num">${escapeHtml(formatNumberDisplay(participant.number))}</span>
      <span class="reel-card-name">${escapeHtml(participant.name)}</span>
      <img src="assets/logos/cirulo-logo-02-negativo.png" alt="" class="reel-card-crest" aria-hidden="true" />
    `;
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

    // Mostrar hasta 11 tarjetas centradas en vista previa limpia
    const previewCount = Math.max(7, Math.min(list.length, 11));
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < previewCount; i++) {
      const p = list[i % list.length];
      fragment.appendChild(createReelCardElement(p));
    }
    els.reelTrack.appendChild(fragment);

    // Centrar la tarjeta del medio en la ventana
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
  function startSpin() {
    if (state.isSpinning) return;
    if (state.participants.length === 0) {
      showToast('No hay participantes activos para sortear.');
      return;
    }

    closeWinnerModal(false);
    ensureAudioContext();

    state.isSpinning = true;
    els.spinBtn.disabled = true;
    els.spinBtnText.textContent = 'SORTEANDO...';

    // 1) Elegir ganador de forma criptográficamente justa
    const pool = state.participants;
    const winnerIdx = cryptoRandomInt(pool.length);
    const winner = pool[winnerIdx];
    state.currentWinner = winner;

    // 2) Construir la tira del carrusel con cantidad proporcional a la duración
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
        // Evitar dos tarjetas idénticas pegadas si hay más de 1 participante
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

    // 3) Renderizar la tira y medir posiciones reales en píxeles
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

    // Curva de frenado dramática con suspenso final
    function easeOutExpoQuint(t) {
      return 1 - Math.pow(1 - t, 4.35);
    }

    function animate(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = easeOutExpoQuint(progress);
      const currentX = startOffset + totalDelta * eased;

      els.reelTrack.style.transform = `translate3d(${currentX}px, 0px, 0px)`;

      // Calcular qué tarjeta cruza exactamente la línea central
      const trackCenterPos = viewportCenter - currentX;
      let closestIdx = lastCenteredIdx;
      let minDist = Infinity;

      // Búsqueda local rápida alrededor del último índice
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
        // Asegurar encuadre milimétrico final
        els.reelTrack.style.transform = `translate3d(${endOffset}px, 0px, 0px)`;
        cards.forEach((c) => c.classList.remove('is-center'));
        targetCard.classList.add('is-winner');

        // Registrar tirada en estadísticas e historial
        state.totalDraws += 1;
        const historyId = uid();
        state.lastHistoryEntryId = historyId;
        state.history.unshift({
          id: historyId,
          participantId: winner.id,
          number: winner.number,
          name: winner.name,
          prize: state.prizeTitle.trim() || 'Sorteo Uciron TCG',
          status: 'kept',
          at: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
        });

        saveState();
        renderStatsAndLists();

        // Pequeña pausa dramática en el ganador antes de abrir el cartel + confeti
        setTimeout(() => {
          state.isSpinning = false;
          els.spinBtn.disabled = state.participants.length === 0;
          els.spinBtnText.textContent = '¡SORTEAR AHORA!';
          playWinnerFanfare();
          launchConfetti();
          openWinnerModal(winner);
        }, 380);
      }
    }

    requestAnimationFrame(animate);
  }

  /* ------------------------------------------------------------------------
     Cartel / Modal de Ganador (con las 3 acciones exactas pedidas)
     ------------------------------------------------------------------------ */
  function openWinnerModal(winner) {
    els.winnerPrizeLabel.textContent =
      (state.prizeTitle.trim() || 'SORTEO EN VIVO · UCIRON TCG').toUpperCase();
    els.winnerNumberBadge.textContent = formatNumberDisplay(winner.number);
    els.winnerNameText.textContent = winner.name;

    const remainingAfterElim = Math.max(0, state.participants.length - 1);
    els.winnerRemainingNote.textContent =
      remainingAfterElim === 0
        ? 'Es el último participante activo en el listado'
        : remainingAfterElim === 1
          ? 'Si lo eliminás, quedará 1 participante activo'
          : `Si lo eliminás, quedarán ${remainingAfterElim} participantes activos`;

    els.winnerModal.hidden = false;
  }

  function closeWinnerModal(resetReelHighlight = true) {
    els.winnerModal.hidden = true;
    if (resetReelHighlight) {
      els.reelTrack.querySelectorAll('.is-winner').forEach((c) => c.classList.remove('is-winner'));
    }
  }

  function handleEliminateAndRespin() {
    const winner = state.currentWinner;
    if (!winner) {
      closeWinnerModal();
      return;
    }

    // Quitar solo este ticket ganador del listado activo
    const idx = state.participants.findIndex((p) => p.id === winner.id);
    if (idx !== -1) {
      const [removed] = state.participants.splice(idx, 1);
      state.eliminated.unshift({
        ...removed,
        eliminatedAt: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      });
    }

    // Marcar la entrada correspondiente del historial como eliminada
    const histEntry = state.history.find((h) => h.id === state.lastHistoryEntryId);
    if (histEntry) {
      histEntry.status = 'eliminated';
    }

    state.currentWinner = null;
    saveState();
    renderStatsAndLists();
    closeWinnerModal();

    if (state.participants.length > 0) {
      showToast(`${formatNumberDisplay(winner.number)} ${winner.name} eliminado. ¡Nueva tirada!`);
      setTimeout(() => startSpin(), 120);
    } else {
      renderIdleReel();
      showToast(`${formatNumberDisplay(winner.number)} ${winner.name} eliminado. No quedan más participantes.`);
    }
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

    // Título del escenario
    const title = state.prizeTitle.trim();
    els.stageTitle.textContent = title ? title.toUpperCase() : 'GRAN SORTEO UCIRON TCG';

    // Lista de activos (con filtro)
    const query = els.searchActiveInput.value.trim().toLowerCase();
    const filtered = query
      ? state.participants.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            String(p.number).toLowerCase().includes(query)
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
            <div class="participant-info">
              <span class="num-tag">${escapeHtml(formatNumberDisplay(p.number))}</span>
              <span class="name-text" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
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

    // Lista de historial / ganadores
    if (state.history.length === 0) {
      els.historyListEl.innerHTML =
        '<li class="list-empty-msg">Todavía no se realizó ninguna tirada.</li>';
    } else {
      els.historyListEl.innerHTML = state.history
        .map((h) => {
          const isStillEliminated = state.eliminated.some((e) => e.id === h.participantId);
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
              <div class="history-meta">
                <span>${escapeHtml(h.prize)} · ${escapeHtml(h.at)}</span>
                ${
                  isStillEliminated
                    ? `<button type="button" class="link-btn" data-restore-id="${escapeHtml(h.participantId)}">Restaurar</button>`
                    : ''
                }
              </div>
            </li>`;
        })
        .join('');
    }
  }

  function applyTheme(themeName) {
    state.theme = themeName;
    document.body.setAttribute('data-theme', themeName);
    document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeBtn === themeName);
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
    els.soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
    els.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
  }

  function toggleLiveMode(forceValue) {
    const enabled = typeof forceValue === 'boolean'
      ? forceValue
      : !document.body.classList.contains('live-mode');
    document.body.classList.toggle('live-mode', enabled);
    els.exitLiveBtn.hidden = !enabled;
    // Re-centrar carrusel después de que cambie el ancho del viewport
    setTimeout(() => {
      if (!state.isSpinning) renderIdleReel();
    }, 60);
  }

  function updateParsePreview() {
    const count = parseBulkText(els.bulkInput.value).length;
    els.parsePreviewText.textContent =
      count === 1 ? '1 participante detectado' : `${count} participantes detectados`;
  }

  /* ------------------------------------------------------------------------
     Eventos de la Interfaz
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Temas de marca
    document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeBtn));
    });

    // Duración de animación
    document.querySelectorAll('[data-duration-btn]').forEach((btn) => {
      btn.addEventListener('click', () => applyDuration(Number(btn.dataset.durationBtn)));
    });

    // Sonido
    els.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      applySoundUI();
      saveState();
      if (state.soundEnabled) playTickSound(0.2);
    });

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
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b.dataset.tab === target;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.tab-pane').forEach((pane) => {
          pane.classList.toggle('active', pane.id === `tab-${target}`);
        });
      });
    });

    // Pegado masivo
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

    // Agregar individual
    els.singleAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.singleNameInput.value.trim();
      const rawNum = els.singleNumInput.value.trim().replace(/^#/, '');
      if (!name && !rawNum) return;

      const number = rawNum || String(state.participants.length + 1);
      const finalName = name || `Participante ${number}`;
      state.participants.push({ id: uid(), number, name: finalName });
      els.singleNumInput.value = '';
      els.singleNameInput.value = '';
      els.singleNumInput.focus();
      saveState();
      renderStatsAndLists();
      renderIdleReel();
    });

    // Búsqueda y borrado individual en lista activa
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

    // Restaurar eliminados / limpiar historial
    els.historyListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-restore-id]');
      if (!btn) return;
      const pid = btn.dataset.restoreId;
      const idx = state.eliminated.findIndex((x) => x.id === pid);
      if (idx === -1) return;
      const [restored] = state.eliminated.splice(idx, 1);
      state.participants.push({ id: restored.id, number: restored.number, name: restored.name });
      saveState();
      renderStatsAndLists();
      if (!state.isSpinning) renderIdleReel();
      showToast(`${formatNumberDisplay(restored.number)} ${restored.name} volvió al sorteo.`);
    });

    els.restoreAllBtn.addEventListener('click', () => {
      if (state.eliminated.length === 0) {
        showToast('No hay participantes eliminados para restaurar.');
        return;
      }
      const count = state.eliminated.length;
      state.eliminated.forEach((p) => {
        state.participants.push({ id: p.id, number: p.number, name: p.name });
      });
      state.eliminated = [];
      saveState();
      renderStatsAndLists();
      if (!state.isSpinning) renderIdleReel();
      showToast(`Se restauraron ${count} participantes al sorteo.`);
    });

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

    // Cerrar al tocar fuera de la tarjeta del ganador (para no quedar atrapado nunca)
    els.winnerModal.addEventListener('click', (e) => {
      if (e.target === els.winnerModal) {
        handleCancelWinnerModal();
      }
    });

    // Atajos de teclado prácticos para el Live
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);

      if (e.key === 'Escape') {
        if (!els.winnerModal.hidden) {
          handleCancelWinnerModal();
        } else if (document.body.classList.contains('live-mode')) {
          toggleLiveMode(false);
        }
        return;
      }

      if (isTyping) return;

      if (e.code === 'Space' && els.winnerModal.hidden && !state.isSpinning && state.participants.length > 0) {
        e.preventDefault();
        startSpin();
      } else if ((e.key === 'l' || e.key === 'L') && els.winnerModal.hidden) {
        toggleLiveMode();
      }
    });

    // Re-centrar al redimensionar pantalla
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
    updateParsePreview();
    renderStatsAndLists();
    renderIdleReel();
    bindEvents();
  }

  init();
})();
