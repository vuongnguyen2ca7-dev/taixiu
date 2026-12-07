(() => {
  "use strict";

  const ROUND_LENGTH = 60;
  const LOCK_WINDOW = 5;
  const REVEAL_DELAY = 10;
  const INITIAL_COINS = 2500;
  const MASCOTS = [
    { name: "Bầu", icon: "🎃" },
    { name: "Cua", icon: "🦀" },
    { name: "Tôm", icon: "🦐" },
    { name: "Cá", icon: "🐟" },
    { name: "Gà", icon: "🐓" },
    { name: "Nai", icon: "🦌" }
  ];
  const DIE_FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
  const COIN_KEY = "lucky-arcade-coins";
  const MUTE_KEY = "lucky-arcade-muted";
  const RECORDS_KEY = "lucky-arcade-records";
  const MAX_HISTORY = 20;
  const GAME_LABELS = {
    sicbo: "Tài/Xỉu",
    oddeven: "Chẵn/Lẻ",
    baucua: "Bầu Cua",
    football: "Bóng đá"
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const randomInt = (max) => Math.floor(Math.random() * max);

  let coins = loadCoins();
  let sessionRecords = loadSessionRecords();
  let roundProfitLoss = 0;
  let roundWins = 0;
  let roundLosses = 0;
  let soundMuted = loadSoundMuted();
  let soundUnlocked = false;
  let audioContext = null;
  let round = sessionRecords.history.reduce(
    (latestRound, entry) => Math.max(latestRound, entry.round),
    0
  ) + 1;
  let secondsLeft = ROUND_LENGTH;
  let isRevealing = false;
  let revealSecondsLeft = REVEAL_DELAY;
  let selected = { sicbo: null, oddeven: null, baucua: null, football: null };
  let bets = [];
  let matchEvents = makeMatchEvents();
  let currentMatch = { home: 0, away: 0 };
  let matchResolved = false;

  function loadCoins() {
    try {
      const stored = localStorage.getItem(COIN_KEY);
      if (stored === null) return INITIAL_COINS;
      const saved = Number(stored);
      return Number.isSafeInteger(saved) && saved >= 0 ? saved : INITIAL_COINS;
    } catch (error) {
      console.warn("Could not read the saved coin balance.", error);
      return INITIAL_COINS;
    }
  }

  function saveCoins() {
    try {
      localStorage.setItem(COIN_KEY, String(coins));
    } catch (error) {
      console.warn("Could not save the coin balance.", error);
    }
    $("#coin-balance").textContent = coins.toLocaleString("vi-VN");
  }

  function loadSessionRecords() {
    const emptyRecords = { wins: 0, losses: 0, netProfitLoss: 0, history: [] };
    try {
      const stored = localStorage.getItem(RECORDS_KEY);
      if (stored === null) return emptyRecords;
      const parsed = JSON.parse(stored);
      if (!parsed || typeof parsed !== "object") return emptyRecords;
      const history = Array.isArray(parsed.history)
        ? parsed.history.filter((entry) =>
          entry &&
          Number.isSafeInteger(entry.round) && entry.round > 0 &&
          typeof entry.completedAt === "string" &&
          typeof entry.outcome === "string" &&
          typeof entry.bets === "string" &&
          Number.isSafeInteger(entry.profitLoss) &&
          Number.isSafeInteger(entry.wins) && entry.wins >= 0 &&
          Number.isSafeInteger(entry.losses) && entry.losses >= 0
        ).map((entry) => ({
          ...entry,
          outcome: localizeStoredText(entry.outcome),
          bets: localizeStoredText(entry.bets),
          sicbo: entry.sicbo === "over" || entry.sicbo === "under" || entry.sicbo === "triple"
            ? entry.sicbo
            : null
        })).slice(0, MAX_HISTORY)
        : [];
      return {
        wins: Number.isSafeInteger(parsed.wins) && parsed.wins >= 0 ? parsed.wins : 0,
        losses: Number.isSafeInteger(parsed.losses) && parsed.losses >= 0 ? parsed.losses : 0,
        netProfitLoss: Number.isSafeInteger(parsed.netProfitLoss) ? parsed.netProfitLoss : 0,
        history
      };
    } catch (error) {
      console.warn("Could not read the saved arcade history.", error);
      return emptyRecords;
    }
  }

  function localizeStoredText(text) {
    const replacements = [
      [/\bSic Bo\b/g, "Tài/Xỉu"],
      [/\bOdd\/Even\b/g, "Chẵn/Lẻ"],
      [/\bBau Cua\b/g, "Bầu Cua"],
      [/\bFootball\b/g, "Bóng đá"],
      [/\bTotal\b/g, "Tổng"],
      [/\bOVER\b/g, "TÀI"],
      [/\bUNDER\b/g, "XỈU"],
      [/\bred\b/gi, "đĩa đỏ"],
      [/\bODD\b/g, "LẺ"],
      [/\bEVEN\b/g, "CHẴN"],
      [/\bNorthside win\b/g, "Bắc Thành thắng"],
      [/\bSouth City win\b/g, "Nam Thành thắng"],
      [/\bDraw\b/g, "Hòa"],
      [/\bWIN\b/g, "THẮNG"],
      [/\bLOSS\b/g, "THUA"],
      [/\bcoins?\b/gi, "xu"],
      [/\bGourd\b/g, "Bầu"],
      [/\bCrab\b/g, "Cua"],
      [/\bShrimp\b/g, "Tôm"],
      [/\bFish\b/g, "Cá"],
      [/\bRooster\b/g, "Gà"],
      [/\bStag\b/g, "Nai"],
      [/\bNo table wagers\b/g, "Không đặt cược trong vòng này"]
    ];
    const localized = replacements.reduce(
      (value, [pattern, translation]) => value.replace(pattern, translation),
      text
    );
    return localized
      .replace(/(\d),(?=\d{3}\b)/g, "$1.")
      .replace(/\(([+−-]?[\d.,]+)\)/g, "($1 xu)");
  }

  function formatSignedCoins(value) {
    const amount = Math.abs(value).toLocaleString("vi-VN");
    if (value > 0) return `+${amount}`;
    if (value < 0) return `−${amount}`;
    return "0";
  }

  function renderSessionRecords() {
    $("#session-wins").textContent = sessionRecords.wins.toLocaleString("vi-VN");
    $("#session-losses").textContent = sessionRecords.losses.toLocaleString("vi-VN");
    const profitLoss = $("#session-pnl");
    profitLoss.textContent = `${formatSignedCoins(sessionRecords.netProfitLoss)} xu`;
    profitLoss.classList.toggle("is-positive", sessionRecords.netProfitLoss > 0);
    profitLoss.classList.toggle("is-negative", sessionRecords.netProfitLoss < 0);

    $("#history-count").textContent = `Đã lưu ${sessionRecords.history.length} vòng`;
    const list = $("#round-history");
    while (list.firstChild) list.removeChild(list.firstChild);
    sessionRecords.history.forEach((entry) => {
      const item = document.createElement("li");
      item.className = "history-item";

      const main = document.createElement("div");
      main.className = "history-main";
      const meta = document.createElement("div");
      meta.className = "history-meta";
      const roundLabel = document.createElement("strong");
      roundLabel.textContent = `VÒNG ${String(entry.round).padStart(3, "0")}`;
      const time = document.createElement("time");
      const date = new Date(entry.completedAt);
      time.textContent = Number.isNaN(date.getTime()) ? "Kết quả đã lưu" : date.toLocaleString("vi-VN");
      meta.append(roundLabel, time);

      const outcome = document.createElement("p");
      outcome.className = "history-outcome";
      outcome.textContent = entry.outcome;
      const wagers = document.createElement("p");
      wagers.className = "history-wagers";
      wagers.textContent = entry.bets;
      main.append(meta, outcome, wagers);

      const result = document.createElement("div");
      result.className = "history-result";
      const change = document.createElement("strong");
      change.textContent = `${formatSignedCoins(entry.profitLoss)} xu`;
      change.classList.toggle("is-positive", entry.profitLoss > 0);
      change.classList.toggle("is-negative", entry.profitLoss < 0);
      const record = document.createElement("small");
      record.textContent = `${entry.wins} thắng · ${entry.losses} thua`;
      result.append(change, record);
      item.append(main, result);
      list.append(item);
    });
    $("#history-empty").hidden = sessionRecords.history.length > 0;
    renderSicboHistory();
  }

  function renderSicboHistory() {
    const list = $("#sicbo-history");
    const results = sessionRecords.history
      .filter((entry) => ["over", "under", "triple"].includes(entry.sicbo))
      .slice(0, 12);
    while (list.firstChild) list.removeChild(list.firstChild);
    results.forEach((entry) => {
      const item = document.createElement("li");
      item.className = `sicbo-history-item is-${entry.sicbo}`;
      const label = entry.sicbo === "over" ? "Tài" : entry.sicbo === "under" ? "Xỉu" : "Bộ ba";
      item.setAttribute("aria-label", `Vòng ${String(entry.round).padStart(3, "0")}: ${label}`);
      item.textContent = entry.sicbo === "over" ? "T" : entry.sicbo === "under" ? "X" : "3";
      const roundLabel = document.createElement("small");
      roundLabel.textContent = String(entry.round).padStart(3, "0");
      item.append(roundLabel);
      list.append(item);
    });
    $("#sicbo-history-empty").hidden = results.length > 0;
  }

  function saveSessionRecords() {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(sessionRecords));
    } catch (error) {
      console.warn("Could not save the arcade history.", error);
    }
    renderSessionRecords();
  }

  function loadSoundMuted() {
    try {
      return localStorage.getItem(MUTE_KEY) === "true";
    } catch (error) {
      console.warn("Could not read the saved sound preference.", error);
      return false;
    }
  }

  function getAudioContext() {
    if (!audioContext) {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextConstructor) return null;
      audioContext = new AudioContextConstructor();
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch((error) => console.warn("Could not start arcade audio.", error));
    }
    return audioContext;
  }

  function playTone(context, frequency, offset, duration, waveform, volume, endFrequency = frequency) {
    const start = context.currentTime + offset;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    }
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  function playSound(effect) {
    if (soundMuted || !soundUnlocked) return;
    const context = getAudioContext();
    if (!context) return;
    const sounds = {
      click: [[860, 0, 0.045, "sine", 0.035, 540]],
      tick: [[1150, 0, 0.035, "square", 0.022, 760]],
      reveal: [
        [300, 0, 0.11, "triangle", 0.045, 220],
        [430, 0.07, 0.12, "triangle", 0.04, 330],
        [590, 0.14, 0.14, "triangle", 0.035, 450]
      ],
      win: [
        [523.25, 0, 0.22, "sine", 0.045],
        [659.25, 0.09, 0.24, "sine", 0.04],
        [783.99, 0.18, 0.3, "sine", 0.035]
      ]
    };
    (sounds[effect] || []).forEach((tone) => playTone(context, ...tone));
  }

  function updateSoundToggle() {
    const button = $("#sound-toggle");
    button.setAttribute("aria-pressed", String(soundMuted));
    button.setAttribute("aria-label", soundMuted ? "Bật âm thanh" : "Tắt âm thanh");
    button.title = soundMuted ? "Bật âm thanh" : "Tắt âm thanh";
    $(".sound-icon", button).textContent = soundMuted ? "🔇" : "🔊";
    $(".sound-label", button).textContent = soundMuted ? "Âm thanh tắt" : "Âm thanh bật";
  }

  function updateRoundDisplay() {
    const locked = isRevealing || secondsLeft <= LOCK_WINDOW;
    const displaySeconds = isRevealing ? revealSecondsLeft : secondsLeft;
    $(".round-card").classList.toggle("is-locked", locked);
    $$(".game-panel").forEach((panel) => panel.classList.toggle("is-lock-window", locked));
    $("#round-number").textContent = String(round).padStart(3, "0");
    $("#match-number").textContent = String(round).padStart(3, "0");
    $("#round-timer").textContent = String(displaySeconds).padStart(2, "0");
    $(".timer-copy strong").textContent = isRevealing ? "giây đến khi mở kết quả" : "giây còn lại";
    $("#timer-caption").textContent = isRevealing
      ? `Kết quả sau ${revealSecondsLeft} giây`
      : `Vòng mới sau ${secondsLeft} giây`;
    $("#timer-progress").style.width = `${(displaySeconds / (isRevealing ? REVEAL_DELAY : ROUND_LENGTH)) * 100}%`;
    $("#round-phase").textContent = isRevealing
      ? "CHỜ MỞ KẾT QUẢ"
      : locked ? "ĐÃ KHÓA CƯỢC" : "ĐANG MỞ CƯỢC";
    $("#round-phase").classList.toggle("is-locked", locked);
    $("#round-status").textContent = isRevealing
      ? `Mở kết quả sau ${revealSecondsLeft} giây`
      : locked ? "Đang quay kết quả" : "Hãy đặt cược";
    $$(".place-bet").forEach((button) => {
      button.disabled = locked || bets.some((bet) => bet.game === button.dataset.game);
    });
    $$("[data-choice-group]").forEach((button) => {
      button.disabled = locked || bets.some((bet) => bet.game === button.dataset.choiceGroup);
    });
    $$(".wager-row input").forEach((input) => {
      const game = input.id.replace("-amount", "");
      input.disabled = locked || bets.some((bet) => bet.game === game);
    });
    $$("[data-sicbo-amount]").forEach((button) => {
      button.disabled = locked || bets.some((bet) => bet.game === "sicbo");
    });
  }

  function makeMatchEvents() {
    const events = [];
    for (let i = 0, count = randomInt(5); i < count; i += 1) {
      events.push({ minute: 1 + randomInt(59), team: randomInt(2) });
    }
    return events.sort((a, b) => a.minute - b.minute);
  }

  function tickMatch() {
    const elapsed = ROUND_LENGTH - secondsLeft;
    const goals = { home: 0, away: 0 };
    matchEvents.forEach((event) => {
      if (event.minute <= elapsed) goals[event.team === 0 ? "home" : "away"] += 1;
    });
    currentMatch = goals;
    $("#home-score").textContent = String(goals.home);
    $("#away-score").textContent = String(goals.away);
    $("#match-minute").textContent = `${String(elapsed).padStart(2, "0")}′`;
  }

  function prepareRoundReveal() {
    $("#dice-stage").classList.remove("is-revealed");
    $("#oddeven-stage").classList.remove("is-revealed");
    $("#baucua-stage").classList.remove("is-revealed");
    $("#sicbo-result").textContent = "Chờ mở bát";
    $("#oddeven-result").textContent = "Chờ mở đĩa";
    $("#baucua-result").textContent = "Chờ mở đĩa";
    $("#football-result").textContent = "Chờ kết quả";
    $$(".result-badge").forEach((badge) => badge.classList.remove("has-result"));
  }

  function tick() {
    if (isRevealing) {
      revealSecondsLeft -= 1;
      if (revealSecondsLeft === 0) {
        resolveRound();
        round += 1;
        secondsLeft = ROUND_LENGTH;
        isRevealing = false;
        bets = [];
        roundProfitLoss = 0;
        roundWins = 0;
        roundLosses = 0;
        matchEvents = makeMatchEvents();
        matchResolved = false;
        tickMatch();
        $$(".bet-note").forEach((note) => {
          if (note.dataset.placed !== "true") return;
          note.dataset.placed = "false";
          note.textContent = "Vòng mới — hãy đặt cược";
        });
      }
    } else {
      secondsLeft -= 1;
      if (secondsLeft > 0 && secondsLeft <= LOCK_WINDOW) playSound("tick");
      tickMatch();
      if (secondsLeft === 0) {
        prepareRoundReveal();
        isRevealing = true;
        revealSecondsLeft = REVEAL_DELAY;
      }
    }
    updateRoundDisplay();
  }

  function selectChoice(button) {
    const { choiceGroup: game, choice } = button.dataset;
    selected[game] = choice;
    $$(`[data-choice-group="${game}"]`).forEach((item) => {
      item.classList.toggle("is-selected", item === button);
      item.setAttribute("aria-pressed", item === button ? "true" : "false");
    });
    const note = $(`#${game}-note`);
    if (note && note.dataset.placed !== "true") {
      note.textContent = `Đã chọn ${choiceLabel(game, choice)}`;
    }
  }

  function choiceLabel(game, choice) {
    if (game === "football") {
      return { home: "Bắc Thành thắng", draw: "Hòa", away: "Nam Thành thắng" }[choice];
    }
    if (game === "sicbo") return { under: "Xỉu", over: "Tài" }[choice];
    if (game === "oddeven") return { odd: "Lẻ", even: "Chẵn" }[choice];
    return String(choice);
  }

  function placeBet(game) {
    const note = $(`#${game}-note`);
    if (isRevealing || secondsLeft <= LOCK_WINDOW) {
      note.textContent = "Vòng này đã khóa cược.";
      return;
    }
    if (bets.some((bet) => bet.game === game)) {
      note.textContent = "Bạn đã cược trò này trong vòng hiện tại.";
      return;
    }
    if (!selected[game]) {
      note.textContent = "Vui lòng chọn một cửa trước.";
      return;
    }
    const amount = Number($(`#${game}-amount`).value);
    if (!Number.isSafeInteger(amount) || amount < 1) {
      note.textContent = "Nhập số xu nguyên từ 1 trở lên.";
      return;
    }
    if (amount > coins) {
      note.textContent = "Bạn không đủ xu ảo. Hãy nhận thêm xu để chơi.";
      return;
    }
    coins -= amount;
    sessionRecords.netProfitLoss -= amount;
    roundProfitLoss -= amount;
    bets.push({ game, choice: selected[game], amount });
    note.textContent = `Cược ${amount.toLocaleString("vi-VN")} xu cho ${choiceLabel(game, selected[game])} · đã chốt`;
    note.dataset.placed = "true";
    saveCoins();
    saveSessionRecords();
    updateRoundDisplay();
  }

  function rollSicBo() {
    const diceStage = $("#dice-stage");
    diceStage.classList.remove("is-revealed");
    void diceStage.offsetWidth;

    const dice = [randomInt(6) + 1, randomInt(6) + 1, randomInt(6) + 1];
    const sum = dice.reduce((total, value) => total + value, 0);
    const isTriple = dice[0] === dice[1] && dice[1] === dice[2];
    $("#dice-row").innerHTML = dice.map((value) => `<span class="die">${DIE_FACES[value - 1]}</span>`).join("");
    $("#dice-row").classList.remove("is-rolling");
    void $("#dice-row").offsetWidth;
    $("#dice-row").classList.add("is-rolling");
    diceStage.classList.add("is-revealed");
    $("#sicbo-result").textContent = isTriple
      ? `Tổng ${sum} · BỘ BA`
      : `Tổng ${sum} · ${sum >= 11 ? "TÀI" : "XỈU"}`;
    $("#sicbo-result").classList.add("has-result");
    if (isTriple) return "triple";
    return sum >= 11 ? "over" : "under";
  }

  function rollOddEven() {
    const stage = $("#oddeven-stage");
    stage.classList.remove("is-revealed");
    void stage.offsetWidth;

    const redIndexes = new Set();
    for (let index = 0; index < 4; index += 1) {
      if (randomInt(2) === 0) redIndexes.add(index);
    }
    const redCount = redIndexes.size;
    const disks = Array.from({ length: 4 }, (_, index) =>
      `<i class="disk ${redIndexes.has(index) ? "red" : "white"}"></i>`
    );
    $("#disk-row").innerHTML = disks.join("");
    stage.classList.add("is-revealed");
    const result = redCount % 2 ? "odd" : "even";
    $("#oddeven-result").textContent = `${redCount} đĩa đỏ · ${result === "odd" ? "LẺ" : "CHẴN"}`;
    $("#oddeven-result").classList.add("has-result");
    return result;
  }

  function rollBauCua() {
    const stage = $("#baucua-stage");
    stage.classList.remove("is-revealed");
    void stage.offsetWidth;

    const result = Array.from({ length: 3 }, () => MASCOTS[randomInt(MASCOTS.length)]);
    $("#mascot-roll").innerHTML = result.map((mascot) => `<span title="${mascot.name}">${mascot.icon}</span>`).join("");
    stage.classList.add("is-revealed");
    const names = result.map((mascot) => mascot.name);
    $("#baucua-result").textContent = names.join(" · ");
    $("#baucua-result").classList.add("has-result");
    return names;
  }

  function settleBet(bet, result, payoutMultiplier) {
    const won = bet.game === "baucua" ? result > 0 : bet.choice === result;
    const payout = won ? Math.floor(bet.amount * payoutMultiplier) : 0;
    if (won) playSound("win");
    coins += payout;
    sessionRecords.netProfitLoss += payout;
    roundProfitLoss += payout;
    if (won) {
      sessionRecords.wins += 1;
      roundWins += 1;
    } else {
      sessionRecords.losses += 1;
      roundLosses += 1;
    }
    const note = $(`#${bet.game}-note`);
    if (bet.game === "baucua") {
      note.textContent = result > 0
        ? `Trúng ${result} linh vật! Nhận ${payout.toLocaleString("vi-VN")} xu.`
        : "Lượt này không trúng linh vật nào. Chúc bạn may mắn ở vòng sau.";
    } else {
      note.textContent = won
        ? `Thắng cược! Nhận ${payout.toLocaleString("vi-VN")} xu.`
        : `Chưa may mắn. Bạn mất ${bet.amount.toLocaleString("vi-VN")} xu.`;
    }
    note.dataset.placed = "false";
    return { won, net: payout - bet.amount };
  }

  function resolveRound() {
    if (matchResolved) return;
    matchResolved = true;
    playSound("reveal");
    const results = {
      sicbo: rollSicBo(),
      oddeven: rollOddEven(),
      baucua: rollBauCua(),
      football: currentMatch.home > currentMatch.away
        ? "home"
        : currentMatch.home < currentMatch.away ? "away" : "draw"
    };
    $("#football-result").textContent =
      `${currentMatch.home}–${currentMatch.away} · ${choiceLabel("football", results.football)}`;
    $("#football-result").classList.add("has-result");
    const betSummaries = [];
    bets.forEach((bet) => {
      let result;
      let multiplier;
      if (bet.game === "baucua") {
        const hits = results.baucua.filter((mascot) => mascot === bet.choice).length;
        result = hits;
        multiplier = [0, 1.8, 2.8, 4][hits];
      } else {
        result = results[bet.game];
        multiplier = 1.9;
      }
      const settled = settleBet(bet, result, multiplier);
      betSummaries.push(
        `${GAME_LABELS[bet.game]} · ${settled.won ? "THẮNG" : "THUA"} (${formatSignedCoins(settled.net)} xu)`
      );
    });
    const outcomeSummary = [
      `Tài/Xỉu: ${$("#sicbo-result").textContent}`,
      `Chẵn/Lẻ: ${$("#oddeven-result").textContent}`,
      `Bầu Cua: ${$("#baucua-result").textContent}`,
      `Bóng đá: ${$("#football-result").textContent}`
    ].join(" · ");
    sessionRecords.history.unshift({
      round,
      completedAt: new Date().toISOString(),
      sicbo: results.sicbo,
      outcome: outcomeSummary,
      bets: betSummaries.length ? betSummaries.join(" · ") : "Không đặt cược trong vòng này",
      profitLoss: roundProfitLoss,
      wins: roundWins,
      losses: roundLosses
    });
    sessionRecords.history = sessionRecords.history.slice(0, MAX_HISTORY);
    saveCoins();
    saveSessionRecords();
    $("#round-status").textContent = bets.length ? "Đã chốt vòng" : "Vòng đã kết thúc";
  }

  $$(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".nav-tab").forEach((item) => {
        item.classList.toggle("is-active", item === tab);
        item.setAttribute("aria-selected", item === tab ? "true" : "false");
      });
      $$(".game-panel").forEach((panel) => panel.classList.toggle("is-active", panel.dataset.panel === tab.dataset.tab));
      if (tab.dataset.tab === "fish") resizeCanvas();
    });
  });

  $$("[data-choice-group]").forEach((button) => {
    button.addEventListener("click", () => selectChoice(button));
    button.setAttribute("aria-pressed", "false");
  });

  $$(".place-bet").forEach((button) => {
    button.addEventListener("click", () => placeBet(button.dataset.game));
  });

  $$("[data-sicbo-amount]").forEach((button) => {
    button.addEventListener("click", () => {
      $("#sicbo-amount").value = button.dataset.sicboAmount;
      $$("[data-sicbo-amount]").forEach((item) => {
        const isSelected = item === button;
        item.classList.toggle("is-selected", isSelected);
        item.setAttribute("aria-pressed", String(isSelected));
      });
    });
    button.setAttribute("aria-pressed", "false");
  });
  $("#sicbo-amount").addEventListener("input", () => {
    $$("[data-sicbo-amount]").forEach((button) => {
      button.classList.remove("is-selected");
      button.setAttribute("aria-pressed", "false");
    });
  });

  $("#refill-button").addEventListener("click", () => {
    coins += 500;
    saveCoins();
  });

  updateSoundToggle();
  $("#sound-toggle").addEventListener("click", () => {
    soundMuted = !soundMuted;
    try {
      localStorage.setItem(MUTE_KEY, String(soundMuted));
    } catch (error) {
      console.warn("Could not save the sound preference.", error);
    }
    updateSoundToggle();
  });
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (button && !button.disabled) {
      soundUnlocked = true;
      playSound("click");
    }
  });

  saveCoins();
  saveSessionRecords();
  updateRoundDisplay();
  tickMatch();
  window.setInterval(tick, 1000);

  // Fish Hunter: the canvas is a self-contained real-time target-and-fire game.
  const canvas = $("#fish-canvas");
  const ctx = canvas.getContext("2d");
  const fish = [];
  const shots = [];
  const bubbles = [];
  const coinPopups = [];
  let power = 1;
  let lastFrame = 0;
  let spawnElapsed = 0;
  let canvasWidth = 0;
  let canvasHeight = 0;

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    canvasWidth = rect.width;
    canvasHeight = rect.height;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function spawnFish() {
    const radius = 13 + Math.random() * 12;
    const fromLeft = Math.random() > .5;
    fish.push({
      x: fromLeft ? -radius : canvasWidth + radius,
      y: 45 + Math.random() * Math.max(30, canvasHeight - 100),
      radius,
      speed: (25 + Math.random() * 35) * (fromLeft ? 1 : -1),
      color: ["#ffbd68", "#78dbce", "#f07a72", "#b3a5f4", "#e7d35f"][randomInt(5)],
      icon: ["🐠", "🐟", "🐡", "🐬"][randomInt(4)],
      value: Math.round(7 + (radius - 13) * .75)
    });
  }

  function drawFish(item) {
    ctx.save();
    ctx.translate(item.x, item.y);
    if (item.speed < 0) ctx.scale(-1, 1);
    ctx.fillStyle = `${item.color}55`;
    ctx.beginPath();
    ctx.ellipse(0, 0, item.radius * 1.5, item.radius, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `${item.radius * 1.65}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.icon, 0, 0);
    ctx.restore();
  }

  function drawScene(timestamp) {
    if (!canvasWidth || !canvasHeight) resizeCanvas();
    if (!canvasWidth || !canvasHeight) {
      window.requestAnimationFrame(drawScene);
      return;
    }
    const delta = Math.min((timestamp - (lastFrame || timestamp)) / 1000, .05);
    lastFrame = timestamp;
    spawnElapsed += delta;
    if (spawnElapsed > 1.15 && fish.length < 9) {
      spawnFish();
      spawnElapsed = 0;
    }

    const water = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    water.addColorStop(0, "#164451");
    water.addColorStop(1, "#0b2936");
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    if (bubbles.length < 22 && Math.random() < .08) {
      bubbles.push({ x: Math.random() * canvasWidth, y: canvasHeight + 4, radius: 1 + Math.random() * 3, speed: 10 + Math.random() * 18 });
    }
    bubbles.forEach((bubble) => {
      bubble.y -= bubble.speed * delta;
      ctx.strokeStyle = "rgba(190,230,220,.25)";
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.radius, 0, Math.PI * 2);
      ctx.stroke();
    });
    for (let index = bubbles.length - 1; index >= 0; index -= 1) {
      if (bubbles[index].y < -5) bubbles.splice(index, 1);
    }

    fish.forEach((item) => {
      item.x += item.speed * delta;
      drawFish(item);
    });
    for (let index = fish.length - 1; index >= 0; index -= 1) {
      if (fish[index].x < -55 || fish[index].x > canvasWidth + 55) fish.splice(index, 1);
    }
    shots.forEach((shot) => {
      shot.life -= delta;
      ctx.strokeStyle = `rgba(199,243,106,${Math.max(0, shot.life * 2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(canvasWidth / 2, canvasHeight - 25);
      ctx.lineTo(shot.x, shot.y);
      ctx.stroke();
      ctx.fillStyle = "#d9ff87";
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    for (let index = shots.length - 1; index >= 0; index -= 1) {
      if (shots[index].life <= 0) shots.splice(index, 1);
    }

    for (let index = coinPopups.length - 1; index >= 0; index -= 1) {
      const popup = coinPopups[index];
      popup.life -= delta;
      ctx.save();
      ctx.globalAlpha = Math.max(0, popup.life / popup.duration);
      ctx.fillStyle = "#dfff9c";
      ctx.font = '700 15px "DM Sans", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.shadowColor = "#09130b";
      ctx.shadowBlur = 7;
      ctx.fillText(`+${popup.amount} ◉`, popup.x, popup.y - (1 - popup.life / popup.duration) * 34);
      ctx.restore();
      if (popup.life <= 0) coinPopups.splice(index, 1);
    }

    ctx.fillStyle = "#7b9b61";
    ctx.beginPath();
    ctx.ellipse(canvasWidth / 2, canvasHeight + 17, 47, 33, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c7f36a";
    ctx.beginPath();
    ctx.arc(canvasWidth / 2, canvasHeight - 8, 7 + power, 0, Math.PI * 2);
    ctx.fill();
    window.requestAnimationFrame(drawScene);
  }

  function fireAt(event) {
    soundUnlocked = true;
    if (!canvasWidth || !canvasHeight) resizeCanvas();
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const cost = power * 2;
    if (coins < cost) {
      $("#fish-result").textContent = "Bạn không đủ xu ảo — hãy nhận thêm xu để bắn.";
      return;
    }
    coins -= cost;
    sessionRecords.netProfitLoss -= cost;
    let caught = null;
    let caughtIndex = -1;
    fish.forEach((item, index) => {
      if (caught) return;
      if (Math.hypot(item.x - x, item.y - y) <= item.radius + 16) {
        caught = item;
        caughtIndex = index;
      }
    });
    let reward = 0;
    if (caught) {
      reward = caught.value * power;
      coins += reward;
      sessionRecords.netProfitLoss += reward;
      sessionRecords.wins += 1;
      fish.splice(caughtIndex, 1);
      coinPopups.push({ x, y, amount: reward, life: 1, duration: 1 });
      playSound("win");
      $("#fish-result").textContent = `Bắt được cá! +${reward.toLocaleString("vi-VN")} xu.`;
    } else {
      sessionRecords.losses += 1;
      $("#fish-result").textContent = `Bắn trượt · −${cost} xu.`;
    }
    $("#fish-result").classList.toggle("has-result", Boolean(caught));
    shots.push({ x, y, life: .45 });
    saveCoins();
    saveSessionRecords();
  }

  canvas.addEventListener("pointerdown", fireAt);
  $$(".power-button").forEach((button) => {
    button.addEventListener("click", () => {
      power = Number(button.dataset.power);
      $$(".power-button").forEach((item) => item.classList.toggle("is-selected", item === button));
      $("#shot-cost").textContent = String(power * 2);
    });
  });
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  for (let index = 0; index < 5; index += 1) spawnFish();
  window.requestAnimationFrame(drawScene);
})();
