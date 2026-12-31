import { wantsGeulBattle, canResolveGeul, caveBookVisible, resetGeulAfterDefeat } from './drafts/matthewCombat.mjs';
import * as THREE from 'three';

// ============================================================
// 초기화
// ============================================================
const canvas = document.getElementById('game');
const uiMapTitle = document.getElementById('map-title');
const uiHint = document.getElementById('hint');
const uiWinScreen = document.getElementById('win-screen');
const uiDialogueBox = document.getElementById('dialogue-box');
const uiNpcName = uiDialogueBox.querySelector('.npc-name');
const uiDialogueText = uiDialogueBox.querySelector('.dialogue-text');
const uiContinueHint = uiDialogueBox.querySelector('.continue-hint');
const uiInteractPrompt = document.getElementById('interact-prompt');
const uiDuelOverlay = document.getElementById('duel-overlay');
const uiPlayerDice = document.getElementById('player-dice');
const uiEnemyDice = document.getElementById('enemy-dice');
const uiDuelResult = document.getElementById('duel-result');
const uiDuelBtn = document.getElementById('duel-btn');
const uiHealthFill = document.getElementById('health-fill');
const uiEnemyWarning = document.getElementById('enemy-warning');
const uiBookshelfPrompt = document.getElementById('bookshelf-prompt');
const uiAttackHint = document.getElementById('attack-hint');
const uiInvSlots = document.getElementById('inv-slots');
const uiGoldCount = document.getElementById('gold-count');
const uiBookshelfUI = document.getElementById('bookshelf-ui');
const uiShelfHeld = document.getElementById('shelf-held');
const uiShelfStored = document.getElementById('shelf-stored');
const uiBookshelfClose = document.getElementById('bookshelf-close');
const uiShopUI = document.getElementById('shop-ui');
const uiShopTitle = document.getElementById('shop-title');
const uiShopItems = document.getElementById('shop-items');
const uiShopSellItems = document.getElementById('shop-sell-items');
const uiShopClose = document.getElementById('shop-close');
const uiQuestLog = document.getElementById('quest-log');
const uiQuestPopup = document.getElementById('quest-popup');
const uiQuestPopupTitle = document.getElementById('quest-popup-title');
const uiQuestPopupDesc = document.getElementById('quest-popup-desc');
const uiQuestPopupReward = document.getElementById('quest-popup-reward');
const uiQuestAccept = document.getElementById('quest-accept');
const uiQuestDecline = document.getElementById('quest-decline');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const aspect = window.innerWidth / window.innerHeight;
const viewSize = 15;
const camera = new THREE.OrthographicCamera(
  -viewSize * aspect, viewSize * aspect, viewSize, -viewSize, 0.1, 1000
);
camera.position.set(20, 20, 20);
camera.lookAt(0, 0, 0);

const scene = new THREE.Scene();

// ============================================================
// 이모지 오버레이 레이어
// ============================================================
const overlayDiv = document.createElement('div');
overlayDiv.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:5;overflow:hidden;';
document.body.appendChild(overlayDiv);

const emojiLabels = []; // { mesh, el, emoji }

function createEmojiLabel(mesh, emoji, offsetY = 1.5) {
  const el = document.createElement('div');
  el.style.cssText = `
    position: absolute;
    font-size: 28px;
    pointer-events: none;
    text-shadow: 0 0 8px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.9);
    transform: translate(-50%, -50%);
    transition: transform 0.1s;
  `;
  el.textContent = emoji;
  overlayDiv.appendChild(el);
  emojiLabels.push({ mesh, el, offsetY });
  return el;
}

function updateEmojiLabels() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  for (const label of emojiLabels) {
    const pos = new THREE.Vector3();
    label.mesh.getWorldPosition(pos);
    pos.y += label.offsetY;

    const projected = pos.clone().project(camera);
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;

    // 화면 뒤에 있으면 숨김
    if (projected.z > 1) {
      label.el.style.display = 'none';
    } else {
      label.el.style.display = 'block';
      label.el.style.left = x + 'px';
      label.el.style.top = y + 'px';
      // 거리에 따라 크기 조절
      const dist = camera.position.distanceTo(pos);
      const scale = Math.max(0.5, Math.min(1.2, 15 / dist));
      label.el.style.transform = `translate(-50%, -50%) scale(${scale})`;
    }
  }
}

// ============================================================
// 프로시저럴 텍스처 생성
// ============================================================
function createCanvasTexture(width, height, drawFn) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

// 잔디 타일 텍스처
const grassTex = createCanvasTexture(64, 64, (ctx) => {
  ctx.fillStyle = '#3a5a2e';
  ctx.fillRect(0, 0, 64, 64);
  // 잔디 픽셀
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 64;
    const y = Math.random() * 64;
    ctx.fillStyle = Math.random() > 0.5 ? '#4a6a3e' : '#2a4a1e';
    ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
  }
});

// 길 텍스처
const pathTex = createCanvasTexture(64, 64, (ctx) => {
  ctx.fillStyle = '#5a4a3a';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? '#6a5a4a' : '#4a3a2a';
    ctx.fillRect(Math.floor(Math.random()*64), Math.floor(Math.random()*64), 3, 3);
  }
});

// 벽 텍스처
const wallTex = createCanvasTexture(64, 64, (ctx) => {
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, 0, 64, 64);
  // 벽돌 패턴
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 2;
  for (let y = 0; y < 64; y += 16) {
    const offset = (y % 32 === 0) ? 0 : 8;
    for (let x = offset; x < 64; x += 16) {
      ctx.strokeRect(x, y, 16, 16);
    }
  }
});

// 바닥 텍스처 (집)
const floorTex = createCanvasTexture(64, 64, (ctx) => {
  ctx.fillStyle = '#5a4a3a';
  ctx.fillRect(0, 0, 64, 64);
  // 나무 결 패턴
  for (let y = 0; y < 64; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#6a5a4a' : '#4a3a2a';
    ctx.fillRect(0, y, 64, 8);
  }
});

// 동굴 바닥
const caveFloorTex = createCanvasTexture(64, 64, (ctx) => {
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 50; i++) {
    ctx.fillStyle = `rgba(${30+Math.random()*20}, ${30+Math.random()*20}, ${50+Math.random()*20}, 0.5)`;
    ctx.fillRect(Math.floor(Math.random()*64), Math.floor(Math.random()*64), 2+Math.random()*3, 2+Math.random()*3);
  }
});

// ============================================================
// 색상
// ============================================================
const COLORS = {
  villageBg: new THREE.Color(0x2d3c28),
  caveBg: new THREE.Color(0x140f23),
  houseBg: new THREE.Color(0x3a2a1a),
  player: new THREE.Color(0xdcb464),
  portal: new THREE.Color(0x64c8ff),
  book: new THREE.Color(0xffd700),
  target: new THREE.Color(0xff6464),
  ink: new THREE.Color(0xa060ff),
  enemy: new THREE.Color(0x8800aa),
  gold: new THREE.Color(0xffd700),
  cafe: new THREE.Color(0xcc8844),
  bookshelf: new THREE.Color(0x654321),
  projectile: new THREE.Color(0x66ddff),
  melee: new THREE.Color(0xffaa44),
  npc: {
    hunter: new THREE.Color(0xcc4444),
    bookseller: new THREE.Color(0x44aa44),
    writer: new THREE.Color(0x8866cc),
    cafeOwner: new THREE.Color(0xcc8844),
    shopkeeper: new THREE.Color(0x88aacc),
  },
  building: {
    bookstore: 0x44aa44,
    cafe: 0xcc8844,
    general: 0x88aacc,
  }
};

// ============================================================
// 아이템 정의
// ============================================================
const ITEM_DEFS = {
  normal_book: { name: '일반 책', icon: '📕', type: 'book', damage: 10, magicDmg: 15, color: 0xcc4444, buyPrice: 20, sellPrice: 10 },
  magic_book: { name: '마법서', icon: '📗', type: 'book', damage: 15, magicDmg: 25, color: 0x44cc44, buyPrice: 50, sellPrice: 25 },
  legendary_book: { name: '전설의 책', icon: '📙', type: 'book', damage: 25, magicDmg: 40, color: 0xffd700, buyPrice: 999, sellPrice: 500 },
  ink_drop: { name: '빛나는 잉크', icon: '🫧', type: 'collectible', color: 0xa060ff, sellPrice: 5 },
  memory_piece: { name: '기억 조각', icon: '🧩', type: 'collectible', color: 0x8866cc, sellPrice: 10 },
  heal_scroll: { name: '치유 주문서', icon: '💚', type: 'consumable', heal: 30, color: 0x44ff44, buyPrice: 15, sellPrice: 7 },
  honey_bread: { name: '꿀벌빵', icon: '🍞', type: 'consumable', heal: 50, color: 0xddaa44, buyPrice: 25, sellPrice: 12 },
  ink_tea: { name: '잉크차', icon: '🍵', type: 'consumable', heal: 40, color: 0x6644aa, buyPrice: 20, sellPrice: 10 },
  page_pie: { name: '페이지 파이', icon: '🥧', type: 'consumable', heal: 60, color: 0xcc8844, buyPrice: 35, sellPrice: 18 },
};

// ============================================================
// NPC 정의
// ============================================================
const NPC_DEFS = {
  hunter: {
    name: '📖 책 사냥꾼',
    emoji: '📖',
    position: { village: [-4, 4], cave: null, house: null },
    color: COLORS.npc.hunter,
    dialogues: {
      intro: ['후후... 전설의 책을 찾고 있구나?', '그 책은 쉽게 주어지지 않아. 내 힘을 시험해봐.', '결투에서 이기면 힌트를 주지.'],
      win: ['크하하! 제법이군!', '힌트를 주마: 전설의 책은 동굴最深部에 있어.', '잉크 괴물을 물리치고 길을 열어라.'],
      lose: ['훗, 아직 부족하구나.', '다시 도전해보고 싶으면 언제든지 와.'],
      afterWin: ['이미 힌트는 줬다. 동굴 깊숙이 들어가봐.']
    }
  },
  bookseller: {
    name: '🏪 서점 주인',
    emoji: '🏪',
    position: { village: [4, -4], cave: null, house: null },
    color: COLORS.npc.bookseller,
    dialogues: {
      intro: ['어서오세요, 여행객!', '부흐링 마을 서점에 오신 걸 환영합니다.', '전설의 책이라고요? 흠...들어본 적 있어요. 그런 책이 있죠.'],
      afterWin: ['책 사냥꾼을 이기셨다고요? 대단하세요!', '집에서 책을 관리해보세요.']
    }
  },
  writer: {
    name: '✍️ 기억을 잃은 작가',
    emoji: '✍️',
    position: { village: [-3, -5], cave: null, house: null },
    color: COLORS.npc.writer,
    dialogues: {
      intro: ['나는... 나는 누구지?', '분명 중요한 책을 쓰고 있었는데...', '전설의 책... 그걸 찾으면 기억이 돌아올지도 몰라.'],
      afterWin: ['아! 당신이 그 책을 찾았군요!', '기억이... 조금씩 돌아오는 것 같아.', '고마워요, 여행객.']
    }
  },
  cafeOwner: {
    name: '☕ 카페 주인',
    emoji: '☕',
    position: { village: [2, 5], cave: null, house: null },
    color: COLORS.npc.cafeOwner,
    dialogues: {
      intro: ['환영합니다, 여행자!', '꿈꾸는 책들의 도시 카페입니다.', '꿀벌빵, 잉크차, 페이지 파이 준비됐어요!']
    }
  },
  shopkeeper: {
    name: '🏪 잡화점 주인',
    emoji: '🏪',
    position: { village: [6, 5], cave: null, house: null },
    color: COLORS.npc.shopkeeper,
    dialogues: {
      intro: ['어서오세요!', '잡화엔 무엇이든 있어요!', '필요한 거 있으면 말하세요.']
    }
  }
};

// ============================================================
// 상점 정의
// ============================================================
const SHOP_DEFS = {
  cafe: {
    title: '☕ 꿈꾸는 책들의 도시 카페',
    buyItems: [
      { itemId: 'honey_bread', price: 25 },
      { itemId: 'ink_tea', price: 20 },
      { itemId: 'page_pie', price: 35 },
    ]
  },
  bookstore: {
    title: '📚 서점 (책 거래)',
    buyItems: [
      { itemId: 'normal_book', price: 20 },
      { itemId: 'magic_book', price: 50 },
    ],
    rareChance: 0.1,
    rareItem: { itemId: 'legendary_book', price: 500 },
  },
  generalStore: {
    title: '🏪 잡화점',
    buyItems: [
      { itemId: 'heal_scroll', price: 15 },
      { itemId: 'honey_bread', price: 25 },
      { itemId: 'ink_tea', price: 20 },
    ]
  }
};

// ============================================================
// 게임 상태
// ============================================================
let currentMap = 'village';
let activeRoutePortals = [];
let routeTransitionLocked = false;
let gameWon = false;
let playerHP = 100;
// Brief protection prevents a respawn directly under an enemy from trapping the player.
let respawnProtectedUntil = 0;
let playerGold = 30;

let inventory = [];
// Matthew's quest item is separate from the sellable, capacity-limited inventory.
let matthewQuestPossessions = [];
let bookshelf = [];
const maxInventory = 6;

const npcStates = {};
for (const key of Object.keys(NPC_DEFS)) {
  npcStates[key] = { hasWonDuel: false, isTalking: false };
}

// 플레이어
const playerGeo = new THREE.BoxGeometry(0.8, 1.6, 0.8);
const playerMat = new THREE.MeshStandardMaterial({ color: COLORS.player });
const player = new THREE.Mesh(playerGeo, playerMat);
player.position.set(0, 0.8, 0);
scene.add(player);
// Preserve the original player mesh for movement, collision and combat.
// Replace only its appearance with a camera-facing walking sprite.
const walkTexture = new THREE.TextureLoader().load('./city_of_books_walk_8directions_atlas.png', () => {
  player.material.visible = false;
});
// The selected unmodified atlas contains all eight directional rows.
// While moving, use its rows directly: its opposite directions are already drawn.
let frontWalkReady = false;
const frontWalkTexture = new THREE.TextureLoader().load('./city_of_books_walk_front_atlas.png', () => { frontWalkReady = true; });
frontWalkTexture.colorSpace = THREE.SRGBColorSpace;
frontWalkTexture.magFilter = THREE.NearestFilter;
frontWalkTexture.minFilter = THREE.LinearFilter;
frontWalkTexture.repeat.set(1/4, 1/8);

// A separate, frame-aligned closed-eye image preserves the walking atlas.
let blinkReady = false;
const blinkTexture = new THREE.TextureLoader().load('./city_of_books_front_blink.png', () => { blinkReady = true; });
blinkTexture.colorSpace = THREE.SRGBColorSpace;
blinkTexture.magFilter = THREE.NearestFilter;
blinkTexture.minFilter = THREE.LinearFilter;
let nextBlink = performance.now() + 2500;
let blinkEnd = 0;
walkTexture.colorSpace = THREE.SRGBColorSpace;
walkTexture.magFilter = THREE.NearestFilter;
walkTexture.minFilter = THREE.LinearFilter;
walkTexture.repeat.set(1/4, 1/8);
const walkSprite = new THREE.Sprite(new THREE.SpriteMaterial({map:walkTexture, transparent:true, depthWrite:false}));
walkSprite.scale.set(2.1, 3.15, 1);
// Anchor the billboard at its bottom so idle scaling does not move its feet.
walkSprite.center.set(0.5, 0);
// The visible soles sit at about pixel 547 of a 576px frame.
walkSprite.position.y = 0.75 - 3.15 * (547 / 576 - 0.5);
walkSprite.center.y = 1 - 547 / 576;
player.add(walkSprite);
let walkDirection = 0;
let walkFrame = 0;
let walkFrameTime = 0;
function showWalkFrame(direction, frame) {
  const mirror = direction >= 5;
  const row = mirror ? 8-direction : direction;
  walkTexture.repeat.x = mirror ? -1/4 : 1/4;
  walkTexture.offset.x = (frame + (mirror ? 1 : 0))/4;
  walkTexture.offset.y = 1-(row+1)/8;
  // Source rows are ordered front, 4, right, 2, back, 10, left, 8.
  // Game directions increase from front toward screen-right: 0,1,2,3,4,5,6,7.
  // These rows already contain the opposite views, so do not mirror again.
  frontWalkTexture.repeat.x = 1 / 4;
  frontWalkTexture.offset.set(frame / 4, 1 - (direction + 1) / 8);
}
showWalkFrame(0, 0);
// Use the selected atlas for all walking directions; retain the prior atlas for idle.
function updatePlayerAppearance(now, moving) {
  if (moving) {
    if (!walkFrameTime) walkFrameTime = now;
    if (now - walkFrameTime >= 140) {
      walkFrame = (walkFrame + Math.floor((now - walkFrameTime) / 140)) % 4;
      walkFrameTime += Math.floor((now - walkFrameTime) / 140) * 140;
    }
    blinkEnd = 0;
  } else {
    walkFrame = 0;
    walkFrameTime = 0;
    if (walkDirection === 0 && blinkReady && now >= nextBlink) {
      blinkEnd = now + 140;
      nextBlink = now + 2500 + Math.random() * 2500;
    }
  }
  const blinking = !moving && walkDirection === 0 && blinkReady && now < blinkEnd;
  showWalkFrame(walkDirection, walkFrame);
  const map = blinking ? blinkTexture : (moving && frontWalkReady ? frontWalkTexture : walkTexture);
  if (walkSprite.material.map !== map) {
    walkSprite.material.map = map;
    walkSprite.material.needsUpdate = true;
  }
  // Scale about the visible sole, not the image centre.
  const breathe = moving ? 1 : 1 + 0.012 * Math.sin(now * 0.0025);
  walkSprite.scale.set(2.1, 3.15 * breathe, 1);
}



const targetMarkerGeo = new THREE.RingGeometry(0.2, 0.3, 16);
const targetMarkerMat = new THREE.MeshBasicMaterial({ color: COLORS.target, side: THREE.DoubleSide });
const targetMarker = new THREE.Mesh(targetMarkerGeo, targetMarkerMat);
targetMarker.rotation.x = -Math.PI / 2;
targetMarker.position.set(0, 0.05, 0);
targetMarker.visible = false;
scene.add(targetMarker);

let targetX = 0, targetZ = 0;
let isMoving = false;
const playerSpeed = 0.08;

// 포털
const portalGeo = new THREE.BoxGeometry(1.5, 3, 0.3);
const portalMat = new THREE.MeshStandardMaterial({ color: COLORS.portal, emissive: COLORS.portal, emissiveIntensity: 0.3 });
const villagePortal = new THREE.Mesh(portalGeo, portalMat);
const cavePortal = new THREE.Mesh(portalGeo, portalMat.clone());
const housePortal = new THREE.Mesh(portalGeo, portalMat.clone());

const bookGeo = new THREE.BoxGeometry(0.6, 0.8, 0.15);
const bookMat = new THREE.MeshStandardMaterial({ color: COLORS.book, emissive: COLORS.book, emissiveIntensity: 0.5 });
const legendaryBookObj = new THREE.Mesh(bookGeo, bookMat);

// NPC & 적 & 수집품 & 골드 & 투사체
const npcMeshes = {};
const enemyMeshes = [];
const itemMeshes = [];
const goldDrops = [];
const projectiles = [];
const meleeEffects = [];
let bookshelfFurniture = null;
let bookshelfBlocking = true;
const buildingMeshes = [];

let adventureTalking = false;

// 보스
let bossMesh = null;
let bossActive = false;
let matthewGeulVictory = () => {};
let matthewShouldCreateGeul = () => false;
let matthewBookIsPresent = () => true;
let matthewGeulPending = false;

// ============================================================
// 퀘스트 정의
// ============================================================
const MAIN_QUEST = {
  id: 'legendary_book',
  title: '📙 전설의 책을 찾아서',
  steps: [
    { id: 'talk_hunter', desc: '책 사냥꾼과 대화하고 결투에서 승리하기', check: () => npcStates.hunter.hasWonDuel },
    { id: 'enter_cave', desc: '속삭이는 동굴에 진입하기', check: () => questState.enteredCave },
    { id: 'push_bookshelf', desc: '동굴의 책장을 밀하여 길 열기', check: () => !bookshelfBlocking && currentMap === 'cave' },
    { id: 'collect_ink', desc: '빛나는 잉크 방울 3개 수집하기', check: () => (inventory.filter(s=>s.itemId==='ink_drop').reduce((a,s)=>a+s.count,0) + bookshelf.filter(s=>s.itemId==='ink_drop').reduce((a,s)=>a+s.count,0)) >= 3 },
    { id: 'defeat_boss', desc: '동굴의 잉크 보스 처치하기', check: () => questState.bossDefeated },
    { id: 'get_book', desc: '전설의 책 획득하기', check: () => inventory.some(s=>s.itemId==='legendary_book') || bookshelf.some(s=>s.itemId==='legendary_book') || gameWon },
  ],
  reward: '게임 클리어! + 200 골드',
  goldReward: 200,
};

let questState = {
  accepted: false,
  declined: false,
  enteredCave: false,
  bossDefeated: false,
  currentStep: 0,
  completed: false,
};

let pendingQuest = null; // 현재 팝업에 뜬 퀘스트

// ============================================================
// 조명
// ============================================================
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(10, 20, 10);
scene.add(dirLight);

// ============================================================
// 맵 빌더
// ============================================================
function createTileMesh(geo, tex) {
  const mat = new THREE.MeshStandardMaterial({ map: tex });
  return (x, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.1, z);
    scene.add(m);
    return m;
  };
}

function createWallMesh(geo, tex) {
  const mat = new THREE.MeshStandardMaterial({ map: tex });
  return (x, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.85, z);
    scene.add(m);
    return m;
  };
}

const tileGeo = new THREE.BoxGeometry(1, 0.2, 1);
const wallGeo = new THREE.BoxGeometry(1, 1.5, 1);
const bookshelfGeo = new THREE.BoxGeometry(2, 2.5, 0.6);

// Original concept assets: retain separate world-space ground, buildings and gameplay.
// Each textured building keeps its original invisible interaction/collision proxy.
const conceptLoader = new THREE.TextureLoader();
function conceptTexture(name) {
  const t = conceptLoader.load('./' + encodeURIComponent(name));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  return t;
}
const conceptGrass = conceptTexture('village_floor_1.png');
const conceptCave = conceptTexture('cave_floor_1.png');
const conceptHouses = {
  bookstore: conceptTexture('도서관_배경분리_시안.png'),
  cafe: conceptTexture('주민_집_배경분리_시안.png'),
  generalStore: conceptTexture('잡화점_배경분리_시안.png'),
  matthew: conceptTexture('매튜집_꽃밭_배경분리_시안.png'),
  playerHome: conceptTexture('주인공_집_배경분리_시안.png')
};
function placeConcept(x, z, texture, width, height) {
  // Upright billboards are grounded and depth-tested: they are not a fullscreen overlay.
  const material = new THREE.SpriteMaterial({map:texture, transparent:true, alphaTest:0.08, depthWrite:true});
  const sprite = new THREE.Sprite(material);
  sprite.center.set(0.5, 0.08);
  sprite.scale.set(width, height, 1);
  sprite.position.set(x, 0.22, z);
  sprite.userData.conceptArt = true;
  scene.add(sprite);
  return sprite;
}
const conceptTile = createTileMesh(tileGeo, conceptGrass);
const makeTile = createTileMesh(tileGeo, grassTex);
const makePath = createTileMesh(tileGeo, pathTex);
const makeWall = createWallMesh(wallGeo, wallTex);

function clearMap() {
  activeRoutePortals = [];
  emojiLabels.length = 0;
  overlayDiv.innerHTML = '';

  const toRemove = [];
  scene.traverse((child) => {
    if (child.isSprite && child.userData.villagerPortrait && child.material?.map) {
      child.material.map.dispose(); child.material.dispose();
    }
    if ((child.isMesh || child.userData.conceptArt) && child !== player && child !== targetMarker) toRemove.push(child);
  });
  toRemove.forEach((m) => {
    scene.remove(m);
    m.geometry?.dispose();
    if (Array.isArray(m.material)) m.material.forEach(mat => mat.dispose());
    else m.material?.dispose();
  });
  Object.keys(npcMeshes).forEach(k => delete npcMeshes[k]);
  enemyMeshes.length = 0;
  itemMeshes.length = 0;
  goldDrops.length = 0;
  projectiles.length = 0;
  meleeEffects.length = 0;
  buildingMeshes.length = 0; bossActive = false; bossMesh = null;
  bookshelfFurniture = null;
  bookshelfBlocking = true;

  // 플레이어 이모지 다시 추가

}

function createBuilding(x, z, w, h, color, label, emoji) {
  const geo = new THREE.BoxGeometry(w, h, 1);
  const mat = new THREE.MeshStandardMaterial({ color });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, h/2, z);
  mesh.userData = { type: 'building', label };
    scene.add(mesh);
    buildingMeshes.push(mesh);
    const art = conceptHouses[label];
    if (art) {
      mesh.material.visible = false; // preserve interaction/collision geometry
      placeConcept(x, z, art, 3.7, 3.7);
    } else if (emoji) createEmojiLabel(mesh, emoji, h/2 + 0.8);
}

// Provisional designs, deliberately independent of the NPC story and dialogue.
const VILLAGER_STYLE = {
  hunter:     {coat:'#6b6550', hair:'#49382d', hat:'#64583c', prop:'book'},
  bookseller: {coat:'#516d87', hair:'#51423a', hat:'#405974', prop:'book'},
  writer:     {coat:'#786c91', hair:'#584a42', hat:'#b6a4cc', prop:'quill'},
  cafeOwner:  {coat:'#be8273', hair:'#604439', hat:'#fff1d6', prop:'cup'},
  shopkeeper: {coat:'#a27150', hair:'#46372f', hat:'#d5a766', prop:'parcel'},
  matthew:    {coat:'#79a875', hair:'#75503b', hat:'#d1aa67', prop:'flower'},
};
function makeVillagerPortrait(key) {
  const st = VILLAGER_STYLE[key];
  const c = document.createElement('canvas'); c.width = 128; c.height = 192;
  const g = c.getContext('2d');
  const rect = (color,x,y,w,h) => {g.fillStyle=color; g.fillRect(x,y,w,h);};
  // Pixel-art shapes are distinct but share a scale and a grounded sole.
  rect('#493831',35,170,23,9); rect('#493831',70,170,23,9);
  rect('#554c49',38,150,20,21); rect('#554c49',70,150,20,21);
  rect(st.coat,27,102,74,53); rect(st.coat,17,106,12,37); rect(st.coat,99,106,12,37);
  rect('#f2c7a4',18,139,11,10); rect('#f2c7a4',99,139,11,10);
  rect(st.hair,30,49,68,58); rect('#f2c7a4',36,57,56,48);
  rect(st.hair,31,52,66,15); rect('#43332f',48,78,5,7); rect('#43332f',75,78,5,7);
  rect('#ce8b7f',47,93,7,3); rect('#ce8b7f',74,93,7,3);
  rect(st.hat,31,43,66,13); rect(st.hat,41,28,46,20); rect('#f1dfae',27,53,74,5);
  if(st.prop==='book'){rect('#e8d7ae',67,119,28,25);rect('#a95f54',64,116,27,24);rect('#f7e9ca',68,120,20,2)}
  if(st.prop==='quill'){rect('#f9efdb',71,115,4,28);rect('#e8dbe7',75,110,5,17);rect('#403b4e',61,137,17,5)}
  if(st.prop==='cup'){rect('#fff0d4',69,123,19,16);rect('#8e5a44',72,126,13,3);rect('#fff0d4',87,126,5,8)}
  if(st.prop==='parcel'){rect('#d9ac76',65,120,27,23);rect('#9e7250',77,120,3,23);rect('#9e7250',65,130,27,3)}
  if(st.prop==='flower'){rect('#4e8d55',77,119,4,27);rect('#f2b8bd',70,112,7,7);rect('#f2b8bd',79,112,7,7);rect('#edcf5c',76,115,5,5)}
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestFilter;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:t, transparent:true, depthWrite:false}));
  sprite.scale.set(1.35,2.05,1); sprite.position.y=.14; sprite.userData.villagerPortrait = true;
  return sprite;
}

function createNPC(key) {
  const def = NPC_DEFS[key];
  const pos = def.position[currentMap];
  if (!pos) return;
  const geo = new THREE.BoxGeometry(0.8, 1.6, 0.8);
  const mat = new THREE.MeshStandardMaterial({ color: def.color });
  const mesh = new THREE.Mesh(geo, mat);
  // Keep the original collider, location and npcKey; alter appearance only.
  mat.visible = false;
  const portrait = makeVillagerPortrait(key);
  mesh.add(portrait);
  mesh.position.set(pos[0], 0.8, pos[1]);
  mesh.userData = { npcKey: key };
  scene.add(mesh);
  npcMeshes[key] = mesh;
  createEmojiLabel(mesh, def.emoji, 1.5);
}

function createEnemy(x, z) {
  const geo = new THREE.SphereGeometry(0.5, 8, 8);
  const mat = new THREE.MeshStandardMaterial({ color: COLORS.enemy, emissive: COLORS.enemy, emissiveIntensity: 0.4 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, 0.6, z);
  mesh.userData = { type: 'enemy', hp: 3, maxHp: 3, speed: 0.02, lastAttack: 0, spawnX: x, spawnZ: z };
  scene.add(mesh);
  enemyMeshes.push(mesh);
  createEmojiLabel(mesh, '👾', 1);
}

function createItemDrop(x, z, itemId) {
  const def = ITEM_DEFS[itemId];
  const geo = new THREE.SphereGeometry(0.3, 8, 8);
  const mat = new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.5 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, 0.4, z);
  mesh.userData = { type: 'item', itemId, collected: false };
  scene.add(mesh);
  itemMeshes.push(mesh);
  createEmojiLabel(mesh, def.icon, 0.8);
}

function createGoldDrop(x, z, amount) {
  const geo = new THREE.SphereGeometry(0.2, 8, 8);
  const mat = new THREE.MeshStandardMaterial({ color: COLORS.gold, emissive: COLORS.gold, emissiveIntensity: 0.7 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, 0.3, z);
  mesh.userData = { type: 'gold', amount, collected: false };
  scene.add(mesh);
  goldDrops.push(mesh);
  createEmojiLabel(mesh, '💰', 0.6);
}

function createBookshelfFurniture(x, z) {
  const tex = createCanvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#654321';
    ctx.fillRect(0, 0, 64, 64);
    // 책장 선반
    for (let y = 0; y < 64; y += 16) {
      ctx.fillStyle = '#543210';
      ctx.fillRect(0, y, 64, 2);
    }
    // 책들
    const bookColors = ['#cc4444', '#44aa44', '#4444cc', '#ccaa44', '#aa44cc'];
    for (let y = 2; y < 64; y += 16) {
      let bx = 2;
      while (bx < 60) {
        const bw = 3 + Math.random() * 4;
        ctx.fillStyle = bookColors[Math.floor(Math.random() * bookColors.length)];
        ctx.fillRect(bx, y, bw, 12);
        bx += bw + 1;
      }
    }
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex });
  const mesh = new THREE.Mesh(bookshelfGeo, mat);
  mesh.position.set(x, 1.35, z);
  mesh.userData = { type: 'bookshelf_furniture' };
  scene.add(mesh);
  bookshelfFurniture = mesh;
  createEmojiLabel(mesh, '📚', 2);
}

function buildVillage() {
  clearMap();
  scene.background = COLORS.villageBg;

  // 타일 매핑 함수로 교체
  for (let x = -10; x < 10; x++)
    for (let z = -10; z < 10; z++) conceptTile(x, z);
  for (let x = -10; x < 10; x++) makePath(x, 0);

  // These legacy walls crossed the new garden approach. Keep their artwork,
  // but allow walking through this decorative village scenery. Cave walls remain solid.
  [[-5,-3],[-5,-2],[-5,-1]].forEach(([x,z]) => {
    const wall = makeWall(x, z);
    wall.userData.walkThrough = true;
  });

  createBuilding(4, -4, 2, 1.5, COLORS.building.bookstore, 'bookstore', '📚');
  createBuilding(2, 5, 2, 1.5, COLORS.building.cafe, 'cafe', '☕');
  createBuilding(6, 5, 2, 1.5, COLORS.building.general, 'generalStore', '🏪');

  villagePortal.position.set(8, 1.5, 0);
  scene.add(villagePortal);
  createEmojiLabel(villagePortal, '🕳️', 2);

  housePortal.position.set(-8, 1.5, 0);
    // Keep the entry trigger; the illustrated house supplies the visible door.
    housePortal.material.visible = false;
  scene.add(housePortal);
  createEmojiLabel(housePortal, '🏠', 2);

  addRoutePortal(0, -8, 'cave2', 0, 6, '동굴 2');

  createNPC('hunter');
  createNPC('bookseller');
  createNPC('writer');
  createNPC('cafeOwner');
  createNPC('shopkeeper');

  player.position.set(0, 0.8, 0);
  uiMapTitle.textContent = '부흐링 마을 (책들의 도시)';
  uiHint.textContent = '🖱️ 이동 | Space:공격 Click:마법 | ▶동굴 ◀집 | 건물:상점';
  uiAttackHint.style.display = 'block';
  uiEnemyWarning.style.display = 'none';
  uiBookshelfPrompt.style.display = 'none';
  updateQuestUI();
}
function buildCave() {   clearMap();
  scene.background = COLORS.caveBg;

  const caveTile = createTileMesh(tileGeo, conceptCave);
  for (let x = -10; x < 10; x++)
    for (let z = -10; z < 10; z++) caveTile(x, z);

  const caveWalls = [];
  for (let i = -10; i < 10; i++) caveWalls.push([i,-8],[i,8],[-8,i],[8,i]);
  // Leave a three-tile opening for the player collision box.
  for (let i = caveWalls.length - 1; i >= 0; i--) {
    const [x, z] = caveWalls[i];
    if (x === -8 && Math.abs(z) <= 1) caveWalls.splice(i, 1);
  }
  caveWalls.forEach(([x,z]) => makeWall(x, z));

  [[-4,-4],[-4,-3],[-4,-2],[0,3],[0,4],[0,5],[3,-5],[3,-4],[3,-3]]
    .forEach(([x,z]) => makeWall(x, z));

  cavePortal.position.set(-8, 1.5, 0);
  scene.add(cavePortal);
  createEmojiLabel(cavePortal, '🕳️', 2);

  addRoutePortal(6, -7, 'cave2', -6, 0, '동굴 2');

  createBookshelfFurniture(2, 0);
  bookshelfBlocking = true;

  createItemDrop(-3, -6, 'ink_drop');
  createItemDrop(-6, 5, 'memory_piece');
  createItemDrop(5, -6, 'ink_drop');
  createItemDrop(4, 6, 'magic_book');

  createEnemy(0, -5);
  createEnemy(5, 3);
  createEnemy(-2, 6);

  // 보스는 책장 밀기 후 등장
  // 보스 위치: 동굴 깊숙한 곳 (6, 5 근처)

  legendaryBookObj.position.set(6, 0.5, 5);
  scene.add(legendaryBookObj);
  createEmojiLabel(legendaryBookObj, '📙', 1.2);

  player.position.set(-6, 0.8, 0);
  uiMapTitle.textContent = '속삭이는 동굴 (부흐링 지하 미로)';
  uiHint.textContent = '🖱️ 이동 | Space:공격 Click:마법 | 아이템 수집!';
  uiAttackHint.style.display = 'block';
  uiEnemyWarning.style.display = 'none';
  uiBookshelfPrompt.style.display = 'none';

  // 퀘스트 상태 업데이트
  if (questState.accepted && !questState.enteredCave) {
    questState.enteredCave = true;
    checkQuestProgress();
  }
}

// A route is local to each map; paired exits lead back to the same doorway.
function addRoutePortal(x, z, destination, spawnX, spawnZ, label) {
  const portal = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3, 0.3), portalMat.clone());
  portal.position.set(x, 1.5, z);
  portal.userData.routePortal = true;
  scene.add(portal);
  createEmojiLabel(portal, '🚪', 2);
  activeRoutePortals.push({ portal, destination, spawnX, spawnZ, label });
}

// Route scenery is decorative: it never participates in collision or portal logic.
function addRouteScenery(id) {
  const box = (x, z, w, h, d, color, y = h / 2 + 0.21) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  const tile = (x, z, color) => box(x, z, 0.98, 0.025, 0.98, color, 0.213);
  if (id === 'seaside') {
    // Water and beach form the south shore; the central road stays clear.
    for (let x = -10; x < 10; x++) for (let z = 4; z < 10; z++) {
      tile(x, z, z >= 7 ? ((x + z) % 3 ? 0x4fabc0 : 0x75c9d2) : 0xe8d39b);
    }
    for (let x = -9; x <= 9; x += 3) box(x, 6.45, 1.4, 0.025, 0.08, 0xe2f7ed, 0.24);
    // Cottages, a pier, palms and boats make this a distinct coastal village.
    for (const [x,z,c] of [[-5,-5,0xf0d7b0],[0,-6,0xf4e6c8],[5,-5,0xd8c8a6]]) {
      box(x,z,2.1,1.7,1.7,c); box(x,z,2.4,0.3,2.0,0x9d6050,2.06);
      box(x,z+0.87,0.48,0.85,0.06,0x775444,0.64);
      box(x-0.65,z+0.88,0.38,0.38,0.06,0x78b3c3,1.3);
    }
    for (let z = 4; z <= 8; z++) box(6,z,1.2,0.12,0.9,0xa97a4c,0.3);
    for (const [x,z] of [[-7,4],[-3,5],[3,4]]) {
      box(x,z,0.22,1.6,0.22,0x8e7148,1.0);
      box(x,z,1.4,0.18,0.25,0x4d8b60,1.85);
      box(x,z,0.25,0.18,1.4,0x5c9d68,1.87);
    }
    box(-5,8,1.7,0.25,0.6,0x986a4c,0.38); box(-5,8,0.12,1.1,0.12,0xe6dfc4,0.9);
        // Decorative reading chair on the southern sand; no collision or interaction.
        const chairX = -2, chairZ = 5;
        const wood = 0x8a6047, cushion = 0xe8d8b5;
        box(chairX, chairZ, 0.9, 0.14, 0.8, wood, 0.65);
        box(chairX, chairZ, 0.74, 0.08, 0.64, cushion, 0.76);
        box(chairX, chairZ - 0.36, 0.9, 0.85, 0.12, wood, 1.05);
        for (const dx of [-0.34, 0.34]) for (const dz of [-0.28, 0.28]) {
            box(chairX + dx, chairZ + dz, 0.12, 0.45, 0.12, wood, 0.435);
        }
  } else {
    // Individual cave chambers: colored stone, mineral seams and crystals.
    const palette = id === 'cave2' ? [0x574d60,0x89719c] : id === 'cave3' ? [0x435765,0x5d9caa] : [0x5c5146,0xd5ac62];
    for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
      if ((x * x + z * z + x * z + 99) % 11 === 0) tile(x,z,palette[0]);
    }
    for (const [x,z] of [[-6,-6],[-5,5],[0,-5],[0,6],[5,-5],[6,5]]) {
      box(x,z,0.42,0.65,0.42,palette[1],0.55);
      box(x+0.32,z+0.2,0.24,0.4,0.24,palette[1],0.42);
    }
    for (const [x,z] of [[-7,-3],[-7,3],[7,-3],[7,3]]) box(x,z,0.6,0.18,0.6,0x776f68,0.31);
  }
}

function buildRouteArea(id) {
  clearMap();
  const seaside = id === 'seaside';
  scene.background = new THREE.Color(seaside ? 0x9dd9e8 : 0x303443);
  const tile = createTileMesh(tileGeo, seaside ? undefined : caveFloorTex);
  for (let x = -10; x < 10; x++) for (let z = -10; z < 10; z++) {
    if (seaside) makeTile(x, z); else tile(x, z);
  }
  if (seaside) {
    for (let x = -9; x <= 9; x++) makePath(x, 0);
    addRoutePortal(-8, 0, 'cave4', 6, 0, '동굴 4');
  } else {
    for (let i = -9; i <= 9; i++) {
      if (Math.abs(i) > 1) { makeWall(-8, i); makeWall(8, i); }
      if (Math.abs(i) > 1) { makeWall(i, -8); makeWall(i, 8); }
    }
    if (id === 'cave2') {
      addRoutePortal(-8, 0, 'cave', 6, -5, '동굴 1');
      addRoutePortal(0, 8, 'village', 0, -6, '기본 마을');
      addRoutePortal(8, 0, 'cave3', -6, 0, '동굴 3');
      for (let z = -6; z <= 5; z++) if (Math.abs(z + 3) > 1) makeWall(-2, z);
      for (let z = -5; z <= 6; z++) if (Math.abs(z - 3) > 1) makeWall(3, z);
    } else if (id === 'cave3') {
      addRoutePortal(-8, 0, 'cave2', 6, 0, '동굴 2');
      addRoutePortal(8, 0, 'cave4', -6, 0, '동굴 4');
      for (let z = -6; z <= 6; z++) if (Math.abs(z - 3) > 1) makeWall(-2, z);
      for (let z = -6; z <= 6; z++) if (Math.abs(z + 3) > 1) makeWall(3, z);
    } else {
      addRoutePortal(-8, 0, 'cave3', 6, 0, '동굴 3');
      addRoutePortal(8, 0, 'seaside', -6, 0, '바닷가 마을');
      for (let z = -6; z <= 6; z++) if (Math.abs(z + 3) > 1) makeWall(-2, z);
      for (let z = -6; z <= 6; z++) if (Math.abs(z - 3) > 1) makeWall(3, z);
    }
  }
  addRouteScenery(id);
  player.position.set(0, 0.8, 0);
  uiMapTitle.textContent = seaside ? '바닷가 마을' : `미로 동굴 ${id.slice(-1)}`;
  uiHint.textContent = '이동: 방향키 또는 클릭 | 문에 가까이 가면 이동';
  uiAttackHint.style.display = 'block';
  uiEnemyWarning.style.display = 'none';
  uiBookshelfPrompt.style.display = 'none';
  uiInteractPrompt.style.display = 'none';
}

function travelRoute(route) {
  routeTransitionLocked = true;
  isMoving = false;
  targetMarker.visible = false;
  currentMap = route.destination;
  if (currentMap === 'village') buildVillage();
  else if (currentMap === 'cave') buildCave();
  else buildRouteArea(currentMap);
  player.position.set(route.spawnX, 0.8, route.spawnZ);
}

function buildHouse() {
  clearMap();
  scene.background = COLORS.houseBg;

  for (let x = -6; x < 6; x++)
    for (let z = -6; z < 6; z++) createTileMesh(tileGeo, floorTex)(x, z);

  for (let i = -6; i < 6; i++) {
    makeWall(i, -6);
    makeWall(i, 6);
    makeWall(-6, i);
  }
  // 문
  scene.children.forEach(c => {
    if (c.geometry === wallGeo && c.position.x === -6 && Math.abs(c.position.z) <= 1) {
      scene.remove(c);
    }
  });

  createBookshelfFurniture(0, -4);

  const tableGeo = new THREE.BoxGeometry(2, 0.8, 1);
  const tableTex = createCanvasTexture(64, 32, (ctx) => {
    ctx.fillStyle = '#8B4513';
    ctx.fillRect(0, 0, 64, 32);
    for (let y = 0; y < 32; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? '#7B3503' : '#9B5523';
      ctx.fillRect(0, y, 64, 4);
    }
  });
  const tableMat = new THREE.MeshStandardMaterial({ map: tableTex });
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.position.set(3, 0.4, 2);
  scene.add(table);

  housePortal.material.visible = true; // Restore the interior exit marker.
    housePortal.position.set(-6, 1.5, 0);
  scene.add(housePortal);
  createEmojiLabel(housePortal, '🚪', 2);

  player.position.set(0, 0.8, 4);
  uiMapTitle.textContent = '🏠 내 집 (책장 관리)';
  uiHint.textContent = 'E 키로 책장 열기 | Space:공격 Click:마법';
  uiAttackHint.style.display = 'block';
  uiEnemyWarning.style.display = 'none';
  uiBookshelfPrompt.style.display = 'none';
}

// ============================================================
// UI (골드, 인벤토리, 상점, 책장)
// ============================================================
function updateHealthUI() { uiHealthFill.style.width = `${Math.max(0, playerHP)}%`; }
function updateGoldUI() { uiGoldCount.textContent = playerGold; }

// ============================================================
// 퀘스트 UI
// ============================================================
function updateQuestUI() {
  if (!questState.accepted || questState.completed) {
    uiQuestLog.innerHTML = questState.completed ? '<div class="quest-entry completed"><span class="q-title">✅ 전설의 책을 찾았다!</span></div>' : '<div style="color:#666;font-size:13px;">진행 중인 퀘스트 없음</div>';
    return;
  }
  let html = `<div class="quest-entry"><span class="q-title">${MAIN_QUEST.title}</span>`;
  for (let i = 0; i < MAIN_QUEST.steps.length; i++) {
    const step = MAIN_QUEST.steps[i];
    const done = step.check();
    const marker = done ? '✅' : (i === questState.currentStep ? '🔸' : '⬜');
    html += `<div class="q-step">${marker} ${step.desc}</div>`;
  }
  html += '</div>';
  uiQuestLog.innerHTML = html;
}

function showQuestPopup(quest) {
  pendingQuest = quest;
  uiQuestPopupTitle.textContent = quest.title;
  uiQuestPopupDesc.textContent = '전설의 책을 찾기 위한 여정. 책 사냥꾼과 결투하고, 동굴에서 보스를 물리쳐라!';
  uiQuestPopupReward.textContent = `보상: ${quest.reward}`;
  uiQuestPopup.style.display = 'block';
}

function acceptQuest() {
  if (!pendingQuest) return;
  questState.accepted = true;
  questState.currentStep = 0;
  pendingQuest = null;
  uiQuestPopup.style.display = 'none';
  updateQuestUI();
  uiHint.textContent = '📜 퀘스트 수락! 책 사냥꾼과 대화하세요.';
}

function declineQuest() {
  questState.declined = true;
  pendingQuest = null;
  uiQuestPopup.style.display = 'none';
  uiHint.textContent = '퀘스트를 거절했습니다.';
}

uiQuestAccept.addEventListener('click', acceptQuest);
uiQuestDecline.addEventListener('click', declineQuest);

function checkQuestProgress() {
  if (!questState.accepted || questState.completed) return;

  for (let i = 0; i < MAIN_QUEST.steps.length; i++) {
    if (MAIN_QUEST.steps[i].check()) {
      questState.currentStep = i + 1;
    } else {
      break;
    }
  }

  // 모든 단계 완료
  if (questState.currentStep >= MAIN_QUEST.steps.length) {
    questState.completed = true;
    playerGold += MAIN_QUEST.goldReward;
    updateGoldUI();
    gameWon = true;
  }

  updateQuestUI();
}

// ============================================================
// 보스 생성
// ============================================================
function createBoss(x, z, kind = 'ink') {
  if (bossActive || (kind === 'ink' && matthewShouldCreateGeul())) return;
  bossActive = true;

  const geo = new THREE.SphereGeometry(1.2, 12, 12);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xaa0044,
    emissive: 0xaa0044,
    emissiveIntensity: 0.6,
  });
  bossMesh = new THREE.Mesh(geo, mat);
  bossMesh.position.set(x, 1.2, z);
  bossMesh.userData = { type: 'boss', kind, hp: 20, maxHp: 20, speed: 0.03, lastAttack: 0, phase: 1, spawnX: x, spawnZ: z };
  scene.add(bossMesh);
  createEmojiLabel(bossMesh, kind === 'geul' ? '⚔️' : '🐉', 2);

  uiHint.textContent = kind === 'geul' ? '⚔️ 책을 지키는 그을과 대결!' : '🐉 잉크 보스가 나타났다!';
}

// Return living pursuers to their authored spawn points on player defeat.
// Preserve ordinary combat state; Geul retains its existing defeat reset. The three-second protection
// still applies while the player chooses a direction.
function resetPursuersAfterDefeat() {
  for (const enemy of enemyMeshes) {
    if (enemy.userData.hp > 0 && Number.isFinite(enemy.userData.spawnX) && Number.isFinite(enemy.userData.spawnZ)) {
      enemy.position.x = enemy.userData.spawnX;
      enemy.position.z = enemy.userData.spawnZ;
    }
  }
  if (bossActive && bossMesh && bossMesh.userData.hp > 0 && Number.isFinite(bossMesh.userData.spawnX) && Number.isFinite(bossMesh.userData.spawnZ)) {
    bossMesh.position.x = bossMesh.userData.spawnX;
    bossMesh.position.z = bossMesh.userData.spawnZ;
  }
}

function updateBoss() {
  if (!bossActive || !bossMesh || adventureTalking) return;
  if (bossMesh.userData.hp <= 0) return;

  const now = Date.now();
  const dx = player.position.x - bossMesh.position.x;
  const dz = player.position.z - bossMesh.position.z;
  const dist = Math.sqrt(dx*dx + dz*dz);

  // 추적 (위상 따라 다름)
  const speed = bossMesh.userData.phase === 2 ? bossMesh.userData.speed * 1.5 : bossMesh.userData.speed;
  if (dist > 0 && dist < 12) {
    bossMesh.position.x += (dx/dist) * speed;
    bossMesh.position.z += (dz/dist) * speed;
  }

  // 패턴: HP 50% 이하 시 2페이즈 (빨라짐)
  if (bossMesh.userData.hp <= 10 && bossMesh.userData.phase === 1) {
    bossMesh.userData.phase = 2;
    bossMesh.material.emissiveIntensity = 1.0;
    uiHint.textContent = '🐉 보스가 격노했다! (2페이즈)';
  }

  // 공격
  if (now >= respawnProtectedUntil && dist < 2 && now - bossMesh.userData.lastAttack > 1500) {
    playerHP -= 20;
    bossMesh.userData.lastAttack = now;
    updateHealthUI();
    if (playerHP <= 0) {
      resetGeulAfterDefeat(bossActive, bossMesh.userData);
      resetPursuersAfterDefeat();
      respawnProtectedUntil = now + 3000;
      playerHP = 50; updateHealthUI();
      player.position.set(-6, 0.8, 0);
      targetX = -6; targetZ = 0; isMoving = false; targetMarker.visible = false;
      uiHint.textContent = '💀 쓰러졌다... 동굴 입구에서 부활!';
      setTimeout(()=>{ uiHint.textContent = '🐉 보스와 전투 중!'; }, 3000);
    }
  }

  // 애니메이션
  bossMesh.position.y = 1.2 + Math.sin(now*0.003)*0.3;
  bossMesh.rotation.y += 0.01;
}

function defeatBoss() {
  if (!bossMesh || !bossActive || !Number.isFinite(bossMesh.userData.hp) || bossMesh.userData.hp > 0) return;
  if (canResolveGeul(bossActive, bossMesh.userData)) {
    scene.remove(bossMesh); removeEmojiForMesh(bossMesh); bossActive = false; bossMesh = null;
    matthewGeulPending = false; matthewGeulVictory(); return;
  }
  questState.bossDefeated = true;
  scene.remove(bossMesh);
  removeEmojiForMesh(bossMesh);
  bossActive = false;
  const defeatedBossPosition = {x: bossMesh.position.x, z: bossMesh.position.z};

  // 보상
  playerGold += 50;
  updateGoldUI();
  createGoldDrop(defeatedBossPosition.x, defeatedBossPosition.z, 30);
  if (matthewGeulPending && currentMap === 'cave') { matthewGeulPending = false; createBoss(-4,2,'geul'); }
  uiHint.textContent = '🐉 보스를 처치했다! +50G';

  checkQuestProgress();
}

function updateInventoryUI() {
  uiInvSlots.innerHTML = '';
  if (inventory.length === 0 && matthewQuestPossessions.length === 0) { uiInvSlots.innerHTML = '<div style="color:#666;font-size:13px;">빈 슬롯</div>'; return; }
  for (const slot of inventory) {
    const def = ITEM_DEFS[slot.itemId];
    const div = document.createElement('div');
    div.className = 'inv-slot';
    div.innerHTML = `<span class="icon">${def.icon}</span><span class="name">${def.name}</span><span class="count">x${slot.count}</span>`;
    uiInvSlots.appendChild(div);
  }
  for (const item of matthewQuestPossessions) {
    const div = document.createElement('div');
    div.className = 'inv-slot';
    div.textContent = item.icon + ' ' + item.name + ' (퀘스트)';
    uiInvSlots.appendChild(div);
  }
}

function addToInventory(itemId, count = 1) {
  const def = ITEM_DEFS[itemId];
  if (def.type === 'book') {
    if (inventory.find(s => s.itemId === itemId)) return false;
    if (inventory.length >= maxInventory) return false;
    inventory.push({ itemId, count: 1 });
  } else {
    const existing = inventory.find(s => s.itemId === itemId);
    if (existing) { existing.count += count; }
    else {
      if (inventory.length >= maxInventory) return false;
      inventory.push({ itemId, count });
    }
  }
  updateInventoryUI();
  return true;
}

function removeFromInventory(itemId, count = 1) {
  const idx = inventory.findIndex(s => s.itemId === itemId);
  if (idx === -1) return false;
  inventory[idx].count -= count;
  if (inventory[idx].count <= 0) inventory.splice(idx, 1);
  updateInventoryUI();
  return true;
}

function getBestBook() {
  const books = inventory.filter(s => ITEM_DEFS[s.itemId].type === 'book');
  if (books.length === 0) return null;
  return books.reduce((b, s) => ITEM_DEFS[s.itemId].magicDmg > ITEM_DEFS[b.itemId].magicDmg ? s : b);
}

function updateBookshelfUI() {
  uiShelfHeld.innerHTML = '';
  uiShelfStored.innerHTML = '';
  const books = inventory.filter(s => ITEM_DEFS[s.itemId].type === 'book');
  uiShelfHeld.innerHTML = books.length === 0 ? '<div style="color:#666;font-size:13px;">책이 없습니다</div>' :
    books.map(s => `<div class="shelf-item"><span>${ITEM_DEFS[s.itemId].icon} ${ITEM_DEFS[s.itemId].name}</span><button onclick="window._shelfStore('${s.itemId}')">꽂기</button></div>`).join('');
  uiShelfStored.innerHTML = bookshelf.length === 0 ? '<div style="color:#666;font-size:13px;">빈 책장</div>' :
    bookshelf.map(s => `<div class="shelf-item"><span>${ITEM_DEFS[s.itemId].icon} ${ITEM_DEFS[s.itemId].name} x${s.count}</span><button onclick="window._shelfTake('${s.itemId}')">꺼내기</button></div>`).join('');
}

window._shelfStore = function(id) { if (removeFromInventory(id,1)) { const e=bookshelf.find(s=>s.itemId===id); if(e) e.count++; else bookshelf.push({itemId:id,count:1}); updateBookshelfUI(); updateInventoryUI(); }};
window._shelfTake = function(id) { if (inventory.length>=maxInventory) { uiHint.textContent='🎒 인벤토리 가득!'; return; } const i=bookshelf.findIndex(s=>s.itemId===id); if(i===-1) return; bookshelf[i].count--; if(bookshelf[i].count<=0) bookshelf.splice(i,1); addToInventory(id,1); updateBookshelfUI(); updateInventoryUI(); };
uiBookshelfClose.addEventListener('click', closeBookshelfUI);

// ============================================================
// 상점
// ============================================================
let currentShop = null;
let isShopOpen = false;

function openShop(key) {
  const shop = SHOP_DEFS[key];
  if (!shop) return;
  currentShop = key;
  isShopOpen = true;
  uiShopTitle.textContent = shop.title;
  renderShopBuy();
  renderShopSell();
  uiShopUI.style.display = 'block';
}

function renderShopBuy() {
  const shop = SHOP_DEFS[currentShop];
  let html = '';
  for (const item of shop.buyItems) {
    const def = ITEM_DEFS[item.itemId];
    const canBuy = playerGold >= item.price;
    html += `<div class="shop-item"><span>${def.icon} ${def.name}</span><span class="price">💰 ${item.price}</span><button ${canBuy?'':'disabled'} onclick="window._shopBuy('${item.itemId}',${item.price})">구매</button></div>`;
  }
  if (shop.rareItem && Math.random() < shop.rareChance) {
    const r = ITEM_DEFS[shop.rareItem.itemId];
    html += `<div class="shop-item" style="border:1px solid #ffd700"><span>⭐ ${r.icon} ${r.name}</span><span class="price">💰 ${shop.rareItem.price}</span><button ${playerGold>=shop.rareItem.price?'':'disabled'} onclick="window._shopBuy('${shop.rareItem.itemId}',${shop.rareItem.price})">구매</button></div>`;
  }
  uiShopItems.innerHTML = html;
}

function renderShopSell() {
  if (inventory.length === 0) { uiShopSellItems.innerHTML = '<div style="color:#666;font-size:13px;">판매할 아이템 없음</div>'; return; }
  uiShopSellItems.innerHTML = inventory.map(s => {
    const def = ITEM_DEFS[s.itemId];
    const p = def.sellPrice || 1;
    return `<div class="shop-item"><span>${def.icon} ${def.name} x${s.count}</span><span class="price">+💰 ${p}</span><button onclick="window._shopSell('${s.itemId}')">판매</button></div>`;
  }).join('');
}

window._shopBuy = function(id, price) {
  if (playerGold < price) return;
  if (inventory.length >= maxInventory && !inventory.find(s=>s.itemId===id)) { uiHint.textContent='🎒 인벤토리 가득!'; return; }
  playerGold -= price;
  addToInventory(id, 1);
  updateGoldUI(); renderShopBuy(); renderShopSell();
  uiHint.textContent = `${ITEM_DEFS[id].icon} ${ITEM_DEFS[id].name} 구매!`;
};

window._shopSell = function(id) {
  const def = ITEM_DEFS[id];
  const p = def.sellPrice || 1;
  if (removeFromInventory(id, 1)) { playerGold += p; updateGoldUI(); renderShopBuy(); renderShopSell(); uiHint.textContent = `${def.icon} ${def.name} 판매! +💰${p}`; }
};

function closeShop() { isShopOpen = false; currentShop = null; uiShopUI.style.display = 'none'; }
uiShopClose.addEventListener('click', closeShop);

// ============================================================
// 카메라
// ============================================================
function updateCamera() {
  const camOffset = new THREE.Vector3(20, 20, 20);
  const target = player.position.clone().add(camOffset);
  camera.position.lerp(target, 0.1);
  camera.lookAt(player.position);
}

// ============================================================
// 충돌
// ============================================================
function getCollidables() {
  const collidables = [];
  scene.traverse((child) => {
    if (child.isMesh && child !== player && child !== targetMarker) {
      const isWall = child.geometry === wallGeo && !child.userData.walkThrough;
      const isPortal = child === villagePortal || child === cavePortal || child === housePortal;
      const isNPC = Object.values(npcMeshes).includes(child);
      const isBS = child === bookshelfFurniture && bookshelfBlocking;
      const isBld = child.userData?.type === 'building';
      if (isWall || isBS || isBld) collidables.push(child);
      // A villager's visual sprite is wider than the original invisible collider.
      if (isNPC) collidables.push({isVillagerCollider:true, mesh:child});
    }
  });
  return collidables;
}

// Village tiles span -10.5..9.5; keep the player center inside with a margin.
// Portals at x = +/-8 remain reachable without opening the outer boundary.
function outsideVillage(x, z) {
    return currentMap === 'village' && (x < -10.1 || x > 9.1 || z < -10.1 || z > 9.1);
}
function checkCollision(x, z) {
    if (outsideVillage(x, z)) return true;
  const pb = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, player.position.y, z), new THREE.Vector3(0.8, 1.6, 0.8));
  for (const obj of getCollidables()) {
    const bounds = obj.isVillagerCollider
      ? new THREE.Box3().setFromCenterAndSize(obj.mesh.position, new THREE.Vector3(0.8,1.6,0.8))
      : new THREE.Box3().setFromObject(obj);
    if (pb.intersectsBox(bounds)) return true;
  }
  return false;
}

// ============================================================
// NPC & 건물 근접
// ============================================================
let nearNpcKey = null;
let nearBuilding = null;
function checkNearNPC() { nearNpcKey = null; for (const [k,m] of Object.entries(npcMeshes)) if (player.position.distanceTo(m.position)<2) { nearNpcKey=k; return; } }
function checkNearBuilding() { nearBuilding = null; for (const b of buildingMeshes) if (player.position.distanceTo(b.position)<2) { nearBuilding=b.userData.label; return; } }

let nearBookshelfFurniture = false;
function checkNearBookshelfFurniture() { nearBookshelfFurniture = false; if (bookshelfFurniture && currentMap==='house' && player.position.distanceTo(bookshelfFurniture.position)<2.5) nearBookshelfFurniture=true; }

// ============================================================
// 대화 & 결투
// ============================================================
let dialogueQueue = [];
let dialogueLineIndex = 0;
let isDialogueActive = false;
let typingTimer = null;
let isTyping = false;

function getDialogueLines(key) {
  const def = NPC_DEFS[key];
  if (key==='hunter' && npcStates.hunter.hasWonDuel) return def.dialogues.afterWin;
  if ((key==='bookseller'||key==='writer') && npcStates.hunter.hasWonDuel) return def.dialogues.afterWin;
  return def.dialogues.intro;
}

function startDialogue(key) {
  if (isDialogueActive || isBookshelfOpen || isShopOpen) return;
  isDialogueActive = true;
  npcStates[key].isTalking = true;
  dialogueQueue = getDialogueLines(key);
  dialogueLineIndex = 0;
  showCurrentDialogueLine(key);
  uiDialogueBox.style.display = 'block';
  uiInteractPrompt.style.display = 'none';
}

function showCurrentDialogueLine(key) {
  if (dialogueLineIndex >= dialogueQueue.length) { endDialogue(key); return; }
  const def = NPC_DEFS[key];
  uiNpcName.textContent = def.name;
  const text = dialogueQueue[dialogueLineIndex];
  let ci = 0;
  uiDialogueText.innerHTML = '';
  isTyping = true;
  uiContinueHint.textContent = '';
  if (typingTimer) clearInterval(typingTimer);
  typingTimer = setInterval(() => {
    if (ci < text.length) { uiDialogueText.innerHTML = text.substring(0,ci+1)+'<span class="cursor">▌</span>'; ci++; }
    else { clearInterval(typingTimer); isTyping = false; uiContinueHint.textContent = dialogueLineIndex<dialogueQueue.length-1?'E 키: 다음':'E 키: 닫기'; }
  }, 40);
}

function advanceDialogue(key) {
  if (isTyping) { clearInterval(typingTimer); isTyping=false; uiDialogueText.innerHTML=dialogueQueue[dialogueLineIndex]; uiContinueHint.textContent=dialogueLineIndex<dialogueQueue.length-1?'E 키: 다음':'E 키: 닫기'; return; }
  if (dialogueLineIndex < dialogueQueue.length-1) { dialogueLineIndex++; showCurrentDialogueLine(key); }
  else endDialogue(key);
}

function endDialogue(key) {
  isDialogueActive = false;
  npcStates[key].isTalking = false;
  uiDialogueBox.style.display = 'none';
  if (typingTimer) clearInterval(typingTimer);
  if (key==='hunter' && !npcStates.hunter.hasWonDuel) startDuel();
  // 퀘스트 제안: 결투 승리 후
  if (key==='hunter' && npcStates.hunter.hasWonDuel && !questState.accepted && !questState.declined) {
    setTimeout(() => showQuestPopup(MAIN_QUEST), 1000);
  }
}

let duelActive = false;
function startDuel() {
  duelActive = true;
  uiDuelOverlay.style.display = 'flex';
  uiPlayerDice.textContent = '?'; uiEnemyDice.textContent = '?';
  uiDuelResult.textContent = ''; uiDuelResult.className = '';
  uiDuelBtn.disabled = false; uiDuelBtn.textContent = '주사위 굴리기!';
}

function rollDuelDice() {
  uiDuelBtn.disabled = true;
  uiPlayerDice.textContent = '...'; uiEnemyDice.textContent = '...';
  uiDuelResult.textContent = '';
  let rc = 0;
  const ri = setInterval(() => {
    uiPlayerDice.textContent = Math.floor(Math.random()*6)+1;
    uiEnemyDice.textContent = Math.floor(Math.random()*6)+1;
    uiPlayerDice.classList.add('rolling'); uiEnemyDice.classList.add('rolling');
    rc++;
    if (rc >= 15) {
      clearInterval(ri);
      uiPlayerDice.classList.remove('rolling'); uiEnemyDice.classList.remove('rolling');
      const pr = Math.floor(Math.random()*6)+1;
      const er = Math.floor(Math.random()*6)+1;
      uiPlayerDice.textContent = pr; uiEnemyDice.textContent = er;
      if (pr>er) { uiDuelResult.textContent='승리! 🎉'; uiDuelResult.className='win'; npcStates.hunter.hasWonDuel=true; }
      else if (pr<er) { uiDuelResult.textContent='패배... 💀'; uiDuelResult.className='lose'; }
      else { uiDuelResult.textContent='무승부! 다시!'; uiDuelResult.className=''; }
      uiDuelBtn.disabled = false;
      uiDuelBtn.textContent = (pr<er) ? '다시 도전!' : '닫기';
    }
  }, 80);
}

function closeDuel() {
  duelActive = false;
  uiDuelOverlay.style.display = 'none';
  const lines = npcStates.hunter.hasWonDuel ? NPC_DEFS.hunter.dialogues.win : NPC_DEFS.hunter.dialogues.lose;
  dialogueQueue = lines; dialogueLineIndex = 0;
  isDialogueActive = true; npcStates.hunter.isTalking = true;
  uiDialogueBox.style.display = 'block';
  showCurrentDialogueLine('hunter');
}

uiDuelBtn.addEventListener('click', () => { if (npcStates.hunter.hasWonDuel || uiDuelBtn.textContent==='닫기') closeDuel(); else rollDuelDice(); });

// ============================================================
// 책장 UI
// ============================================================
let isBookshelfOpen = false;
function openBookshelfUI() { if (!nearBookshelfFurniture) return; isBookshelfOpen=true; updateBookshelfUI(); uiBookshelfUI.style.display='block'; }
function closeBookshelfUI() { isBookshelfOpen=false; uiBookshelfUI.style.display='none'; }

// ============================================================
// 전투
// ============================================================
function meleeAttack() {
  if (adventureTalking) return;
  const book = getBestBook();
  const dmg = book ? ITEM_DEFS[book.itemId].damage : 5;
  const geo = new THREE.RingGeometry(0.5, 1.2, 16);
  const mat = new THREE.MeshBasicMaterial({ color: COLORS.melee, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(player.position);
  mesh.position.y = 0.8;
  mesh.rotation.x = -Math.PI/2;
  mesh.userData = { life: 15 };
  scene.add(mesh);
  meleeEffects.push(mesh);

  // 적 데미지
  for (const e of enemyMeshes) {
    if (e.userData.hp<=0) continue;
    if (player.position.distanceTo(e.position)<2) {
      e.userData.hp -= dmg;
      if (e.userData.hp<=0) { dropEnemyLoot(e); scene.remove(e); removeEmojiForMesh(e); }
    }
  }
  // 보스 데미지
  if (bossActive && bossMesh && bossMesh.userData.hp > 0) {
    if (player.position.distanceTo(bossMesh.position) < 2.5) {
      bossMesh.userData.hp -= dmg;
      if (bossMesh.userData.hp <= 0) defeatBoss();
    }
  }
}

function shootProjectile() {
  if (adventureTalking || isDialogueActive||duelActive||isBookshelfOpen||isShopOpen) return;
  const book = getBestBook();
  const dmg = book ? ITEM_DEFS[book.itemId].magicDmg : 5;
  const dx = targetX-player.position.x;
  const dz = targetZ-player.position.z;
  const dist = Math.sqrt(dx*dx+dz*dz);
  if (dist<0.5) return;
  const dir = new THREE.Vector3(dx/dist,0,dz/dist);
  const geo = new THREE.SphereGeometry(0.2,8,8);
  const mat = new THREE.MeshBasicMaterial({ color: COLORS.projectile, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(player.position);
  mesh.position.y = 1;
  mesh.userData = { dir, speed: 0.2, damage: dmg, life: 60 };
  scene.add(mesh);
  projectiles.push(mesh);
}

function updateProjectiles() {
  if (adventureTalking) return;
  for (let i=projectiles.length-1; i>=0; i--) {
    const p = projectiles[i];
    p.position.x += p.userData.dir.x * p.userData.speed;
    p.position.z += p.userData.dir.z * p.userData.speed;
    p.userData.life--;
    let hit = false;
    for (const e of enemyMeshes) {
      if (e.userData.hp<=0) continue;
      if (p.position.distanceTo(e.position)<1) {
        e.userData.hp -= p.userData.damage;
        hit = true;
        if (e.userData.hp<=0) { dropEnemyLoot(e); scene.remove(e); removeEmojiForMesh(e); }
        break;
      }
    }
    // 보스 명중 체크
    if (!hit && bossActive && bossMesh && bossMesh.userData.hp > 0) {
      if (p.position.distanceTo(bossMesh.position) < 1.5) {
        bossMesh.userData.hp -= p.userData.damage;
        hit = true;
        if (bossMesh.userData.hp <= 0) defeatBoss();
      }
    }
    if (hit || p.userData.life<=0) { scene.remove(p); projectiles.splice(i,1); }
  }
}

function updateMeleeEffects() {
  for (let i=meleeEffects.length-1; i>=0; i--) {
    const m = meleeEffects[i];
    m.userData.life--;
    m.material.opacity = m.userData.life/15;
    m.scale.multiplyScalar(1.05);
    if (m.userData.life<=0) { scene.remove(m); meleeEffects.splice(i,1); }
  }
}

function dropEnemyLoot(enemy) {
  const goldAmount = Math.floor(Math.random()*10)+5;
  createGoldDrop(enemy.position.x, enemy.position.z, goldAmount);
  const drops = ['ink_drop','memory_piece','heal_scroll'];
  createItemDrop(enemy.position.x+(Math.random()-0.5)*2, enemy.position.z+(Math.random()-0.5)*2, drops[Math.floor(Math.random()*drops.length)]);
}

function removeEmojiForMesh(mesh) {
  const idx = emojiLabels.findIndex(l => l.mesh === mesh);
  if (idx !== -1) {
    const label = emojiLabels[idx];
    label.el.remove();
    emojiLabels.splice(idx, 1);
  }
}

// ============================================================
// 적 AI
// ============================================================
function updateEnemies() {
  if (adventureTalking) return;
  const now = Date.now();
  let nearestDist = Infinity;
  for (const e of enemyMeshes) {
    if (e.userData.hp<=0) continue;
    const dx = player.position.x-e.position.x;
    const dz = player.position.z-e.position.z;
    const dist = Math.sqrt(dx*dx+dz*dz);
    if (dist<nearestDist) nearestDist=dist;
    if (dist>0 && dist<8) { e.position.x+=(dx/dist)*e.userData.speed; e.position.z+=(dz/dist)*e.userData.speed; }
    if (now >= respawnProtectedUntil && dist<1 && now-e.userData.lastAttack>2000) {
      playerHP -= 15;
      e.userData.lastAttack = now;
      updateHealthUI();
      if (playerHP<=0) {
        resetGeulAfterDefeat(bossActive, bossMesh?.userData);
        resetPursuersAfterDefeat();
        respawnProtectedUntil = now + 3000;
        playerHP=50; updateHealthUI();
        player.position.set(-6,0.8,0); targetX=-6; targetZ=0; isMoving=false; targetMarker.visible=false;
        uiHint.textContent='💀 쓰러졌다... 동굴 입구에서 부활!';
        setTimeout(()=>{uiHint.textContent='🖱️ 이동 | Space:공격 Click:마법';},3000);
      }
    }
    e.position.y = 0.6+Math.sin(now*0.005+e.position.x*2)*0.15;
  }
  uiEnemyWarning.style.display = (nearestDist<3&&currentMap==='cave') ? 'block' : 'none';
}

// ============================================================
// 수집
// ============================================================
function checkItemCollection() {
  for (const item of itemMeshes) {
    if (item.userData.collected) continue;
    if (player.position.distanceTo(item.position)<1.2) {
      const itemId = item.userData.itemId;
      const def = ITEM_DEFS[itemId];
      if (def.type==='consumable'&&def.heal) {
        playerHP=Math.min(100,playerHP+def.heal); updateHealthUI();
        uiHint.textContent=`${def.icon} ${def.name} 사용! HP +${def.heal}`;
      } else if (def.type==='book') {
        if (!addToInventory(itemId)) { uiHint.textContent='🎒 인벤토리 가득!'; return; }
        uiHint.textContent=`${def.icon} ${def.name} 획득!`;
      } else {
        if (!addToInventory(itemId)) { uiHint.textContent='🎒 인벤토리 가득!'; return; }
        uiHint.textContent=`${def.icon} ${def.name} 획득!`;
      }
      item.userData.collected = true;
      scene.remove(item);
      removeEmojiForMesh(item);
      updateInventoryUI();
      if (itemId==='legendary_book') gameWon=true;
    }
  }
  for (const g of goldDrops) {
    if (g.userData.collected) continue;
    if (player.position.distanceTo(g.position)<1.2) {
      playerGold += g.userData.amount;
      g.userData.collected = true;
      scene.remove(g);
      removeEmojiForMesh(g);
      updateGoldUI();
      uiHint.textContent=`💰 ${g.userData.amount} 골드 획득!`;
    }
  }
}

// ============================================================
// 책장 밀기
// ============================================================
function pushBookshelf() {
  if (currentMap!=='cave'||!bookshelfFurniture||!bookshelfBlocking) return;
  if (player.position.distanceTo(bookshelfFurniture.position)>=2) return;
  bookshelfBlocking=false;
  bookshelfFurniture.position.x+=3;
  uiHint.textContent='📚 책장을 밀었다! 길이 열렸다!';

  // 퀘스트 체크
  if (questState.accepted) checkQuestProgress();

  // 보스 등장
  setTimeout(() => {
    if (currentMap === 'cave' && questState.accepted) {
      createBoss(6, 4);
    }
  }, 1500);

  setTimeout(()=>{uiHint.textContent='🖱️ 이동 | Space:공격 Click:마법';},3000);
}

// ============================================================
// 이벤트
// ============================================================
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0,1,0),0);

canvas.addEventListener('click', (event) => {
  if (gameWon||isDialogueActive||duelActive||isBookshelfOpen||isShopOpen) return;
  mouse.x=(event.clientX/window.innerWidth)*2-1;
  mouse.y=-(event.clientY/window.innerHeight)*2+1;
  raycaster.setFromCamera(mouse,camera);
  const target=new THREE.Vector3();
  raycaster.ray.intersectPlane(groundPlane,target);
  if (target) {
    targetX=target.x; targetZ=target.z;
    isMoving=true;
    targetMarker.position.set(targetX,0.05,targetZ);
    targetMarker.visible=true;
    shootProjectile();
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key==='e'||event.key==='E') {
    if (isShopOpen) { closeShop(); return; }
    if (isBookshelfOpen) { closeBookshelfUI(); return; }
    if (isDialogueActive&&nearNpcKey) { advanceDialogue(nearNpcKey); return; }
    if (nearBookshelfFurniture&&currentMap==='house') { openBookshelfUI(); return; }
    // Overlapping shopkeepers use E for conversation and F for their shop.
    if (nearNpcKey&&!isDialogueActive&&!duelActive) { startDialogue(nearNpcKey); return; }
    if (nearBuilding) { openShop(nearBuilding); return; }
  }
  if ((event.key==='f'||event.key==='F') && currentMap==='village' && nearBuilding && !isDialogueActive && !duelActive && !isBookshelfOpen && !isShopOpen) { openShop(nearBuilding); return; }
  if (event.key===' ') {
    event.preventDefault();
    if (!isDialogueActive&&!duelActive&&!isBookshelfOpen&&!isShopOpen) {
      if (currentMap==='cave') pushBookshelf();
      meleeAttack();
    }
  }
});

window.addEventListener('resize', () => {
  const aspect=window.innerWidth/window.innerHeight;
  camera.left=-viewSize*aspect; camera.right=viewSize*aspect;
  camera.top=viewSize; camera.bottom=-viewSize;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
});

// ============================================================
// 메인 루프
// ============================================================
buildVillage();
updateHealthUI(); updateGoldUI(); updateInventoryUI();

function animate() {
  requestAnimationFrame(animate);
  if (gameWon) { uiWinScreen.classList.remove('hidden'); renderer.render(scene,camera); return; }

  if (isMoving&&!isDialogueActive&&!duelActive&&!isBookshelfOpen&&!isShopOpen) {
    const dx=targetX-player.position.x;
    const dz=targetZ-player.position.z;
    const dist=Math.sqrt(dx*dx+dz*dz);
    if (dist >= 0.1) {
      // Project world movement to the fixed isometric camera's screen axes.
      const screenX = dx-dz;
      const screenUp = -(dx+dz);
      walkDirection = (Math.round(Math.atan2(screenX, -screenUp)/(Math.PI/4))+8)%8;
    }
    if (dist<0.1) { if (!checkCollision(targetX, targetZ)) { player.position.x=targetX; player.position.z=targetZ; } isMoving=false; targetMarker.visible=false; }
    else {
      const mx=(dx/dist)*playerSpeed;
      const mz=(dz/dist)*playerSpeed;
      if (!checkCollision(player.position.x+mx,player.position.z+mz)) { player.position.x+=mx; player.position.z+=mz; }
      else { isMoving=false; targetMarker.visible=false; }
    }
  }

  if (!isDialogueActive&&!duelActive&&!isBookshelfOpen&&!isShopOpen) {
    if (currentMap==='village') { checkNearNPC(); checkNearBuilding(); uiInteractPrompt.style.display=(nearNpcKey||nearBuilding)?'block':'none'; uiInteractPrompt.textContent=nearNpcKey&&nearBuilding?'E: 대화 | F: 상점':nearNpcKey?'E: 대화':nearBuilding?'E: 상점':''; }
  }

  if (currentMap==='cave') {
    updateEnemies();
    checkItemCollection();
    updateProjectiles();
    updateMeleeEffects();
    updateBoss();
    checkQuestProgress();
  }
  if (currentMap==='house') { checkNearBookshelfFurniture(); uiBookshelfPrompt.style.display=nearBookshelfFurniture?'block':'none'; }

    let routeChangedThisFrame = false;
    if (routeTransitionLocked && activeRoutePortals.every(r => player.position.distanceTo(r.portal.position) > 1.7)) routeTransitionLocked = false;
    if (!routeTransitionLocked) {
      const route = activeRoutePortals.find(r => player.position.distanceTo(r.portal.position) < 1.5);
      if (route) { travelRoute(route); routeChangedThisFrame = true; }
    }

  if (!routeChangedThisFrame && currentMap==='village') {
    if (player.position.distanceTo(villagePortal.position)<1.5) { currentMap='cave'; buildCave(); }
    if (player.position.distanceTo(housePortal.position)<1.5) { currentMap='house'; buildHouse(); }
  } else if (currentMap==='cave') {
    if (!routeChangedThisFrame && player.position.distanceTo(cavePortal.position)<1.5) { currentMap='village'; buildVillage(); }
    if (player.position.distanceTo(legendaryBookObj.position)<1&&!legendaryBookObj.userData.collected) {
      // 보스를 처치해야만 획득 가능
      if (questState.bossDefeated) {
if (!addToInventory('legendary_book')) { uiHint.textContent = inventory.some(s => s.itemId === 'legendary_book') ? '📙 이미 전설의 책을 가지고 있다!' : '🎒 인벤토리가 가득 찼다!'; } else {        legendaryBookObj.userData.collected=true;
        scene.remove(legendaryBookObj);
        removeEmojiForMesh(legendaryBookObj);

        uiHint.textContent='📙 전설의 책을 획득했다!';
        checkQuestProgress(); }
      } else {
        uiHint.textContent='🔒 보스를 먼저 물리쳐야 전설의 책을 얻을 수 있다!';
      }
    }
  } else if (!routeChangedThisFrame && currentMap==='house') {
    if (player.position.distanceTo(housePortal.position)<1.5) { currentMap='village'; buildVillage(); }
  }

  if (currentMap==='cave'&&!legendaryBookObj.userData.collected) {
    legendaryBookObj.rotation.y+=0.02;
    legendaryBookObj.position.y=0.5+Math.sin(Date.now()*0.003)*0.2;
  }

  updatePlayerAppearance(performance.now(), isMoving && !isDialogueActive && !duelActive && !isBookshelfOpen && !isShopOpen);
  for (const m of Object.values(npcMeshes)) m.position.y=0.8;
  for (const item of itemMeshes) if (!item.userData.collected) item.position.y=0.4+Math.sin(Date.now()*0.004+item.position.x)*0.15;
  for (const g of goldDrops) if (!g.userData.collected) g.position.y=0.3+Math.sin(Date.now()*0.005+g.position.x)*0.1;

  updateEmojiLabels();
  updateCamera();
  renderer.render(scene, camera);
}

animate();
;const firstAdventure={stage:'pot',completed:false};const adventureMeshes=[];let adventureNear=null;function adventureObject(x,z,emoji,key,name){const m=new THREE.Mesh(new THREE.BoxGeometry(.45,.55,.45),new THREE.MeshStandardMaterial({color:0x8e765d}));m.position.set(x,.3,z);m.userData.adventureKey=key;m.userData.adventureName=name;if(key==='matthew'){m.material.visible=false;const portrait=makeVillagerPortrait('matthew');portrait.scale.set(1.4,2.3,1);portrait.position.y=.5;m.add(portrait)}scene.add(m);createEmojiLabel(m,emoji,.65);adventureMeshes.push(m)}// Matthew's billboard includes a garden; block only the house body, not the flowers.
// Invisible collider preserves the camera-facing artwork and participates in normal movement.
function placeMatthewHouse() {
  placeConcept(-7,-7,conceptHouses.matthew,3.8,3.8);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.8), new THREE.MeshBasicMaterial({visible:false}));
  body.position.set(-7, 0.8, -7);
  body.userData.type = 'building';
  body.userData.houseBody = 'matthew';
  scene.add(body);
}
function adventureVillage(){adventureMeshes.length=0;placeMatthewHouse();placeConcept(-8,1.5,conceptHouses.playerHome,3.7,3.7);for(const [x,z,e] of [[-8,-8,'🌻'],[-7,-8,'🌷'],[-6,-8,'🌼'],[-5,-8,'🌹'],[-4,-8,'🌺'],[-3,-8,'🌸'],[-8,-7,'🌼'],[-7,-7,'🌹'],[-6,-7,'🌻'],[-5,-7,'🌷'],[-4,-7,'🌺'],[-8,-6,'🌸'],[-7,-6,'🌼'],[-6,-6,'🌹']])adventureObject(x,z,e,null,null);adventureObject(-5,-6,'🧑‍🌾','matthew','매튜');adventureObject(-4,-6,'🌱','pot','화분');if(firstAdventure.stage==='return'){firstAdventure.stage='done';firstAdventure.completed=true;uiHint.textContent='🌸 꽃과 마음을 전하고 마을로 돌아왔다!'}adventureQuest()}function adventureCave(){adventureMeshes.length=0;matthewGeulPending=false;adventureObject(-4,2,'🕯️','geul','그을');if(matthewBookIsPresent())adventureObject(1,-2,'📖','book','비밀의 화원');if(matthewShouldCreateGeul()){matthewGeulPending=true;if(!bossActive){matthewGeulPending=false;createBoss(-4,2,'geul')}}adventureQuest()}function adventureQuest(){const steps={pot:'매튜에게 화분 받기',water:'화분에 물 주기',flower:'매튜에게 말린 꽃과 부탁 받기',cave:'동굴에서 그을 만나기',book:'책에 꽃과 마음 전하기',return:'마을로 돌아가기',done:'꽃과 마음을 전하고 마을로 귀환'};const old=document.getElementById('first-adventure');if(old)old.remove();const entry=document.createElement('div');entry.id='first-adventure';entry.className='quest-entry';entry.textContent=(firstAdventure.completed?'✅ ':'🌱 첫 모험: ')+steps[firstAdventure.stage];uiQuestLog.appendChild(entry)}function adventureInteract(){if(adventureTalking){adventureTalking=false;uiDialogueBox.style.display='none';return true}if(!adventureNear||isDialogueActive||duelActive||isBookshelfOpen||isShopOpen)return false;if(nearNpcKey&&npcMeshes[nearNpcKey]&&player.position.distanceTo(npcMeshes[nearNpcKey].position)<player.position.distanceTo(adventureNear.position))return false;const key=adventureNear.userData.adventureKey;let text='';if(key==='matthew'){if(firstAdventure.stage==='pot'){firstAdventure.stage='water';text='어서 와! 이 화분을 네게 줄게. 여기서 물을 주며 돌봐 줄래?'}else if(firstAdventure.stage==='water')text='화분에 다가가 E를 눌러 물을 주렴.';else if(firstAdventure.stage==='flower'){firstAdventure.stage='cave';text='고마워! 이 말린 꽃을 받아 줘. 동굴의 《비밀의 화원》에 내 마음을 전해 줄 수 있겠니?'}else text=firstAdventure.completed?'돌아왔구나! 꽃과 마음을 전해 줘서 고마워.':'동굴에서 책에 꽃과 마음을 전해 줘.'}else if(key==='pot'){if(firstAdventure.stage==='water'){firstAdventure.stage='flower';text='💧 화분에 물을 주었다. 매튜에게 돌아가자!'}else text=firstAdventure.stage==='pot'?'먼저 매튜와 이야기하자.':'정성껏 물을 준 화분이다.'}else if(key==='geul'){if(firstAdventure.stage==='cave'){firstAdventure.stage='book';text='안녕, 나는 그을이야. 《비밀의 화원》은 동굴 안에 있어. 꽃과 마음을 전해 줘.'}else text='동굴은 다시 찾아와도 돼. 조심해서 탐험해.'}else if(key==='book'){if(firstAdventure.stage==='book'){firstAdventure.stage='return';text='🌸 말린 꽃을 책갈피에 놓고 매튜의 따뜻한 마음을 전했다. 이제 마을로 돌아가자.'}else text=firstAdventure.stage==='cave'?'책을 살펴보기 전에 그을을 만나자.':'《비밀의 화원》이 조용히 빛난다.'}adventureTalking=true;isMoving=false;targetMarker.visible=false;uiNpcName.textContent=adventureNear.userData.adventureName;uiDialogueText.textContent=text;uiContinueHint.textContent='E 키: 닫기';uiDialogueBox.style.display='block';adventureQuest();return true}const originalBuildVillage=buildVillage;buildVillage=function(){originalBuildVillage();adventureVillage()};const originalBuildCave=buildCave;buildCave=function(){originalBuildCave();adventureCave()};const originalBuildHouse=buildHouse;buildHouse=function(){adventureMeshes.length=0;originalBuildHouse();adventureQuest()};const originalUpdateQuestUI=updateQuestUI;updateQuestUI=function(){originalUpdateQuestUI();adventureQuest()};window.addEventListener('keydown',event=>{if((event.key==='e'||event.key==='E')&&adventureInteract()){event.stopImmediatePropagation();event.preventDefault()}},true);function adventureFrame(){requestAnimationFrame(adventureFrame);adventureNear=null;let best=1.7;for(const mesh of adventureMeshes){if(!mesh.userData.adventureKey)continue;const distance=player.position.distanceTo(mesh.position);if(distance<best){best=distance;adventureNear=mesh}}if(adventureNear&&!adventureTalking&&!isDialogueActive&&!duelActive&&!isBookshelfOpen&&!isShopOpen&&(!nearNpcKey||!npcMeshes[nearNpcKey]||player.position.distanceTo(npcMeshes[nearNpcKey].position)>=player.position.distanceTo(adventureNear.position))){uiInteractPrompt.style.display='block';uiInteractPrompt.textContent='E 키: '+adventureNear.userData.adventureName+'와 상호작용'}}adventureVillage();adventureFrame();
;Promise.all([import('./drafts/matthewStory.mjs'),import('./drafts/matthewSave.mjs'),import('./drafts/matthewFlower.mjs')]).then(([{advanceMatthewStory},{loadMatthewStory,saveMatthewStory},{matthewPossessions,advanceAndSaveMatthew}])=>{let story=loadMatthewStory(()=>window.localStorage);let pending=[];const labels={meet:'매튜 만나기',water:'화분에 물 주기',talkAfterWatering:'매튜와 다시 이야기하기',findGeul:'동굴에서 그을 만나기',faceGeul:'그을과 대결하기',meetBook:'책에게 마음 전하기',returnToVillage:'마을로 돌아가기',reunion:'매튜와 재회하기',complete:'매튜와 재회 완료'};function showStory(){matthewQuestPossessions=matthewPossessions(story);updateInventoryUI();const old=document.getElementById('first-adventure');if(old)old.remove();const entry=document.createElement('div');entry.id='first-adventure';entry.className='quest-entry';entry.textContent=(story.stage==='complete'?'✅ ':'🌱 첫 모험: ')+labels[story.stage];uiQuestLog.appendChild(entry)}function step(action){const result=advanceAndSaveMatthew(story,action,advanceMatthewStory,saveMatthewStory,()=>window.localStorage);story=result.state;showStory();return result.dialogue}matthewBookIsPresent=()=>caveBookVisible(story);matthewShouldCreateGeul=()=>wantsGeulBattle(story);matthewGeulVictory=()=>{if(story.stage==='faceGeul')say(step('DEFEAT_GEUL'),'그을')};function say(lines,name){if(!lines.length)return;pending=lines.slice();adventureTalking=true;isMoving=false;targetMarker.visible=false;uiNpcName.textContent=name;uiDialogueText.textContent=pending.shift();uiContinueHint.textContent='E 키: 계속';uiDialogueBox.style.display='block'}adventureQuest=showStory;adventureInteract=function(){if(adventureTalking){if(pending.length){uiDialogueText.textContent=pending.shift()}else{adventureTalking=false;uiDialogueBox.style.display='none';if(currentMap==='cave'&&matthewGeulPending&&!bossActive){matthewGeulPending=false;createBoss(-4,2,'geul')}}return true}if(!adventureNear||isDialogueActive||duelActive||isBookshelfOpen||isShopOpen||pendingQuest)return false;if(nearNpcKey&&npcMeshes[nearNpcKey]&&player.position.distanceTo(npcMeshes[nearNpcKey].position)<player.position.distanceTo(adventureNear.position))return false;const key=adventureNear.userData.adventureKey;let lines=[];if(key==='matthew'){if(story.stage==='meet')lines=step('MEET_MATTHEW');else if(story.stage==='talkAfterWatering')lines=step('TALK_AFTER_WATERING');else if(story.stage==='reunion')lines=step('MATTHEW_REUNION');else lines=[story.stage==='water'?'화분에 물을 주고 다시 와 줘.':story.stage==='complete'?'책의 자리를 계속 지켜 둘게.':'동굴에 있는 책에게 내 마음을 전해 줘.']}else if(key==='pot'){lines=story.stage==='water'?step('WATER_POT'):[story.stage==='meet'?'먼저 매튜와 이야기하자.':'정원에 놓인 화분이다. 물을 주었다.']}else if(key==='geul'){if(story.stage==='findGeul'){lines=step('MEET_GEUL');if(wantsGeulBattle(story))matthewGeulPending=true}else lines=[story.stage==='faceGeul'?'그을과의 대결에서 이겨야 책에게 다가갈 수 있다.':story.geulDefeated?'책에게 마음을 전해 봐.':'매튜의 부탁을 먼저 들어 보자.']}else if(key==='book'){lines=story.stage==='meetBook'?step('MEET_BOOK'):[story.bookChoseReturn?'책은 스스로 마을로 돌아가기로 했다.':story.stage==='faceGeul'?'그을과의 전투를 먼저 마쳐야 한다.':'아직 책에게 전할 때가 아니다.']}else if(key==='shelf'){lines=[story.bookReturned?'《비밀의 화원》이 스스로 돌아와 책꽂이에 꽂혀 있다.':'책 한 권의 빈자리가 남은 책꽂이다.']}say(lines,adventureNear.userData.adventureName);return true};const oldVillage=adventureVillage;adventureVillage=function(){oldVillage();if(story.stage==='returnToVillage'){const lines=step('RETURN_TO_VILLAGE');say(lines,'책꽂이')}adventureObject(-3,-6,story.bookReturned?'📚':'📖','shelf','매튜의 책꽂이');showStory()};if(currentMap==='village'){adventureObject(-3,-6,'📖','shelf','매튜의 책꽂이')}showStory();},()=>{uiHint.textContent='매튜 이야기 모듈을 불러오지 못했습니다.'});
