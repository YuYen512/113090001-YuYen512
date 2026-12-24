"""
執行期檢查（回歸測試）：在瀏覽器裡真的跑 index.html，一項一項檢查。
每修好一個問題就重跑一次全部，確認前面修好的沒有又壞掉。

用法（在 m2-species 資料夾裡）：python3 debug/check_runtime.py
需要：Python 的 playwright 套件（https://github.com/microsoft/playwright）

每一項檢查都對應 debug-log.md 裡的一個編號（D01、D02…）。
"""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

PAGE = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]

# 共用的小工具（注入到頁面裡）
HELPERS = """
window.__t = {
  // 點 p 是否在某個碰撞方塊裡（margin = 額外的厚度）
  insideBox(p, b, margin = 0) {
    const d = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]];
    for (let k = 0; k < 3; k++) {
      const a = b.ax[k];
      if (Math.abs(d[0] * a[0] + d[1] * a[1] + d[2] * a[2]) > b.h[k] + margin) return false;
    }
    return true;
  },
  insideAny(p, margin = 0) { return COL.boxes.some((b) => this.insideBox(p, b, margin)); },
  // 從 a 到 b 的線段中間有沒有穿過任何方塊（取樣）
  segmentBlocked(a, b, steps = 80) {
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      if (this.insideAny([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f])) return true;
    }
    return false;
  },
  // 找一面又高又寬的牆，回傳牆中心、朝外方向
  pickWall() {
    const b = COL.boxes.find((b) => Math.abs(b.ax[1][1]) > 0.99 && b.h[0] > 3 && b.h[1] > 1 && b.h[2] < 0.5 && b.c[1] - groundHeightAt(b.c[0], b.c[2]) > 1.6 && b.c[1] < 6);
    return { b, n: b.ax[2] };
  },
  // 檢查時把時間停在半夜（不然跑到一半天亮，生物會自己去睡覺，干擾其他項目）
  reset() { keys.clear(); flight.speed = 0; flight.vy = 0; flight.turn = 0; stamina = 1; exhausted = false;
            dayClock.frozen = true; dayClock.speed = 1; dayClock.phase = 0; daySleep = false;
            brain.disabled = true; brain.state = 'manual'; brain.input = null;
            eggs.length = 0; young.length = 0; split = null; breedCooldown = 0;
            // 生命循環、天氣回到預設（檢查跑很久，不要中途自己下雨、自己老死）
            life.stage = 'alive'; life.age = 0; life.fast = false; life.scale = 1; life.heir = null; life.t = 0; remains.length = 0;
            weather.target = 0; weather.rain = 0; weather.wet = 0; weather.next = 1e9; lightEnergy = 0.8;
            if (tour.active || tour.done) { tour.active = false; tour.done = false; tour.input = null; tour.cam = null; tour.camTarget = null; tourSay(''); } life.noHandover = false;
            sleepBlend = 0;   // FIXED(D36): 前一項讓牠睡著的話，這個值只有畫面更新時才會變回來；不歸零，後面直接呼叫 updateFlight 的檢查會以為牠還在睡
            setMode('fly'); },
};
"""

CHECKS = [
  ("D00", "沒有 WebGL 錯誤、數值沒有變成 NaN（飛行／漂浮／睡覺各跑一段）", """async () => {
    const errs = [];
    for (const m of ['fly', 'hover', 'sleep', 'fly']) {
      setMode(m);
      await new Promise((r) => setTimeout(r, 700));
      const e = gl.getError(); if (e) errs.push(m + ':' + e);
    }
    const bad = [...flight.pos, ...cam.target, cam.yaw, cam.distance].some((v) => !Number.isFinite(v));
    __t.reset();
    return { ok: errs.length === 0 && !bad, info: { glErrors: errs, nan: bad } };
  }"""),

  ("D02", "長按 Z 不會一直切換睡覺／醒來", """async () => {
    __t.reset();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' }));
    for (let i = 0; i < 9; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ' }));
    const after = mode; __t.reset();
    return { ok: after === 'sleep', info: { 長按Z十下之後的模式: after } };
  }"""),

  ("D03", "長按 M 不會一直切換飛行／漂浮", """async () => {
    __t.reset();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' }));
    for (let i = 0; i < 9; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyM' }));
    const after = mode; __t.reset();
    return { ok: after === 'hover', info: { 長按M十下之後的模式: after } };
  }"""),

  ("D04", "生物在牆邊、鏡頭轉到牆後面時，鏡頭不會穿進牆裡或被牆擋住；空曠處鏡頭保持原本距離", """async () => {
    __t.reset();
    const { b, n } = __t.pickWall();
    const p = [b.c[0] + n[0] * 1.2, b.c[1], b.c[2] + n[2] * 1.2];
    flight.pos = p.slice(); cam.target = p.slice();
    cam.yaw = Math.atan2(-n[0], -n[2]); cam.pitch = 0.15; cam.distance = 6.4;  // 鏡頭放到牆的另一邊
    let blocked = 0, inside = 0;
    for (let i = 0; i < 30; i++) {
      const eye = updateCamera(i / 60, 1 / 60);
      if (__t.insideAny(eye)) inside++;
      if (__t.segmentBlocked(cam.target, eye)) blocked++;
    }
    // 反向檢查：在空曠的地方（起飛點附近沒有建築），鏡頭要保持設定的距離，不能被誤判拉近
    flight.pos = [0, 0, 0]; cam.target = [0, 0, 0]; cam.yaw = 0.85; cam.pitch = 0.22; cam.distance = 6.4;
    let eye = null; for (let i = 0; i < 240; i++) eye = updateCamera(i / 60, 1 / 60);
    const openDist = Math.hypot(eye[0] - cam.target[0], eye[1] - cam.target[1], eye[2] - cam.target[2]);
    __t.reset();
    return { ok: inside === 0 && blocked === 0 && openDist > 6.3,
             info: { 鏡頭在牆裡的影格: inside, 視線被牆擋住的影格: blocked, 空曠處的鏡頭距離: +openDist.toFixed(2) } };
  }"""),

  ("D05", "身體正面撞牆不會穿過去（之前修好的碰撞，回歸檢查）", """async () => {
    __t.reset();
    const { b, n } = __t.pickWall();
    flight.pos = [b.c[0] + n[0] * 4, b.c[1], b.c[2] + n[2] * 4];
    flight.heading = Math.atan2(-n[0], -n[2]);
    keys.add('KeyW');
    let maxInside = 0;
    for (let i = 0; i < 300; i++) {
      updateFlight(i / 60, 1 / 60); flight.pos[1] = b.c[1];
      if (__t.insideAny(flight.pos)) maxInside++;
    }
    const side = (flight.pos[0] - b.c[0]) * n[0] + (flight.pos[2] - b.c[2]) * n[2];
    __t.reset(); flight.pos = [0, 0, 0];
    return { ok: maxInside === 0 && side > 0, info: { 身體在牆裡的影格: maxInside, 停在牆的哪一側: side > 0 ? '外側（正確）' : '穿過去了' } };
  }"""),

  ("D06", "翅膀貼著牆時不會穿過牆（會自動往後收）；空曠處翅膀完全張開", """async () => {
    __t.reset();
    const { b, n } = __t.pickWall();
    // 讓生物側身貼著牆（右翼朝牆）
    flight.pos = [b.c[0] + n[0] * 3, b.c[1], b.c[2] + n[2] * 3];
    flight.heading = Math.atan2(-n[0], -n[2]) + Math.PI / 2;
    const toWall = [-n[0], 0, -n[2]];
    let worst = 0;
    for (let i = 0; i < 240; i++) {
      flight.pos[0] += toWall[0] * 0.03; flight.pos[2] += toWall[2] * 0.03;   // 一直往牆擠
      updateFlight(i / 60, 1 / 60); flight.pos[1] = b.c[1];
      const pose = animate(i / 60, 1 / 60);
      for (const bone of ['wing_r', 'wing_l']) {
        // 沿著翅膀從翅根（埋在身體裡）到翅尖取樣：任何一段穿過牆都算
        const sgn = bone === 'wing_r' ? 1 : -1;
        const root = Mat.apply(pose.world[boneIndex[bone]], [sgn * 0.5, 0, -0.3]);
        const tip = Mat.apply(pose.world[boneIndex[bone]], [sgn * DATA.params.wing_span * 0.9, 0, -0.3]);
        if (__t.segmentBlocked(root, tip, 30)) worst++;
      }
    }
    // 反向檢查：在空曠的地方翅膀要完全張開，不能被誤判而收起來
    __t.reset(); flight.pos = [0, 0, 0];
    for (let i = 0; i < 300; i++) { updateFlight(i / 60, 1 / 60); animate(i / 60, 1 / 60); }
    const openFold = Math.max(wingFold.r, wingFold.l) * 180 / Math.PI;
    return { ok: worst === 0 && openFold < 1, info: { 翅膀穿過牆的次數: worst, 空曠處翅膀收起的角度: +openFold.toFixed(1) } };
  }"""),

  ("D07", "掉下來的孢子不會穿過屋頂、樓板、牆", """async () => {
    __t.reset(); spores.length = 0;
    // 在一塊水平的樓板正上方放孢子，讓它們掉下來
    const slab = COL.boxes.find((b) => b.ax[1][1] > 0.99 && b.h[0] > 1.5 && b.h[2] > 1.5 && b.h[1] < 0.4 && b.c[1] > 2);
    for (let i = 0; i < 40; i++) spores.push({ p: [slab.c[0] + (Math.random() - 0.5), slab.c[1] + 2, slab.c[2] + (Math.random() - 0.5)], v: [0, -0.2, 0], age: 0, life: 99, seed: Math.random() });
    const pose = animate(0, 1 / 60); pose.sleep = 1;   // 睡著時不會產生新孢子
    // 每一幀都檢查（孢子停住 2.5 秒後會消失，只看最後會漏掉穿過去又消失的）
    const fellThrough = new Set(), onSlab = new Set();
    for (let i = 0; i < 1200; i++) {                     // 孢子掉得很慢（最快約每秒 0.17），給它 20 秒
      updateSpores(i / 60, 1 / 60, pose);
      for (const sp of spores) {
        if (sp.p[1] < slab.c[1] - slab.h[1] - 0.05) fellThrough.add(sp);
        if (sp.landed && Math.abs(sp.p[1] - (slab.c[1] + slab.h[1])) < 0.1) onSlab.add(sp);
      }
    }
    const landedOnSlab = onSlab.size;
    spores.length = 0; __t.reset();
    return { ok: fellThrough.size === 0 && landedOnSlab > 30, info: { 孢子數: 40, 穿過樓板的: fellThrough.size, 停在樓板頂面的: landedOnSlab } };
  }"""),

  ("D10", "體力循環：飛行會累 → 累倒自己睡著 → 太累時叫不醒 → 睡飽自己醒來", """async () => {
    __t.reset(); flight.pos = [0, 0, 0];
    const info = {};
    // 1. 一直往前飛，體力會減少，累了之後飛得比較慢
    // 每一幀都把牠放回空曠的高空，只看體力對速度的影響（不會撞到場景裡的樹、車、牆而減速）
    const open = () => { flight.pos = [0, 10, 0]; };
    // 秒數依設定算：飛完「一半體力」的時間，應該剩一半
    const half = 0.5 / CONFIG.stamina.flyDrain;
    keys.add('KeyW');
    for (let i = 0; i < 60 * half; i++) { updateFlight(i / 60, 1 / 60); updateStamina(1 / 60); open(); }
    info['飛' + Math.round(half) + '秒後的體力'] = +stamina.toFixed(2);
    const halfLeft = stamina;
    const fastSpeed = flight.speed;
    const tiredAt = (0.5 - CONFIG.stamina.tiredBelow * 0.4) / CONFIG.stamina.flyDrain;   // 飛到體力很低、看得出累
    for (let i = 0; i < 60 * tiredAt; i++) { updateFlight(i / 60, 1 / 60); updateStamina(1 / 60); open(); }
    info.累了的速度比 = +(flight.speed / fastSpeed).toFixed(2);
    // 2. 繼續飛到累倒：自己進入睡覺
    let n = 0;
    while (mode !== 'sleep' && n++ < 60 * 120) { updateFlight(n / 60, 1 / 60); updateStamina(1 / 60); }
    info.累倒後的模式 = mode; info.是累倒的 = exhausted;
    // 3. 剛累倒時按方向鍵、Z 叫不醒
    sleepBlend = 1;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ' }));
    info.剛累倒時按鍵後的模式 = mode;
    // 4. 睡著會恢復，睡飽自己醒來
    n = 0;
    while (mode === 'sleep' && n++ < 60 * 60) { sleepBlend = 1; updateStamina(1 / 60); }
    info.醒來時的體力 = +stamina.toFixed(2); info.醒來後的模式 = mode;
    __t.reset();
    return { ok: halfLeft < 0.55 && halfLeft > 0.45 && info.累了的速度比 < 0.9
               && info.累倒後的模式 === 'sleep' && info.是累倒的 && info.剛累倒時按鍵後的模式 === 'sleep'
               && info.醒來後的模式 === 'hover' && info.醒來時的體力 >= 0.99, info };
  }"""),

  ("D12", "晝夜：天亮自己去睡、天黑自己醒來；白天硬要飛，體力消耗是晚上的 3 倍", """async () => {
    const info = {};
    __t.reset(); flight.pos = [0, 0, 0];
    // 1. 清晨 5:59 → 6:00 天亮
    dayClock.frozen = false; dayClock.speed = 1; dayClock.phase = 0.2499;
    updateDayNight(1);
    info.天亮後的模式 = mode; info.是因為天亮才睡 = daySleep;
    // 2. 傍晚 17:59 → 18:00 天黑
    sleepBlend = 1; dayClock.phase = 0.7499;
    updateDayNight(1);
    info.天黑後的模式 = mode;
    // 3. 白天和夜晚各往前飛 10 秒，比較體力消耗
    const drain = (phase) => {
      __t.reset(); flight.pos = [0, 0, 0]; dayClock.phase = phase; keys.add('KeyW');
      for (let i = 0; i < 600; i++) { updateFlight(i / 60, 1 / 60); updateStamina(1 / 60); }
      return 1 - stamina;
    };
    const night = drain(0.0), day = drain(0.5);
    info.夜晚飛10秒消耗 = +night.toFixed(3); info.白天飛10秒消耗 = +day.toFixed(3);
    info.倍數 = +(day / night).toFixed(2);
    __t.reset();
    return { ok: info.天亮後的模式 === 'sleep' && info.是因為天亮才睡 && info.天黑後的模式 === 'hover'
               && Math.abs(info.倍數 - 3) < 0.15, info };
  }"""),

  ("D14", "牠自己的行為：沒人操作會自己探索、你一按鍵就交回給你、天快亮會自己飛去躲起來睡、孢子落地長出真菌", """async () => {
    const info = {};
    const step = (n, extra) => {
      for (let i = 0; i < n; i++) {
        const dt = 1 / 60;
        updateBrain(dt); updateFlight(i * dt, dt); updateStamina(dt);
        if (extra) extra(dt);
        const pose = animate(i * dt, dt); updateSpores(i * dt, dt, pose); updateFungi(dt);
      }
    };
    // 1. 晚上、很久沒按鍵：自己去探索，到了會停下來看
    __t.reset(); flight.pos = [0, 0, 0]; brain.disabled = false; dayClock.phase = 0.9; brain.idle = 999;
    const seen = new Set();
    for (let k = 0; k < 90 && !seen.has('linger'); k++) { step(60); seen.add(brain.state); }
    info.有自己去探索 = seen.has('explore'); info.有停下來看 = seen.has('linger');
    // 2. 你一按鍵就交回給你
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    info.按鍵後 = brain.state + (brain.input ? '（還在自己飛）' : '（交回給你）');
    // 3. 凌晨 3 點：自己飛去躲藏點，天亮前就躲好睡著
    __t.reset(); flight.pos = [0, 0, 0]; brain.disabled = false; brain.idle = 999;
    dayClock.frozen = false; dayClock.phase = CONFIG.autonomy.seekHour / 24;
    let n = 0;
    while (mode !== 'sleep' && n++ < 60 * 60) step(1, (dt) => updateDayNight(dt));
    const g = brain.goal;
    info.躲好的時間 = (dayClock.phase * 24).toFixed(2) + ' 點'; info.躲在哪 = brain.label; info.狀態 = brain.state;
    info.離躲藏點 = g ? +Math.hypot(g[0] - flight.pos[0], g[1] - flight.pos[1], g[2] - flight.pos[2]).toFixed(2) : null;
    // 4. 真菌：落在同一個地方會讓那一片長大，落在別的地方會長出新的一片
    __t.reset(); fungi.length = 0;
    seedFungus([5, -3, 5], [0, 1, 0]); const s0 = fungi[0].target;
    seedFungus([5.2, -3, 5.1], [0, 1, 0]);
    info.同一處落兩顆 = fungi.length + ' 片，長大了 ' + (fungi[0].target - s0).toFixed(2);
    seedFungus([12, -3, 5], [0, 1, 0]);
    info.別處再落一顆 = fungi.length + ' 片';
    const ok = info.有自己去探索 && info.有停下來看 && info.按鍵後 === 'manual（交回給你）'
      && info.狀態 === 'hidden' && parseFloat(info.躲好的時間) < 6 && info.離躲藏點 < 1.2
      // D33 之後：多落一顆孢子長多少，會乘上「輻射越強長越多」的倍數
      && fungi.length === 2 && Math.abs(fungi[0].target - s0 - CONFIG.fungus.growPerSpore * lerp(RAD.fungusGrowth[0], RAD.fungusGrowth[1], Math.min(1, fungi[0].rad || 0)) * (1 + 0.5 * weather.rain)) < 1e-6;
    fungi.length = 0; __t.reset();
    return { ok, info };
  }"""),

  ("D15", "轉視角時，鏡頭不會因為鐵絲網、柱子、樹幹而突然拉近（真的牆還是會擋，見 D04）", """async () => {
    const sorted = (b) => b.h.slice().sort((a, c) => a - c);
    const vertical = (b) => { const k = b.h.indexOf(Math.max(...b.h)); return Math.abs(b.ax[k][1]) > 0.8; };
    const thin = COL.boxes.filter((b) => sorted(b)[0] < 0.1 || sorted(b)[1] < 0.3 || (vertical(b) && sorted(b)[1] < 1.5));
    let snaps = 0, tested = 0, closest = Infinity;
    const where = [];
    // 每隔幾個挑一個：生物放在它旁邊，鏡頭繞一整圈
    for (let i = 0; i < thin.length; i += Math.max(1, Math.floor(thin.length / 120))) {
      const b = thin[i];
      const side = b.ax[b.h.indexOf(Math.min(...b.h))];
      const p = [b.c[0] + side[0] * 2.5, Math.max(b.c[1], groundHeightAt(b.c[0], b.c[2], b.c[1]) + 2), b.c[2] + side[2] * 2.5];
      resolveCollisions(p, FL.collisionRadius);
      flight.pos = p.slice(); cam.target = p.slice(); cam.distance = 6.4; cam.pitch = 0.22; cam.actual = 6.4;
      let prev = 6.4, snapped = false;
      for (let d = 0; d < 360; d++) {
        cam.yaw = d * Math.PI / 180;
        updateCamera(0, 1 / 60);
        if (prev - cam.actual > 1.5) snapped = true;     // 一幀之內拉近超過 1.5 公尺 = 突然拉近
        prev = cam.actual;
      }
      // 那一圈裡，如果附近剛好有真的牆，被拉近是對的：只算「沒有牆也被拉近」的情況
      // 用「到方塊表面的真正距離」：地底廠房的屋頂是一塊很大的板子，用外接圓半徑會把整片地面都當成牆旁邊
      const boxDist = (w) => { const d = [p[0] - w.c[0], p[1] - w.c[1], p[2] - w.c[2]]; let s = 0;
        for (let k = 0; k < 3; k++) { const e = Math.max(Math.abs(d[0] * w.ax[k][0] + d[1] * w.ax[k][1] + d[2] * w.ax[k][2]) - w.h[k], 0); s += e * e; } return Math.sqrt(s); };
      // FIXED(D31): 圓柱（工廠的斷煙囪、冷卻塔）也是真的牆。原本只看方塊，煙囪旁邊的鏡頭被擋住也算成錯
      const cylNear = COL.cyls.some((c) => Math.hypot(p[0] - c.base[0], p[2] - c.base[2]) - Math.max(...c.radii) < 6.4 && p[1] < c.base[1] + c.height + 6.4);
      const realWall = cylNear || COL.boxes.some((w) => !w.cameraIgnores && boxDist(w) < 6.4);
      if (snapped && !realWall) { snaps++; where.push(b.c.map((v) => v.toFixed(1)).join(',') + ' h ' + b.h.map((v) => v.toFixed(2)).join(',')); }
      if (!realWall) { tested++; closest = Math.min(closest, cam.actual); }
    }
    __t.reset(); flight.pos = [0, 0, 0];
    return { ok: snaps === 0 && tested >= 10, info: { 測了幾個細的東西旁邊: tested, 突然拉近的次數: snaps, 在哪: where.slice(0, 3) } };
  }"""),

  ("D16", "地底冷卻池與繁殖：地面擋得住、只有洞口下得去；不在池邊不能分裂；自己飛去池邊分裂、卵黏在池壁水面上方；孵化的幼體會自己到處飛（不是跟著成體）", """async () => {
    const info = {};
    const step = (n, until) => { for (let i = 0; i < n; i++) { const dt = 1 / 60; updateBrain(dt); updateFlight(i * dt, dt); updateStamina(dt);
        const pose = animate(i * dt, dt); updateSpores(i * dt, dt, pose); updateFungi(dt); updateBreeding(dt); if (until && until()) return i; } return n; };
    // 1. 地底房間上方（不是洞口）往下飛 5 秒：會停在地面上，不會掉進地底
    __t.reset(); const [rx0, rx1, rz0, rz1] = POOL.room;
    flight.pos = [rx1 - 3, POOL.surface_y + 2, rz1 - 3]; keys.add('KeyQ'); step(300); keys.clear();
    info.房間上方往下飛 = inChamber(flight.pos) ? '掉進地底（錯）' : '停在地面上';
    // 2. 洞口上方往下飛：下得去
    const hc = [(POOL.hole[0] + POOL.hole[1]) / 2, (POOL.hole[2] + POOL.hole[3]) / 2];
    flight.pos = [hc[0], POOL.surface_y + 2, hc[1]]; keys.add('KeyQ'); step(60 * 12); keys.clear();
    info.洞口往下飛 = inChamber(flight.pos) ? '進到地底' : '下不去（錯）';
    // 3. 在地面上按 R：不能分裂
    __t.reset(); flight.pos = [0, 0, 0];
    info.地面上按R = tryBreed() ? '分裂了（錯）' : breedMsg.text;
    // 4. 從起點自己飛去冷卻池、分裂
    brain.disabled = false; brain.idle = 999;
    const pool = LANDMARKS.find((m) => m.kind === 5);
    brain.lastMark = pool; startGoing('explore', pool.at, pool.look, '冷卻池');
    const t1 = step(60 * 120, () => eggs.length > 0);
    info.幾秒產下卵 = +(t1 / 60).toFixed(1);
    const e = eggs[0];
    if (e) {
      const [x0, x1, z0, z1] = POOL.pool;
      info.卵離池壁 = +Math.min(Math.abs(e.p[0] - x0), Math.abs(e.p[0] - x1), Math.abs(e.p[2] - z0), Math.abs(e.p[2] - z1)).toFixed(2);
      info.卵在水面上方 = +(e.p[1] - POOL.water_y).toFixed(2);
    }
    // 5. 孵化：成體停著不動，幼體自己到處飛（不是跟著成體）
    brain.disabled = true; brain.input = null;
    for (const x of eggs) x.age = x.hatchAt - 0.05;
    step(10);
    info.孵出幾隻 = young.length;
    const y = young[0];
    let pathLen = 0, maxAway = 0, inside = 0, goals = new Set();
    const parent = flight.pos.slice();
    for (let k = 0; k < 60 * 90; k++) {
      const before = y.pos.slice();
      step(1);
      flight.pos = parent.slice(); flight.speed = 0;            // 成體一直待在原地
      pathLen += Math.hypot(...sub(y.pos, before));
      maxAway = Math.max(maxAway, Math.hypot(...sub(y.pos, parent)));
      if (y.goal) goals.add(y.goal.map((v) => v.toFixed(1)).join());
      const q = y.pos.slice(); resolveCollisions(q, 0.95 * y.scale);
      if (Math.hypot(...sub(q, y.pos)) > 0.05) inside++;
    }
    info.幼體90秒飛了幾公尺 = +pathLen.toFixed(1);
    info.幼體去過幾個地方 = goals.size;
    info.離成體最遠 = +maxAway.toFixed(1);
    info.幼體卡在東西裡的影格 = inside;
    __t.reset(); flight.pos = [0, 0, 0];
    const ok = info.房間上方往下飛 === '停在地面上' && info.洞口往下飛 === '進到地底' && info.地面上按R.startsWith('還不能分裂')
      && e && info.卵離池壁 < BR.eggRadius + 0.05 && info.卵在水面上方 > 0.1 && e.p[1] < POOL.rim_y
      && info.孵出幾隻 === 1 && info.幼體90秒飛了幾公尺 > 15 && info.幼體去過幾個地方 >= 2 && info.離成體最遠 > 5 && info.幼體卡在東西裡的影格 === 0;
    return { ok, info };
  }"""),

  ("D17", "快捷鍵 P：直接到冷卻池邊（到了就能分裂），再按一次回到原本的位置", """async () => {
    __t.reset(); flight.pos = [3, 1, 4]; flight.heading = 1.2; stamina = 1;
    const start = flight.pos.slice();
    const press = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    press('KeyP');
    const info = { 按P後在地底: inChamber(flight.pos), 可以分裂: breedBlocker() === null };
    const q = flight.pos.slice(); resolveCollisions(q, FL.collisionRadius);
    info.卡在東西裡 = Math.hypot(...sub(q, flight.pos)) > 0.05;
    press('KeyP');
    info.再按P離原位 = +Math.hypot(...sub(flight.pos, start)).toFixed(2);
    __t.reset(); flight.pos = [0, 0, 0];
    return { ok: info.按P後在地底 && info.可以分裂 && !info.卡在東西裡 && info.再按P離原位 < 0.01, info };
  }"""),

  ("D18", "聲音：飛行時不會一直響（拍翅聲目前關掉）；漂浮時核心亮到頂才響；叫一聲後每隻幼體都會回應；沒按 C 不會自己叫（醒著、睡著都一樣）", """async () => {
    const info = {};
    __t.reset(); flight.pos = [0, 0, 0];
    const run = (sec, m) => {
      setMode(m); sound.stats.hums = 0; sound.stats.flaps = 0; let peaks = 0, lw = 0, up = false;
      for (let i = 0; i < sec * 60; i++) {
        const dt = 1 / 60; updateFlight(i * dt, dt); updateStamina(dt); updateBreeding(dt);
        const pose = animate(i * dt, dt); const cp = Mat.apply(pose.world[boneIndex.core], [0, 0, 0]);
        if (pose.wave < lw && up && lw > 0.6 && (m === 'fly' || pose.fly <= 0.5)) peaks++; up = pose.wave > lw; lw = pose.wave;   // 漂浮時只算真的停下來後的發亮（剛切換、半飛半停時本來就不響）
        updateSound(dt, pose, cp, [0, 2, 8], cp);
      }
      return [peaks, sound.stats.hums, sound.stats.flaps];
    };
    const [p1, h1, f1] = run(20, 'fly');
    info.飛行20秒 = `核心亮到頂 ${p1} 次、響 ${h1} 聲、拍翅聲 ${SND.flapVolume === 0 ? '關掉' : f1 + ' 聲'}`;
    const [p2, h2] = run(30, 'hover');
    info.漂浮30秒 = `核心亮到頂 ${p2} 次、響 ${h2} 聲`;
    // 叫聲 → 幼體回應
    for (let k = 0; k < 3; k++) young.push({ pos: [k * 2, 1, 2], heading: 0, age: 60, scale: 0.4, born: [0, 0, 0], goal: null });
    sound.stats.calls = 0; sound.stats.replies = 0; setMode('hover');
    playCall([0, 1, 0]);
    run(5, 'hover');   // 幼體叫完再停一下才回，所以等 5 秒
    info.叫一聲後幼體回應 = sound.stats.replies + ' / ' + young.length;
    // 醒著但沒按 C：不會自己叫（使用者：按 C 才叫）
    young.length = 0; sound.stats.calls = 0; sound.nextCallAt = 0; setMode('hover');
    run(60, 'hover');
    info.醒著60秒沒按C自己叫了 = sound.stats.calls;
    const awakeCalls = sound.stats.calls;
    // 睡著：60 秒內不會自己叫
    young.length = 0; sound.stats.calls = 0; sound.nextCallAt = 0; setMode('sleep'); sleepBlend = 1;
    run(60, 'sleep');
    info.睡著60秒自己叫了 = sound.stats.calls;
    __t.reset(); flight.pos = [0, 0, 0];
    return { ok: p1 > 3 && h1 === 0 && (SND.flapVolume === 0 || (f1 >= 18 && f1 <= 30)) && p2 > 0 && p2 === h2 && sound.stats.calls === 0 && awakeCalls === 0 && info.叫一聲後幼體回應 === '3 / 3', info };
  }"""),

  ("D21", "環境音：地面上偶爾吹一陣風（不是一直吹；飛越高越大）、樹葉沙沙聲跟著風（沒風就不響）、地上的落葉草叢聲也跟著風、背景轟鳴一直都在（地底比較大）、地底有機器運轉聲、偶爾的廢墟嘎吱聲（目前關掉）、沒有滴水；地底偶爾有滴水聲（不是連續不斷）、沒有風和嘎吱；打開聲音也不會出錯", """async () => {
    const info = {};
    __t.reset();
    const stay = (pos, sec) => {
      flight.pos = pos.slice(); sound.stats.creaks = 0; sound.stats.drips = 0; let w = 0, on = 0, lv = 0, bad = 0, gl = 0, rmin = 1, rsum = 0, mc = 0;
      amb.gustAt = amb.clock + 2; amb.gustLen = 7; amb.gustPower = 1;          // 讓這段一開始就有一陣風，才比得出大小
      for (let i = 0; i < sec * 60; i++) { updateAmbient(1 / 60); w = Math.max(w, sound.stats.wind); if (sound.stats.wind > 0.005) on++; lv = Math.max(lv, sound.stats.leaves); if (sound.stats.wind === 0 && (sound.stats.leaves > 0 || sound.stats.groundLeaves > 0)) bad++; gl = Math.max(gl, sound.stats.groundLeaves); rmin = Math.min(rmin, sound.stats.rumble); rsum += sound.stats.rumble; mc = Math.max(mc, sound.stats.machine); }
      return { creaks: sound.stats.creaks, drips: sound.stats.drips, wind: w, windy: on / (sec * 60), leaves: lv, leavesWithoutWind: bad, ground: gl, rumbleMin: rmin, rumble: rsum / (sec * 60), machine: mc };
    };
    const g = groundHeightAt(0, 0, 50);   // 給高度：(0, 0) 正好在地底廠房的正上方，要的是地面
    const low = stay([0, g + 1, 0], 90), high = stay([0, g + 20, 0], 12);
    const cx = (POOL.pool[0] + POOL.pool[1]) / 2, cz = (POOL.pool[2] + POOL.pool[3]) / 2;
    const cave = stay([cx, POOL.water_y + 1.5, cz], 30);
    info.地面90秒 = `最大的風 ${low.wind.toFixed(2)}、有風的時間 ${(low.windy * 100).toFixed(0)}%、最大的樹葉聲 ${low.leaves.toFixed(2)}、最大的落葉草叢 ${low.ground.toFixed(2)}、轟鳴最小 ${low.rumbleMin.toFixed(3)}、沒風卻有樹葉聲 ${low.leavesWithoutWind} 格、嘎吱 ${SND.creak === 0 ? '關掉' : low.creaks + ' 次'}、滴水 ${SND.drip === 0 ? '關掉' : low.drips + ' 次'}`;
    info.高空 = `最大的風 ${high.wind.toFixed(2)}`;
    info.地底30秒 = `風 ${cave.wind.toFixed(2)}、樹葉 ${cave.leaves.toFixed(2)}、落葉草叢 ${cave.ground.toFixed(2)}、轟鳴 ${cave.rumble.toFixed(3)}（地面 ${low.rumble.toFixed(3)}）、機器 ${cave.machine.toFixed(3)}（地面 ${low.machine.toFixed(3)}）、嘎吱 ${cave.creaks} 次、滴水 ${SND.drip === 0 ? '關掉（地底照樣會排時間，只是不出聲）' : cave.drips + ' 次'}`;
    // 真的打開聲音跑一下：建立聲音線路、嘎吱、滴水都不能出錯
    let err = '';
    try { soundOn(); flight.pos = [0, g + 1, 0]; for (let i = 0; i < 120; i++) updateAmbient(1 / 60);
          playCreak([3, g + 2, 3], 0.8); playDrip([cx, POOL.water_y, cz]); soundOff(); }
    catch (e) { err = String(e); }
    info.打開聲音 = err || '沒有錯誤';
    __t.reset(); flight.pos = [0, 0, 0];
    return { ok: low.wind > 0 && low.windy < 0.5 && low.leaves > 0 && low.leavesWithoutWind === 0 && cave.leaves === 0 && low.ground > 0 && cave.ground === 0 && low.rumbleMin > 0 && cave.rumble > low.rumble * 1.3 && cave.machine > 0 && low.machine === 0 && high.wind > low.wind * 1.4 && low.creaks >= 2 && low.drips === 0
                 && cave.wind === 0 && cave.creaks === 0 && cave.drips >= 1 && cave.drips <= 4 && !err, info };
  }"""),

  ("D24", "和其他個體、環境的互動：呼喚之後幼體會飛回成體身邊、繞一繞再自己散開；起風時成體停止飛行、在空中漂浮（翅膀不收），風停了繼續飛", """async () => {
    const info = {};
    __t.reset(); flight.pos = [0, 4, 0]; setMode('hover');
    const step = (sec, each) => { for (let i = 0; i < sec * 60; i++) { const dt = 1 / 60; updateFlight(i * dt, dt); updateStamina(dt); updateBreeding(dt); const pose = animate(i * dt, dt); updateAmbient(dt); if (each) each(pose); } };
    // 兩隻幼體在 15 公尺外
    young.length = 0;
    for (const [dx, dz] of [[14, 3], [-10, 11]]) young.push({ pos: [dx, 4, dz], heading: 0, age: 60, scale: 0.4, born: [dx, 4, dz], goal: null });
    step(3);
    const before = young.map((y) => +Math.hypot(...sub(y.pos, flight.pos)).toFixed(1));
    playCall([0, 4, 0]);
    let closest = young.map(() => Infinity), circled = young.map(() => 0);
    step(25, () => young.forEach((y, k) => { closest[k] = Math.min(closest[k], Math.hypot(...sub(y.pos, flight.pos))); if (y.state === 'circle') circled[k] += 1 / 60; }));
    let far = young.map(() => 0);
    step(30, () => young.forEach((y, k) => { far[k] = Math.max(far[k], Math.hypot(...sub(y.pos, flight.pos))); }));
    info.呼喚前離成體 = before.join('、') + ' 公尺';
    info.呼喚後最靠近 = closest.map((v) => v.toFixed(1)).join('、') + ' 公尺';
    info.繞著飛了 = circled.map((v) => v.toFixed(1)).join('、') + ' 秒';
    info.之後散開到 = far.map((v) => v.toFixed(1)).join('、') + ' 公尺';
    const callOk = closest.every((v) => v < 3.5 && v > 1.5) &&   // 飛回來，但不會鑽進成體的身體
      circled.every((v) => v > 3) && far.every((v) => v > 5);
    // 起風（D40 改的設定）：自己探索的時候遇到起風，停止飛行、在空中漂浮，翅膀不收；風停了繼續飛
    young.length = 0; flight.pos = [0, 6, 0]; dayClock.phase = 0;
    brain.disabled = false; brain.idle = 10; startGoing('explore', [40, 6, 0], [40, 6, 0], '測試'); setMode('fly');
    const stepB = (sec, each) => { for (let i = 0; i < sec * 60; i++) { const dt = 1 / 60; updateBrain(dt); updateFlight(i * dt, dt); updateStamina(dt); animate(i * dt, dt); updateAmbient(dt); if (each) each(); } };
    stepB(1);
    amb.gustAt = amb.clock + 0.2; amb.gustLen = 12; amb.gustPower = 1;
    let maxFold = 0, held = false, slowest = 9;
    stepB(7, () => { maxFold = Math.max(maxFold, wingFold.r, wingFold.l); if (brain.windHold) { held = true; slowest = Math.min(slowest, flight.speed); } });
    const modeInWind = mode;
    amb.gustAt = amb.clock + 999; amb.gustLen = 1;
    stepB(3);
    const resumed = brain.state === 'explore' && !brain.windHold && mode === 'fly';
    info.起風時停下來 = held; info.起風時的模式 = modeInWind; info.起風時速度 = slowest.toFixed(2);
    info.翅膀收了 = (maxFold * 180 / Math.PI).toFixed(0) + ' 度';
    info.風停後繼續飛 = resumed;
    brain.disabled = true; __t.reset(); flight.pos = [0, 0, 0];
    return { ok: callOk && held && modeInWind === 'hover' && slowest < 0.3 && maxFold < 3 * Math.PI / 180 && resumed, info };
  }"""),

  ("D25", "分光：呼喚之後，幼體飛回來和成體尾巴碰尾巴；成體先閃 → 光流過成體尾巴 → 流進幼體尾巴 → 幼體再閃；幼體不會因此突然長大", """async () => {
    const info = {};
    __t.reset(); flight.pos = [0, 4, 0]; setMode('hover');
    young.length = 0;
    for (const [dx, dz] of [[9, 4], [-7, 8]]) young.push({ pos: [dx, 4, dz], heading: 0, age: BR.growTime + 10, scale: BR.youngScale, born: [dx, 4, dz], goal: null });
    const scales = young.map((y) => y.scale);
    const order = [], touch = [];
    let lastA = 0, stretch = 0, curlDeg = 0;
    const step = (sec) => { for (let i = 0; i < sec * 60; i++) { const dt = 1 / 60; updateFlight(i * dt, dt); updateStamina(dt); updateBreeding(dt);
      const pose = animate(i * dt, dt); updateShare(dt, pose); pose.reach = shareFx.reach; pose.curl = shareFx.curl; pose.share = shareFx.band;
      const y = shareFx.y;
      if (y) {
        const ev = shareFx.adultFlick > 0 ? 'A閃' : shareFx.band ? 'A尾' : y.shareBand ? 'Y尾' : y.shareFlick > 0.3 ? 'Y閃' : null;
        if (ev && order[order.length - 1] !== ev) order.push(ev);
        if (ev === 'A閃') { const a = tendrilWorld(0, pose), b = tendrilWorld(0, youngPose(pose, y)); touch.push(Math.hypot(...sub(a, b)));
          stretch = Math.max(stretch, Math.hypot(...(shareFx.reach || [0, 0, 0])), Math.hypot(...(y.reach || [0, 0, 0])) * y.scale); curlDeg = Math.max(curlDeg, (shareFx.curl ? shareFx.curl[0] : 0) * 180 / Math.PI); }
      }
    } };
    playCall([0, 4, 0]);
    step(40);
    info.分了幾隻 = shareFx.done + ' / ' + young.length;
    info.順序 = order.slice(0, 8).join(' → ');
    info.閃動時尾巴末端距離 = touch.length ? Math.max(...touch).toFixed(2) + ' 公尺（最遠）' : '沒有';
    const grew = young.map((y, k) => +(y.scale - scales[k]).toFixed(3));
    info.分光後大小變了 = grew.join('、');
    info.成體尾巴捲了 = curlDeg.toFixed(0) + ' 度';
    info.直直拉長的部分 = stretch.toFixed(2) + ' 公尺（越小越柔軟自然）';
    __t.reset(); flight.pos = [0, 0, 0];
    const seq = order.join(',');
    return { ok: shareFx.done >= 2 && seq.includes('A閃,A尾,Y尾,Y閃') && touch.length && Math.max(...touch) < 0.4 && stretch < 0.3 && grew.every((g) => Math.abs(g) < 0.01), info };
  }"""),

  ("D26", "成體睡覺時幼體不用跟著睡，繼續自己飛（動作是醒著的、翅膀沒有包起來）；沒有呼喚時，幼體不會自己飛過來分光", """async () => {
    const info = {};
    __t.reset(); flight.pos = [0, 4, 0]; setMode('hover');
    young.length = 0;
    for (const [dx, dz] of [[8, 3], [-6, 7]]) young.push({ pos: [dx, 4, dz], heading: 0, age: BR.growTime + 10, scale: BR.youngScale, born: [dx, 4, dz], goal: null });
    const step = (sec, each) => { for (let i = 0; i < sec * 60; i++) { const dt = 1 / 60; updateFlight(i * dt, dt); updateStamina(dt); updateBreeding(dt);
      const pose = animate(i * dt, dt); updateShare(dt, pose); if (each) each(pose); } };
    step(4);                                                  // 先醒著一下（錄下醒著的動作）
    let came = 0; const doneBefore = shareFx.done;          // 前面的檢查分過光，所以比較前後的差
    setMode('sleep');
    let path = young.map(() => 0), prev = young.map((y) => y.pos.slice()), maxSleep = 0, adultSleep = 0;
    step(40, (pose) => { adultSleep = Math.max(adultSleep, pose.sleep);
      young.forEach((y, k) => { path[k] += Math.hypot(...sub(y.pos, prev[k])); prev[k] = y.pos.slice(); maxSleep = Math.max(maxSleep, youngPose(pose, y).sleep);
        if (y.state === 'come' || y.sharing) came++; }); });
    info.成體睡著 = adultSleep > 0.95;
    info.成體睡覺時幼體飛了 = path.map((v) => v.toFixed(0)).join('、') + ' 公尺';
    info.幼體的動作像在睡覺 = maxSleep.toFixed(2) + '（0 = 醒著）';
    info.沒呼喚卻飛過來分光 = came + ' 格';
    __t.reset(); flight.pos = [0, 0, 0];
    return { ok: adultSleep > 0.95 && path.every((v) => v > 8) && maxSleep < 0.05 && came === 0 && shareFx.done === doneBefore, info };
  }"""),

  ("D08", "飛行高度上限維持 30（已決定維持現狀，冷卻塔頂端暫時飛不到）", """async () => {
    const tower = COL.cyls.find((c) => c.shell);
    const top = tower.base[1] + tower.height;
    return { ok: FL.ceilingY === 30, info: { 飛行高度上限: FL.ceilingY, 冷卻塔頂端高度: +top.toFixed(1) } };
  }"""),
("D33", "輻射：冷卻池、反應爐附近輻射強，起點附近很弱；真菌在輻射強的地方比較亮、長得比較快；待在那裡牠的光（能量）會變強", """async () => {
    __t.reset();
    const pool = LANDMARKS.find((m) => m.kind === 5).at;
    const atPool = [pool[0], POOL.water_y + 1.5, pool[2]];
    const radPool = radiationAt(atPool), radStart = radiationAt([0, 2, 0]);
    const arch = RAD_SRC.reduce((a, b) => (b.k >= a.k && b.p[2] < -100 ? b : a));
    const radArch = radiationAt([arch.p[0] + 30, arch.p[1], arch.p[2] + 45]);
    // 真菌：一片在池邊、一片在起點附近，長一樣久
    fungi.length = 0;
    seedFungus([pool[0], POOL.floor_y + 0.01, pool[2]], [0, 1, 0]);
    seedFungus([3, groundHeightAt(3, 3, 5) + 0.01, 3], [0, 1, 0]);
    const [fp, fs] = fungi;
    fp.target = fs.target = 1.0; fp.size = fs.size = 0.3;
    for (let i = 0; i < 300; i++) updateFungi(1 / 30);
    const fungus = { 池邊亮度: fp.bright.toFixed(2), 起點亮度: fs.bright.toFixed(2), 池邊大小: fp.size.toFixed(2), 起點大小: fs.size.toFixed(2) };
    // 光的能量：在池邊充電，在起點慢慢掉
    flight.pos = atPool.slice(); lightEnergy = 0.3;
    for (let i = 0; i < 20; i++) updateRadiation(1);
    const charged = lightEnergy;
    flight.pos = [0, 3, 0];
    for (let i = 0; i < 20; i++) updateRadiation(1);
    const drained = lightEnergy;
    fungi.length = 0; __t.reset(); flight.pos = [0, 0, 0];
    const ok = radPool > 0.6 && radStart < 0.12 && radArch > 0.3 && fp.bright > fs.bright + 0.5 && fp.size > fs.size + 0.05 && charged > 0.5 && drained < charged;
    return { ok, info: { 池邊輻射: radPool.toFixed(2), 起點輻射: radStart.toFixed(2), 拱頂旁輻射: radArch.toFixed(2), ...fungus, 充電後: charged.toFixed(2), 離開後: drained.toFixed(2) } };
  }"""),

  ("D34", "生命循環：老死 → 掉到地上、翅膀垂下、光熄滅 → 地上慢慢長出真菌（身體不會縮小消失，留在原地）→ 最大的孩子接手（第 2 代，從小長大）；沒有孩子時真菌裡長出新的幼體（第 3 代）", """async () => {
    __t.reset();
    fungi.length = 0;
    const step = (sec) => { for (let i = 0; i < sec * 30; i++) { const dt = 1 / 30; updateBrain(dt); updateFlight(i * dt, dt); updateStamina(dt); updateLife(dt); updateBreeding(dt); updateFungi(dt);
      lastAdultPose = lifePose(animate(i * dt, dt), i * dt); lastAdultCore = flight.pos.slice(); } };
    flight.pos = [4, groundHeightAt(4, 4, 5) + 6, 4]; setMode('hover');
    spawnStartYoung();
    const heir = young[0], heirAgeBefore = young.length;
    life.age = LF.lifespanDays - 0.0001;
    step(0.2);
    const sawDying = life.stage === 'dying';
    // 真菌要等身體碰到地面才開始長：一直走到開始長為止，看那時候身體是不是躺在地上，再等 1.5 秒看第一圈
    let waited = 0; while (!life.bloomed && waited < 25) { step(0.1); waited += 0.1; }
    const onGroundAtBloom = (belowDistance(flight.pos) - deadDrop) < 0.55;
    step(1.5);
    const fungiWhileDying = fungi.length, firstRing = fungi.map((f) => Math.hypot(f.p[0] - flight.pos[0], f.p[2] - flight.pos[2]));
    let heightAtDeath = 0; while (life.stage === 'dying') { heightAtDeath = flight.pos[1] - groundHeightAt(flight.pos[0], flight.pos[2], flight.pos[1]); step(0.1); }
    step(0.2);
    const sawPassing = life.stage === 'passing', bloom = life.bloom ? life.bloom.slice() : null, fungiAfterBloom = fungi.length;
    // 躺在地上的樣子：翅膀垂下來、光熄了、沒有縮小
    const deadPose = lifePose(animate(0, 1 / 30), 0);
    // 兩片翅膀的翅尖平均比翅根低（牠是側躺的，一邊高一邊低，所以看平均；活著漂浮時翅尖比翅根高）
    const tipDrop = (pose) => ['wing_r', 'wing_l'].map((w, i) => Mat.apply(pose.world[boneIndex[w]], [i ? -1 : 1, 0, 0])[1] - Mat.apply(pose.world[boneIndex[w]], [0, 0, 0])[1]).reduce((a, b) => a + b) / 2;
    const wingDown = tipDrop(deadPose) < 0;
    const fungiStartSmall = fungi.every((f) => f.size < 0.3) || fungiWhileDying > 0 && firstRing.every((d) => d > 0.5 && d < 1.4);
    const noShrink = deadPose.world[0] === lifePose(animate(0, 1 / 30), 0).world[0] || life.scale === 1;   // 躺在地上時大小不變
    step(8);
    const allRings = fungi.map((f) => Math.hypot(f.p[0] - life.bloom[0], f.p[2] - life.bloom[2]));
    step(Math.max(0.5, LF.passTime + 0.5 - 8));
    const first = { 有臨終: sawDying, 死時離地: heightAtDeath.toFixed(2), 有化成真菌: sawPassing, 真菌片數: fungiAfterBloom, 真菌從小長: fungiStartSmall, 落地才長: onGroundAtBloom, 第一圈片數: fungiWhileDying, 第一圈距離: firstRing.map((d) => d.toFixed(1)).join(','), 最遠: Math.max(...allRings).toFixed(1),
      翅膀垂下: wingDown, 光熄了: deadPose.coreI === 0, 沒縮小: noShrink, 代: life.gen, 幼體剩: young.length, 孩子接手: !young.includes(heir), 接手時大小: life.scale.toFixed(2), 遺體留下: remains.length };
    step(LF.growTime + 1);
    first.長大後 = life.scale.toFixed(2);
    // 沒有孩子的情況
    young.length = 0; fungi.length = 0;
    life.age = LF.lifespanDays - 0.0001;
    step(LF.dyingTime + LF.passTime + 1.5);
    const second = { 代: life.gen, 新幼體大小: life.scale.toFixed(2), 在真菌旁: life.bloom ? Math.hypot(flight.pos[0] - life.bloom[0], flight.pos[2] - life.bloom[2]).toFixed(2) : null };
    const ok = sawDying && heightAtDeath < 1.3 && sawPassing && fungiAfterBloom >= 5 && fungiStartSmall && fungiWhileDying >= 1 && onGroundAtBloom && Math.max(...allRings) > 2.5 && noShrink && wingDown && first.光熄了 && first.遺體留下 === 1 && first.代 === 2 && first.孩子接手 && life.stage === 'alive'
      && parseFloat(first.接手時大小) < 0.9 && first.長大後 === '1.00' && second.代 === 3 && parseFloat(second.在真菌旁) < 2.5;
    fungi.length = 0; __t.reset(); flight.pos = [0, 0, 0]; life.gen = 1;
    return { ok, info: { 第一次: first, 沒有孩子: second } };
  }"""),

  ("D35", "下雨：按 Y 開始下雨，雨慢慢變大；沒在操控時牠會飛去躲雨、躲好就把翅膀收起來待著；雨停了會出來；畫雨的時候沒有錯誤", """async () => {
    __t.reset();
    dayClock.phase = 0;
    flight.pos = [6, groundHeightAt(6, 6, 5) + 4, 6]; setMode('hover');
    toggleRain();
    for (let i = 0; i < 12 * 30; i++) updateWeather(1 / 30);
    const rainUp = weather.rain;
    brain.disabled = false; brain.idle = 10; brain.state = 'manual';
    const target = shelterNear(flight.pos);
    let states = new Set();
    for (let i = 0; i < 70 * 30; i++) { const dt = 1 / 30; updateWeather(dt); updateBrain(dt); updateFlight(i * dt, dt); updateStamina(dt); states.add(brain.state); if (brain.state === 'rainHide' && i > 30) break; }
    const dist = Math.hypot(...sub(target.at, flight.pos));
    const hid = brain.state === 'rainHide';
    for (let i = 0; i < 60; i++) animate(i / 30, 1 / 30);
    const folded = rainWrap > 0.99;                        // 翅膀完全包住身體（水滴形）
    // 幼體下雨時也挑躲雨的地方
    const yg = youngPickGoal({ pos: flight.pos.slice(), born: [0, 0, 0] });
    const youngGoesToShelter = Math.hypot(yg[0] - target.at[0], yg[2] - target.at[2]) < 2;
    // 畫一下雨，看有沒有 WebGL 錯誤
    await new Promise((r) => setTimeout(r, 800));
    const glErr = gl.getError();
    // 雨停
    weather.target = 0; weather.rain = 0;
    for (let i = 0; i < 10; i++) updateBrain(1 / 30);
    const cameOut = brain.state !== 'rainHide';
    __t.reset(); flight.pos = [0, 0, 0];
    const ok = rainUp > 0.95 && states.has('rain') && hid && folded && dist < 1.6 && youngGoesToShelter && glErr === 0 && cameOut;
    return { ok, info: { 雨量: rainUp.toFixed(2), 經過的狀態: [...states].join('→'), 離躲雨點: dist.toFixed(2), 翅膀收起來: folded, 幼體也去躲: youngGoesToShelter, glError: glErr, 雨停出來: cameOut } };
  }"""),
("D39", "一鍵導覽（V）：11 段依序走完（一晚 → 白天 → 晚上），每段都有字幕；最後停在倒下、長出真菌，不換下一代；中途按 V 可以停止", """async () => {
    __t.reset(); remains.length = 0;
    const gen0 = life.gen;
    const seen = new Set(), caps = new Set(), hours = [];
    startTour();
    const sim = (sec) => { for (let i = 0; i < sec * 30; i++) { const dt = 1 / 30, t = i * dt;
      updateTour(dt); updateBrain(dt); updateFlight(t, dt); updateStamina(dt); updateDayNight(dt); updateWeather(dt); updateRadiation(dt); updateLife(dt); updateFungi(dt); updateBreeding(dt);
      const raw = animate(t, dt); updateShare(dt, raw); const pose = lifePose(raw, t); lastAdultPose = pose; lastAdultCore = flight.pos.slice(); updateSpores(t, dt, pose); updateAmbient(dt); updateRemains(dt);
      if (tour.active) { seen.add(tour.i); caps.add(tourCaption.textContent); if (i % 30 === 0) hours.push(Math.round(dayClock.phase * 24)); } } };
    const total = TOUR.reduce((a, s) => a + s.dur, 0);
    sim(total + 3);
    const end = { 走過幾段: seen.size, 字幕幾句: caps.size, 結束: tour.done, 狀態: life.stage, 代: life.gen, 字幕還在: tourCaption.style.display === 'block', 有雨也停了: weather.rain < 0.05, 經過白天: hours.some((h) => h >= 8 && h <= 16) };
    // 再按一次 V：從頭開始；中途再按 V：停止
    toggleTour(); const restarted = tour.active && tour.i === 0 && life.stage === 'alive';
    sim(3); toggleTour(); const stopped = !tour.active && tourCaption.style.display === 'none' && !dayClock.frozen;
    __t.reset(); flight.pos = [0, 0, 0]; fungi.length = 0;
    const ok = end.走過幾段 === TOUR.length && end.字幕幾句 >= 15 && end.結束 && end.狀態 === 'passing' && end.代 === gen0 && end.字幕還在 && end.經過白天 && restarted && stopped;
    return { ok, info: { ...end, 重看: restarted, 中途停止: stopped, 總長秒數: total } };
  }"""),
]


async def main():
    only = set(sys.argv[1:])
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=ARGS)
        page = await browser.new_page(viewport={"width": 900, "height": 600})
        page.set_default_timeout(120000)
        console_errors = []
        page.on("pageerror", lambda e: console_errors.append(str(e)))
        # 顯示卡驅動程式自己印的「效能提示」（例如 GPU stall due to ReadPixels）是截圖時驅動程式發出的，不是程式的錯誤，不算
        # （換了新的測試環境後才出現；沒有改過的 m2 也一樣，見 debug-log.md D19）
        page.on("console", lambda m: console_errors.append(m.text)
                if m.type in ("error", "warning") and not ("GL Driver Message" in m.text and "Performance" in m.text) else None)
        await page.goto(PAGE)
        await page.wait_for_timeout(1500)
        await page.evaluate(HELPERS)
        await page.evaluate("__t.reset()")
        results = []
        for code, name, js in CHECKS:
            if only and code not in only:
                continue
            try:
                r = await page.evaluate(js)
            except Exception as e:  # 檢查本身出錯也要記下來
                r = {"ok": False, "info": "檢查執行失敗：" + str(e).splitlines()[0]}
            results.append((code, name, r))
        results.append(("D01", "主控台沒有錯誤或警告", {"ok": not console_errors, "info": console_errors[:5]}))
        await browser.close()

    print()
    for code, name, r in sorted(results):
        mark = "🟢 通過" if r["ok"] else "🔴 沒通過"
        print(f"{mark}  {code} {name}")
        print(f"          {json.dumps(r['info'], ensure_ascii=False)}")
    failed = [c for c, _, r in results if not r["ok"]]
    print(f"\n共 {len(results)} 項，通過 {len(results) - len(failed)} 項，沒通過 {len(failed)} 項：{' '.join(failed) or '無'}")
    sys.exit(1 if failed else 0)


asyncio.run(main())
