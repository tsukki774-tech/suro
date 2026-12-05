const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- ゲームデータ定義 ---
const SLOT_SYMBOLS = [
  { icon: '⚔️', name: '剛力', desc: '攻撃力 +15%', apply: (p) => { p.atkMult += 0.15; } },
  { icon: '⚡', name: '疾風', desc: '移動速度 +12% & 攻撃速度UP', apply: (p) => { p.speed += 0.35; p.attackCooldownMax = Math.max(10, p.attackCooldownMax - 3); } },
  { icon: '🩸', name: '吸血', desc: '敵撃破時にHP +6 回復', apply: (p) => { p.vamp += 6; } },
  { icon: '💥', name: '会心', desc: 'クリティカル率 +15%', apply: (p) => { p.critChance += 0.15; } },
  { icon: '🛡️', name: '鉄壁', desc: '最大HP +25 & 被ダメ軽減', apply: (p) => { p.maxHp += 25; p.hp += 25; p.dmgReduce += 0.1; } },
  { icon: '🧲', name: '強欲', desc: 'コインと素材のドロップ量増加', apply: (p) => { p.greed += 1; } },
];

const CURSED_SYMBOLS = [
  { icon: '💀', name: '狂戦士の呪い', desc: '攻撃力 +45% / 被ダメージ +30%', cursed: true, apply: (p) => { p.atkMult += 0.45; p.dmgTakenMult += 0.3; } },
  { icon: '🔥', name: 'ガラスの大砲', desc: 'クリティカル倍率 +1.0 / 最大HP -20', cursed: true, apply: (p) => { p.critMult += 1.0; p.maxHp = Math.max(30, p.maxHp - 20); p.hp = Math.min(p.hp, p.maxHp); } }
];

const WEAPON_ENCHANTS = [
  { icon: '☠️', name: '猛毒付与', desc: '攻撃時に毒ダメージを与える', key: 'poison' },
  { icon: '🌊', name: '衝撃波', desc: '斬撃時に前方にエネルギー波を飛ばす', key: 'wave' },
  { icon: '📏', name: 'リーチ拡大', desc: '攻撃範囲が30%広がる', key: 'reach' },
  { icon: '❄️', name: '氷結', desc: '敵の移動速度を低下させる', key: 'frost' },
  { icon: '💢', name: '背水の陣', desc: 'HP50%以下で攻撃力1.5倍', key: 'desperate' }
];

const WEAPON_ARCHETYPES = [
  { name: '長剣', baseAtk: 14, range: 58, arc: 1.5 },
  { name: '大斧', baseAtk: 21, range: 64, arc: 2.0 },
  { name: 'レイピア', baseAtk: 12, range: 72, arc: 0.9 }
];

// --- ゲーム状態 ---
let state = {
  floor: 1,
  paused: false,
  gameOver: false,
  keys: {},
  mouse: { x: 400, y: 260, active: false },
  joy: { active: false, dx: 0, dy: 0, touchId: null },
  facingAngle: 0,
  player: null,
  weapon: null,
  enemies: [],
  projectiles: [],
  drops: [],
  slotMachines: [],
  stairs: null,
  particles: [],
  activeSlotMachine: null,
  currentReelValues: [null, null, null],
  heldReels: [false, false, false],
  hasSpunCurrent: false
};

function initGame() {
  state.floor = 1;
  state.gameOver = false;
  state.paused = false;
  state.facingAngle = 0;
  state.player = {
    x: 400,
    y: 260,
    radius: 14,
    hp: 100,
    maxHp: 100,
    speed: 3.1,
    coins: 30,
    materials: 0,
    atkMult: 1.0,
    critChance: 0.1,
    critMult: 1.8,
    vamp: 0,
    dmgReduce: 0,
    dmgTakenMult: 1.0,
    greed: 0,
    passives: [],
    attackCooldown: 0,
    attackCooldownMax: 22,
    swingTimer: 0,
    swingAngle: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDir: { x: 0, y: 0 },
    invuln: 0
  };
  state.weapon = {
    name: '錆びた短剣',
    level: 0,
    baseAtk: 12,
    range: 52,
    arc: 1.4,
    enchants: []
  };
  generateFloor(1);
  updateHUD();
  renderPassiveList();
}

// --- ダンジョン生成 ---
function generateFloor(floorNum) {
  state.enemies = [];
  state.projectiles = [];
  state.drops = [];
  state.slotMachines = [];
  state.particles = [];

  state.player.x = 100;
  state.player.y = 260;
  state.facingAngle = 0;

  // 1ステージに1〜2台のスロット台を配置（2台目は確率で呪い台）
  const machineCount = Math.random() < 0.65 ? 2 : 1;
  state.slotMachines.push({
    x: 280 + Math.random() * 140,
    y: 110 + Math.random() * 80,
    cursed: false,
    usesLeft: 2,
    cost: 20
  });
  if (machineCount === 2) {
    state.slotMachines.push({
      x: 460 + Math.random() * 160,
      y: 340 + Math.random() * 90,
      cursed: true,
      usesLeft: 1,
      cost: 25
    });
  }

  // 次の階層への階段（敵を全滅させると解放）
  state.stairs = {
    x: 730,
    y: 260,
    unlocked: false
  };

  // 敵スポーン
  const enemyCount = 5 + floorNum * 2;
  for (let i = 0; i < enemyCount; i++) {
    const isElite = (i === 0 && floorNum % 2 === 0);
    state.enemies.push({
      x: 260 + Math.random() * 480,
      y: 60 + Math.random() * 400,
      radius: isElite ? 20 : 13,
      hp: (isElite ? 95 : 32) + floorNum * 12,
      maxHp: (isElite ? 95 : 32) + floorNum * 12,
      speed: isElite ? 1.15 : 1.55 + Math.random() * 0.4,
      atk: (isElite ? 18 : 9) + floorNum * 2,
      isElite,
      poisonTimer: 0,
      frostTimer: 0,
      hitFlash: 0
    });
  }
}

// --- PC入力イベント ---
window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (e.code === 'Space') {
    tryDash();
  }
  if (e.code === 'KeyE') {
    interactNearby();
  }
});

window.addEventListener('keyup', (e) => {
  state.keys[e.code] = false;
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  state.mouse.x = (e.clientX - rect.left) * scaleX;
  state.mouse.y = (e.clientY - rect.top) * scaleY;
  state.mouse.active = true;
  state.facingAngle = Math.atan2(state.mouse.y - state.player.y, state.mouse.x - state.player.x);
});

canvas.addEventListener('mousedown', (e) => {
  if (state.paused || state.gameOver) return;
  if (e.button === 0) {
    tryAttack();
  } else if (e.button === 2) {
    tryDash();
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// --- モバイル：バーチャルジョイスティック＆ボタン ---
const joystickZone = document.getElementById('joystick-zone');
const joystickStick = document.getElementById('joystick-stick');
const maxJoyDist = 34;

function updateJoystick(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  let dx = clientX - centerX;
  let dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);

  if (dist > maxJoyDist) {
    dx = (dx / dist) * maxJoyDist;
    dy = (dy / dist) * maxJoyDist;
  }

  joystickStick.style.transform = `translate(${dx}px, ${dy}px)`;

  if (dist > 6) {
    state.joy.dx = dx / maxJoyDist;
    state.joy.dy = dy / maxJoyDist;
    state.facingAngle = Math.atan2(dy, dx);
    state.mouse.active = false;
  } else {
    state.joy.dx = 0;
    state.joy.dy = 0;
  }
}

function resetJoystick() {
  state.joy.active = false;
  state.joy.dx = 0;
  state.joy.dy = 0;
  state.joy.touchId = null;
  joystickStick.style.transform = 'translate(0px, 0px)';
}

joystickZone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (state.joy.active) return;
  const t = e.changedTouches[0];
  state.joy.active = true;
  state.joy.touchId = t.identifier;
  updateJoystick(t.clientX, t.clientY);
}, { passive: false });

joystickZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === state.joy.touchId) {
      updateJoystick(t.clientX, t.clientY);
      break;
    }
  }
}, { passive: false });

joystickZone.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === state.joy.touchId) {
      resetJoystick();
      break;
    }
  }
});

joystickZone.addEventListener('touchcancel', resetJoystick);

// モバイルアクションボタン
const mBtnAttack = document.getElementById('m-btn-attack');
const mBtnDash = document.getElementById('m-btn-dash');
const mBtnInteract = document.getElementById('m-btn-interact');

mBtnAttack.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (!state.paused && !state.gameOver) tryAttack();
}, { passive: false });

mBtnDash.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (!state.paused && !state.gameOver) tryDash();
}, { passive: false });

mBtnInteract.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (!state.paused && !state.gameOver) interactNearby();
}, { passive: false });

// --- アクション処理 ---
function getMoveInput() {
  let dx = state.joy.dx;
  let dy = state.joy.dy;
  if (state.keys['KeyW'] || state.keys['ArrowUp']) dy -= 1;
  if (state.keys['KeyS'] || state.keys['ArrowDown']) dy += 1;
  if (state.keys['KeyA'] || state.keys['ArrowLeft']) dx -= 1;
  if (state.keys['KeyD'] || state.keys['ArrowRight']) dx += 1;
  const len = Math.hypot(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
  }
  return { dx, dy };
}

function getAimAngle() {
  const p = state.player;
  if (state.mouse.active) {
    return Math.atan2(state.mouse.y - p.y, state.mouse.x - p.x);
  }
  // モバイル操作時は最も近い敵が射程圏内なら軽くオートエイム補助
  let nearest = null;
  let minDist = 160;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < minDist) {
      minDist = d;
      nearest = e;
    }
  }
  if (nearest) {
    return Math.atan2(nearest.y - p.y, nearest.x - p.x);
  }
  return state.facingAngle;
}

function tryDash() {
  const p = state.player;
  if (state.paused || state.gameOver || p.dashCooldown > 0) return;
  let { dx, dy } = getMoveInput();
  if (Math.hypot(dx, dy) < 0.1) {
    const angle = getAimAngle();
    dx = Math.cos(angle);
    dy = Math.sin(angle);
  } else {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
  }
  p.dashDir = { x: dx, y: dy };
  p.dashTimer = 9;
  p.dashCooldown = 48;
  p.invuln = 14;
  spawnParticles(p.x, p.y, '#38bdf8', 8);
}

function tryAttack() {
  const p = state.player;
  const w = state.weapon;
  if (p.attackCooldown > 0) return;

  p.attackCooldown = p.attackCooldownMax;
  p.swingTimer = 10;
  p.swingAngle = getAimAngle();
  state.facingAngle = p.swingAngle;

  const hasReach = w.enchants.some(e => e.key === 'reach');
  const effectiveRange = w.range * (hasReach ? 1.3 : 1.0);

  // 衝撃波エンチャント
  if (w.enchants.some(e => e.key === 'wave')) {
    state.projectiles.push({
      x: p.x + Math.cos(p.swingAngle) * 20,
      y: p.y + Math.sin(p.swingAngle) * 20,
      vx: Math.cos(p.swingAngle) * 6.5,
      vy: Math.sin(p.swingAngle) * 6.5,
      dmg: calcDamage(0.6),
      life: 40
    });
  }

  // 近接判定
  state.enemies.forEach((enemy) => {
    const dist = Math.hypot(enemy.x - p.x, enemy.y - p.y);
    if (dist <= effectiveRange + enemy.radius) {
      const angleToEnemy = Math.atan2(enemy.y - p.y, enemy.x - p.x);
      let diff = Math.abs(angleToEnemy - p.swingAngle);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff <= w.arc / 2) {
        const isCrit = Math.random() < p.critChance;
        let dmg = calcDamage(1.0);
        if (isCrit) dmg = Math.round(dmg * p.critMult);

        damageEnemy(enemy, dmg, isCrit);

        // ノックバック
        enemy.x += Math.cos(p.swingAngle) * 14;
        enemy.y += Math.sin(p.swingAngle) * 14;

        // 武器エンチャント効果
        if (w.enchants.some(e => e.key === 'poison')) enemy.poisonTimer = 180;
        if (w.enchants.some(e => e.key === 'frost')) enemy.frostTimer = 150;
      }
    }
  });
}

function calcDamage(mult = 1.0) {
  const p = state.player;
  const w = state.weapon;
  let totalAtk = (w.baseAtk + w.level * 5) * p.atkMult * mult;
  if (w.enchants.some(e => e.key === 'desperate') && p.hp <= p.maxHp * 0.5) {
    totalAtk *= 1.5;
  }
  return Math.max(1, Math.round(totalAtk));
}

function damageEnemy(enemy, dmg, isCrit = false) {
  enemy.hp -= dmg;
  enemy.hitFlash = 6;
  spawnParticles(enemy.x, enemy.y, isCrit ? '#facc15' : '#f87171', isCrit ? 10 : 5);
  if (enemy.hp <= 0) {
    killEnemy(enemy);
  }
}

function killEnemy(enemy) {
  const p = state.player;
  if (p.vamp > 0) {
    p.hp = Math.min(p.maxHp, p.hp + p.vamp);
  }
  const coinDrop = (enemy.isElite ? 22 : 8) + p.greed * 3;
  state.drops.push({ x: enemy.x - 8, y: enemy.y, type: 'coin', amount: coinDrop });

  if (enemy.isElite || Math.random() < 0.55 + p.greed * 0.1) {
    state.drops.push({ x: enemy.x + 8, y: enemy.y, type: 'mat', amount: enemy.isElite ? 3 : 1 });
  }
  updateHUD();
}

function getNearbyInteractable() {
  const p = state.player;
  for (const sm of state.slotMachines) {
    if (sm.usesLeft > 0 && Math.hypot(p.x - sm.x, p.y - sm.y) < 52) {
      return { type: 'slot', target: sm };
    }
  }
  if (state.stairs && state.stairs.unlocked && Math.hypot(p.x - state.stairs.x, p.y - state.stairs.y) < 52) {
    return { type: 'stairs', target: state.stairs };
  }
  return null;
}

function interactNearby() {
  if (state.paused || state.gameOver) return;
  const found = getNearbyInteractable();
  if (!found) return;

  if (found.type === 'slot') {
    openSlotModal(found.target);
  } else if (found.type === 'stairs') {
    state.floor += 1;
    generateFloor(state.floor);
    updateHUD();
  }
}

// --- スロットUI＆ロジック ---
function openSlotModal(sm) {
  state.paused = true;
  resetJoystick();
  state.activeSlotMachine = sm;
  state.heldReels = [false, false, false];
  state.hasSpunCurrent = false;

  document.getElementById('slot-modal-title').textContent = sm.cursed
    ? '😈 呪いのハイリスク・スロット台'
    : '🎰 運命のパッシブスロット台';
  document.getElementById('slot-modal-desc').textContent = sm.cursed
    ? `強力な効果か呪いが出る特別台（残り${sm.usesLeft}回）`
    : `パッシブ能力を獲得（残り${sm.usesLeft}回）`;

  for (let i = 0; i < 3; i++) {
    const el = document.getElementById(`reel-${i}`);
    el.innerHTML = '❓';
    el.classList.remove('held');
    const hBtn = document.querySelector(`.hold-btn[data-idx="${i}"]`);
    hBtn.disabled = true;
    hBtn.classList.remove('active');
  }

  document.getElementById('slot-result-text').textContent = 'スピンしてパッシブを抽選しよう！';
  const btnSpin = document.getElementById('btn-spin');
  btnSpin.textContent = `スピン！ (${sm.cost}🪙)`;
  btnSpin.disabled = state.player.coins < sm.cost;
  document.getElementById('btn-reroll').disabled = true;

  document.getElementById('slot-modal').classList.remove('hidden');
}

function spinPassiveSlot(isReroll = false) {
  const sm = state.activeSlotMachine;
  const p = state.player;
  const cost = isReroll ? 15 : sm.cost;
  if (p.coins < cost) return;

  p.coins -= cost;
  if (!isReroll) {
    sm.usesLeft -= 1;
    state.hasSpunCurrent = true;
  }

  const pool = sm.cursed ? [...SLOT_SYMBOLS, ...CURSED_SYMBOLS] : SLOT_SYMBOLS;

  for (let i = 0; i < 3; i++) {
    if (isReroll && state.heldReels[i]) continue;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    state.currentReelValues[i] = picked;
    const el = document.getElementById(`reel-${i}`);
    el.innerHTML = `${picked.icon}<small>${picked.name}</small>`;
  }

  const [r0, r1, r2] = state.currentReelValues;
  let resultMsg = '';

  if (r0.name === r1.name && r1.name === r2.name) {
    r1.apply(p);
    r1.apply(p);
    p.passives.push({ ...r1, name: `★超・${r1.name}`, desc: `${r1.desc}（効果2倍！）` });
    resultMsg = `🎉 3つ揃い大当たり！【${r1.name}】の効果を2倍で獲得！`;
  } else {
    r1.apply(p);
    p.passives.push({ ...r1 });
    resultMsg = `✨ 中央出目【${r1.name}】を獲得！（${r1.desc}）`;
    if (r0.name === r1.name || r1.name === r2.name || r0.name === r2.name) {
      p.coins += 10;
      resultMsg += ' ＋ 2つ揃いボーナス 10🪙！';
    }
  }

  document.getElementById('slot-result-text').textContent = resultMsg;
  updateHUD();
  renderPassiveList();

  document.querySelectorAll('.hold-btn').forEach((btn) => {
    btn.disabled = isReroll;
  });
  document.getElementById('btn-spin').disabled = true;
  document.getElementById('btn-reroll').disabled = isReroll || p.coins < 15;
}

document.querySelectorAll('.hold-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.idx);
    state.heldReels[idx] = !state.heldReels[idx];
    btn.classList.toggle('active', state.heldReels[idx]);
    document.getElementById(`reel-${idx}`).classList.toggle('held', state.heldReels[idx]);
  });
});

document.getElementById('btn-spin').addEventListener('click', () => spinPassiveSlot(false));
document.getElementById('btn-reroll').addEventListener('click', () => spinPassiveSlot(true));
document.getElementById('btn-close-slot').addEventListener('click', () => {
  document.getElementById('slot-modal').classList.add('hidden');
  state.paused = false;
});

// --- 鍛冶＆武器強化スロットUI ---
document.getElementById('btn-forge').addEventListener('click', () => {
  if (state.gameOver) return;
  state.paused = true;
  resetJoystick();
  refreshForgeUI();
  document.getElementById('forge-modal').classList.remove('hidden');
});

function refreshForgeUI() {
  const w = state.weapon;
  const p = state.player;
  document.getElementById('forge-weapon-name').textContent = `${w.name} +${w.level}`;
  document.getElementById('forge-weapon-atk').textContent = w.baseAtk + w.level * 5;
  document.getElementById('forge-next-atk').textContent = w.baseAtk + (w.level + 1) * 5;
  document.getElementById('forge-weapon-enchants').textContent =
    w.enchants.length > 0 ? w.enchants.map(e => `${e.icon}${e.name}`).join(' / ') : 'なし';

  document.getElementById('btn-upgrade-weapon').disabled = p.materials < 3;
  document.getElementById('btn-craft-new').disabled = p.materials < 6;
}

document.getElementById('btn-upgrade-weapon').addEventListener('click', () => {
  const p = state.player;
  const w = state.weapon;
  if (p.materials < 3) return;

  p.materials -= 3;
  w.level += 1;

  const rolled = [
    WEAPON_ENCHANTS[Math.floor(Math.random() * WEAPON_ENCHANTS.length)],
    WEAPON_ENCHANTS[Math.floor(Math.random() * WEAPON_ENCHANTS.length)],
    WEAPON_ENCHANTS[Math.floor(Math.random() * WEAPON_ENCHANTS.length)]
  ];

  rolled.forEach((enc, i) => {
    document.getElementById(`w-reel-${i}`).innerHTML = `${enc.icon}<small>${enc.name}</small>`;
  });

  const chosen = rolled[1];
  if (!w.enchants.some(e => e.key === chosen.key)) {
    w.enchants.push(chosen);
    document.getElementById('forge-result-text').textContent =
      `🔨 強化成功！新エンチャント【${chosen.name}】が付与された！（${chosen.desc}）`;
  } else {
    w.baseAtk += 3;
    document.getElementById('forge-result-text').textContent =
      `🔨 強化成功！【${chosen.name}】が重複したため基礎攻撃力がさらに +3 上昇！`;
  }

  updateHUD();
  refreshForgeUI();
});

document.getElementById('btn-craft-new').addEventListener('click', () => {
  const p = state.player;
  if (p.materials < 6) return;
  p.materials -= 6;

  const arch = WEAPON_ARCHETYPES[Math.floor(Math.random() * WEAPON_ARCHETYPES.length)];
  const initialEnchant = WEAPON_ENCHANTS[Math.floor(Math.random() * WEAPON_ENCHANTS.length)];

  state.weapon = {
    name: `精錬された${arch.name}`,
    level: 1,
    baseAtk: arch.baseAtk + state.floor * 2,
    range: arch.range,
    arc: arch.arc,
    enchants: [initialEnchant]
  };

  document.getElementById('forge-result-text').textContent =
    `✨ 新武器【${state.weapon.name}】（初期効果：${initialEnchant.name}）を作成！`;
  updateHUD();
  refreshForgeUI();
});

document.getElementById('btn-close-forge').addEventListener('click', () => {
  document.getElementById('forge-modal').classList.add('hidden');
  state.paused = false;
});

document.getElementById('btn-restart').addEventListener('click', () => {
  document.getElementById('end-modal').classList.add('hidden');
  initGame();
});

// --- HUD・UI更新 ---
function updateHUD() {
  const p = state.player;
  const w = state.weapon;
  document.getElementById('floor-num').textContent = state.floor;
  document.getElementById('hp-bar-fill').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
  document.getElementById('hp-text').textContent = `HP ${Math.ceil(p.hp)} / ${p.maxHp}`;
  document.getElementById('coin-num').textContent = p.coins;
  document.getElementById('mat-num').textContent = p.materials;
  document.getElementById('weapon-name').textContent = `${w.name} +${w.level}`;
  document.getElementById('weapon-atk').textContent = calcDamage(1.0);
}

function renderPassiveList() {
  const ul = document.getElementById('passive-list');
  ul.innerHTML = '';
  if (state.player.passives.length === 0) {
    ul.innerHTML = '<li class="empty-msg">スロット台でパッシブを獲得しよう</li>';
    return;
  }
  state.player.passives.forEach((pas) => {
    const li = document.createElement('li');
    if (pas.cursed) li.classList.add('cursed');
    li.innerHTML = `<strong>${pas.icon} ${pas.name}</strong><br><span style="color:#94a3b8">${pas.desc}</span>`;
    ul.appendChild(li);
  });
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 1 + Math.random() * 3;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      color,
      life: 18 + Math.random() * 10
    });
  }
}

// --- メインループ（更新・描画） ---
function update() {
  if (state.paused || state.gameOver) return;
  const p = state.player;

  if (p.attackCooldown > 0) p.attackCooldown--;
  if (p.swingTimer > 0) p.swingTimer--;
  if (p.dashCooldown > 0) p.dashCooldown--;
  if (p.invuln > 0) p.invuln--;

  // プレイヤー移動
  if (p.dashTimer > 0) {
    p.x += p.dashDir.x * 9.5;
    p.y += p.dashDir.y * 9.5;
    p.dashTimer--;
  } else {
    const { dx, dy } = getMoveInput();
    if (Math.hypot(dx, dy) > 0.05) {
      p.x += dx * p.speed;
      p.y += dy * p.speed;
      if (!state.mouse.active) {
        state.facingAngle = Math.atan2(dy, dx);
      }
    }
  }

  // 画面端制限
  p.x = Math.max(24, Math.min(canvas.width - 24, p.x));
  p.y = Math.max(24, Math.min(canvas.height - 24, p.y));

  // モバイル用「調べる」ボタンの表示切り替え
  const nearby = getNearbyInteractable();
  if (nearby) {
    mBtnInteract.classList.remove('hidden');
    mBtnInteract.textContent = nearby.type === 'slot' ? '🎰 スロットを回す' : '🪜 次の階へ';
  } else {
    mBtnInteract.classList.add('hidden');
  }

  // 弾丸更新
  state.projectiles.forEach((proj) => {
    proj.x += proj.vx;
    proj.y += proj.vy;
    proj.life--;
    state.enemies.forEach((enemy) => {
      if (Math.hypot(enemy.x - proj.x, enemy.y - proj.y) < enemy.radius + 8) {
        damageEnemy(enemy, proj.dmg, false);
        proj.life = 0;
      }
    });
  });
  state.projectiles = state.projectiles.filter(pr => pr.life > 0);

  // 敵AI更新
  state.enemies.forEach((enemy) => {
    if (enemy.hitFlash > 0) enemy.hitFlash--;
    if (enemy.poisonTimer > 0) {
      enemy.poisonTimer--;
      if (enemy.poisonTimer % 30 === 0) damageEnemy(enemy, 4 + state.floor, false);
    }
    if (enemy.frostTimer > 0) enemy.frostTimer--;

    const spd = enemy.speed * (enemy.frostTimer > 0 ? 0.5 : 1.0);
    const ang = Math.atan2(p.y - enemy.y, p.x - enemy.x);
    enemy.x += Math.cos(ang) * spd;
    enemy.y += Math.sin(ang) * spd;

    if (Math.hypot(p.x - enemy.x, p.y - enemy.y) < p.radius + enemy.radius && p.invuln <= 0) {
      const rawDmg = enemy.atk * p.dmgTakenMult * (1 - Math.min(0.6, p.dmgReduce));
      p.hp -= Math.max(1, rawDmg);
      p.invuln = 35;
      spawnParticles(p.x, p.y, '#ef4444', 10);
      updateHUD();

      if (p.hp <= 0) {
        state.gameOver = true;
        resetJoystick();
        document.getElementById('end-title').textContent = '💀 YOU DIED';
        document.getElementById('end-summary').textContent =
          `到達階層: FLOOR ${state.floor} ｜ 獲得パッシブ数: ${p.passives.length}個`;
        document.getElementById('end-modal').classList.remove('hidden');
      }
    }
  });

  state.enemies = state.enemies.filter(e => e.hp > 0);

  if (state.enemies.length === 0) {
    state.stairs.unlocked = true;
  }

  // ドロップ回収
  state.drops.forEach((d) => {
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist < 65) {
      const ang = Math.atan2(p.y - d.y, p.x - d.x);
      d.x += Math.cos(ang) * 4.5;
      d.y += Math.sin(ang) * 4.5;
    }
    if (dist < p.radius + 10) {
      if (d.type === 'coin') p.coins += d.amount;
      if (d.type === 'mat') p.materials += d.amount;
      d.collected = true;
      updateHUD();
    }
  });
  state.drops = state.drops.filter(d => !d.collected);

  // パーティクル更新
  state.particles.forEach((pt) => {
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.life--;
  });
  state.particles = state.particles.filter(pt => pt.life > 0);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // グリッド床
  ctx.strokeStyle = '#191d28';
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  // 階段描画
  const st = state.stairs;
  ctx.fillStyle = st.unlocked ? '#10b981' : '#334155';
  ctx.fillRect(st.x - 18, st.y - 18, 36, 36);
  ctx.fillStyle = '#fff';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(st.unlocked ? 'NEXT [E]' : 'LOCKED', st.x, st.y + 4);

  // スロット台描画
  state.slotMachines.forEach((sm) => {
    ctx.fillStyle = sm.usesLeft <= 0 ? '#475569' : (sm.cursed ? '#9333ea' : '#f59e0b');
    ctx.beginPath();
    ctx.roundRect(sm.x - 18, sm.y - 18, 36, 36, 6);
    ctx.fill();
    ctx.font = '20px sans-serif';
    ctx.fillText('🎰', sm.x, sm.y + 7);

    if (sm.usesLeft > 0 && Math.hypot(state.player.x - sm.x, state.player.y - sm.y) < 55) {
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('[E] スロットを回す', sm.x, sm.y - 25);
    }
  });

  // ドロップアイテム描画
  state.drops.forEach((d) => {
    ctx.font = '15px sans-serif';
    ctx.fillText(d.type === 'coin' ? '🪙' : '🪨', d.x, d.y + 5);
  });

  // 敵描画
  state.enemies.forEach((e) => {
    ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : (e.isElite ? '#f97316' : '#ef4444');
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fill();

    if (e.poisonTimer > 0) {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const barW = e.radius * 2;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 8, barW, 4);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 8, barW * (e.hp / e.maxHp), 4);
  });

  // プレイヤー描画
  const p = state.player;
  const aimAng = getAimAngle();

  // 向いている方向のインジケータ（モバイルでも狙いが分かりやすいように表示）
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(aimAng) * 16, p.y + Math.sin(aimAng) * 16);
  ctx.lineTo(p.x + Math.cos(aimAng) * 26, p.y + Math.sin(aimAng) * 26);
  ctx.stroke();

  ctx.fillStyle = p.invuln > 0 && p.invuln % 4 < 2 ? '#93c5fd' : '#38bdf8';
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.fill();

  // 斬撃エフェクト描画
  if (p.swingTimer > 0) {
    const w = state.weapon;
    const hasReach = w.enchants.some(e => e.key === 'reach');
    const r = w.range * (hasReach ? 1.3 : 1.0);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r - 8, p.swingAngle - w.arc / 2, p.swingAngle + w.arc / 2);
    ctx.stroke();
  }

  // 弾丸描画
  state.projectiles.forEach((pr) => {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // パーティクル描画
  state.particles.forEach((pt) => {
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x, pt.y, 4, 4);
  });
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

initGame();
loop();
