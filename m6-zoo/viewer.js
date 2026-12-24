'use strict';
// =====================================================================
//  想像生物 · WebGL 檢視器（第一階段）
//  造型資料來自 Rust 產生的 creature_data.js；這裡只負責「畫出來」和「動起來」。
//  想調整動作，改下面的 CONFIG 就好。
// =====================================================================

const CONFIG = {
  startMode: 'fly',            // 'fly' 飛行 或 'hover' 漂浮
  modeBlendSpeed: 1.2,         // 兩種模式之間切換的速度

  // 漂浮：翅膀緩慢呼吸，核心光慢慢明滅
  hover: { flapFreq: 0.22, flapAmp: 9,  pulseBase: 0.55, pulseAmp: 0.30, bob: 0.04, pitchDeg: 2 },
  // 飛行：拍翅，每一次下拍核心就亮一次（flapFreq = 每秒拍幾下，脈動速度也跟著它）
  fly:   { flapFreq: 1.1,  flapAmp: 44, pulseBase: 0.35, pulseAmp: 1.25, bob: 0.11, pitchDeg: -7 },
  breatheSpeed: 0.7,           // 漂浮時核心呼吸的速度
  // 睡覺：像蝙蝠一樣倒過來飄在空中，翅膀收起來包住身體，脈動變慢變暗、不掉孢子
  sleep: {
    flapFreq: 0.1, flapAmp: 0, pulseBase: 0.12, pulseAmp: 0.22, bob: 0.015, pitchDeg: 0,
    breatheSpeed: 0.3,         // 睡著時呼吸／脈動的速度（越小越慢）
    glow: 0.35,                // 睡著時翅膀光點的亮度比例
    blendSpeed: 0.45,          // 入睡／醒來的過渡速度
    wrapFrom: -0.6,            // 收起的翅膀從身體哪裡開始包（z：尾巴 -1 → 頭 +1）
    wrapTo: 0.85,              // 包到哪裡（倒掛時翅膀像披風一樣往下垂，蓋到頭附近）
    wrapGap: 0.09,             // 翅膀和身體之間的空隙
    wrapAngle: 2.55,           // 翅膀從背脊往肚子包多深（弧度，越大包得越緊密）
    foldedOpacity: 1.8,        // 收起來的翅膀疊在一起，看起來比較不透明
  },
  flapsPerPulse: 3,            // 飛行時拍幾下翅膀才脈動一次（越大脈動越慢）
  pulseSharpness: 6,           // 能量波的集中程度（越大越像一道往外跑的光，越小越像整片亮起）

  // 菌絲上的能量傳遞
  energy: {
    flySpeed: 1.3,             // 飛行時脈動擴散的速度（單位/秒），從核心傳到翅尖約 2.5 秒
    hoverSpeed: 0.6,           // 漂浮時的擴散速度
    fade: 0.55,                // 離核心越遠光越弱的程度
  },

  tailSway: 0.07,
  wingBend: 0.00045,           // 翅尖因慣性落後的彎曲量
  featherDeg: 9,               // 拍翅時翅膀的扭轉角度
  // 翅膀碰到牆時自動往後收（像鳥在窄的地方收翅）
  wingFold: {
    maxDeg: 90,                // 最多往後收幾度（90° = 翅膀完全貼著身體往後）
    stepDeg: 10,               // 一次試幾度
    margin: 0.15,              // 翅膀和牆之間至少再多留多少空間（射線本身已經留 0.3）
    foldSpeed: 18,             // 收起來的速度（要快，才不會插進牆裡）
    openSpeed: 2.5,            // 張開的速度（慢一點比較自然）
    flapReduce: 0.6,           // 完全收起時，拍動幅度減少多少
    windDeg: 0,                // 起風時翅膀往身體兩側收幾度（原本 40；使用者後來改設定：起風時停止飛行、漂浮就好，翅膀不要收）
    rainWrapSpeed: 1.2,
    // 躲雨時的包法：身體是橫的（不像睡覺倒掛），翅膀只包到身體最寬的地方、貼緊一點，頭那一端才不會凸出來
    rainWrapFrom: -0.8, rainWrapTo: 0.35, rainWrapGap: 0.04, rainWrapAngle: 2.9,        // 躲雨時用翅膀把身體包起來（和睡覺一樣包法，整個變成水滴形；使用者的設定）的速度
  },
  // 翅膀上的光點與小菌絲（位置和形狀由 Rust 產生，這裡只管亮度）
  wingSpots: {
    rootDistance: 0.55,        // 翅根離核心多遠：決定脈動多晚傳到翅膀
    strandBrightness: 0.8,     // 小菌絲的亮度（越小越淡）
  },
  wingRootBlend: 0.42,         // 翅根埋在身體裡的這一段慢慢變透明，和身體自然接在一起

  // CHECK(D09): 觸手沒有碰撞，倒退貼牆時末端可能伸進牆裡（待決定要不要處理）
  // 尾巴的孢子觸手（形狀由 Rust 產生，這裡管飄動和亮度）
  tendrils: {
    waveSpeed: 1.6,            // 觸手波動的速度
    waveAmp: 0.12,             // 波動幅度（越往末端越大）
    droop: 0.2,                // 漂浮時往下垂的量（飛行時被氣流拉直，垂得比較少）
    turnLag: 0.2,              // 轉彎時觸手往外甩的量
    brightness: 1.0,           // 亮度
    sporeShare: 0.6,           // 孢子有多少比例是從觸手末端的孢子囊灑出來的（其餘從身體裡的菌絲）
  },
  // 感光點
  eyeSpots: {
    glow: 1.0,                 // 光點的亮度
    sleepGlow: 0.15,           // 睡著時剩多少（像閉上眼睛）
  },

  // 環境（夜晚的廢墟）：月光、環境光、霧
  environment: {
    moonDir: [-0.5, 0.7, 0.45],     // 月光從哪個方向照過來
    moonColor: [0.45, 0.52, 0.66],
    skyAmbient: [0.11, 0.14, 0.18],  // 朝上的面受到的環境光
    groundAmbient: [0.04, 0.04, 0.045],
    fogColor: [0.03, 0.058, 0.082],
    fogDensity: 0.0085,              // 霧的濃度（越大遠方越看不清）
    coreLight: 3.0,                  // 生物核心照亮周圍環境的強度
    wind: 0.6,                       // 草和藤被風吹動的幅度
  },

  // 晝夜：人類不在了，夜裡沒有一盞燈，滿天星星；地上唯一的光是牠和真菌
  dayNight: {
    dayLength: 1200,           // 一整天（白天 + 夜晚）是幾秒：20 分鐘，夜晚大約 10 分鐘
    startHour: 21.5,           // 一打開是幾點（21.5 = 晚上 9 點半）
    fastForward: 30,           // 按 T 快轉的倍數
    dayDrainMul: 3,            // 白天硬要醒著飛，體力消耗是晚上的幾倍
    // 白天的光
    sunColor: [1.0, 0.93, 0.8],
    daySkyAmbient: [0.42, 0.47, 0.53],
    dayGroundAmbient: [0.16, 0.15, 0.13],
    // 天空的顏色：天頂、地平線（地平線的顏色也是霧的顏色，遠方才會自然地融進天空）
    nightTop: [0.008, 0.016, 0.035],
    dayTop: [0.22, 0.42, 0.7],
    dayHorizon: [0.6, 0.67, 0.73],
    duskTop: [0.16, 0.17, 0.32],
    duskHorizon: [0.72, 0.42, 0.3],
    stars: 1.0,                // 星星的亮度
    moonStrength: 0.5,         // 月光的強度（太亮地面會白得像雪）
  },

  camera: { distance: 6.4, yaw: 0.85, pitch: 0.22, fov: 42, min: 2.6, max: 16 },
  lightDir: [0.45, 0.9, 0.55],
  moteCount: 320,

  // 鍵盤飛行
  flight: {
    maxSpeed: 3.2,             // 最快前進速度（單位/秒）
    accel: 1.6,                // 加速的快慢
    turnRate: 1.5,             // 轉向速度（弧度/秒）
    climbSpeed: 1.3,           // 上升 / 下降速度
    bankDeg: 24,               // 轉彎時身體傾斜的角度
    floorY: -3.0,              // 地面高度（有環境時會用環境的地面高度）
    // FIXED(D08): 已處理：決定維持飛行高度上限 30（冷卻塔有 80 高，暫時飛不到塔頂）
    ceilingY: 30.0,            // 最高可以飛多高（夠飛過廢墟）
    collisionRadius: 0.95,     // 碰撞時把生物當成多大的一顆球
    groundClearance: 1.2,      // 離地面至少多高
  },

  // 體力：飛行會累，睡覺會恢復
  stamina: {
    flyDrain: 1 / 180,         // 在空中移動時每秒消耗多少（1 = 全部）：一直飛大約 3 分鐘會累倒
    flyIdleDrain: 1 / 600,     // 飛行模式停在原地拍翅膀，消耗得比較慢（大約 10 分鐘）
    hoverRecover: 1 / 180,     // 漂浮時慢慢恢復
    sleepRecover: 1 / 25,      // 睡著時恢復得最快：從累倒到睡飽大約 25 秒
    tiredBelow: 0.35,          // 體力低於多少開始看得出累（飛得慢、拍翅吃力、光變暗、慢慢往下掉）
    slowest: 0.45,             // 累到極點時，最快速度剩原本的多少
    sinkSpeed: 0.35,           // 累到極點時，沒有按上升會慢慢往下掉的速度
    wakeAt: 0.5,               // 累倒睡著後，體力恢復到多少才叫得醒
  },

  // 地底冷卻池
  coolingPool: {
    glow: [0.1, 0.55, 0.9],    // 池水藍光的顏色和亮度（照片裡是偏藍綠的光）
    light: [0.3, 0.95, 1.9],   // 池水照亮四周牆壁的光（池子變大了，照亮的範圍也大；使用者：再亮一點、像照片看得清楚）
    ambient: [0.55, 0.6, 0.62], // 地底的環境光：像廠房裡還有一點點照明，看得清欄杆、牆和吊車（原本 0.02～0.04，太暗）
    clear: 0.12,               // 水面有多透明（0 = 完全透明、1 = 完全看不到水裡）。參考照片：水很清，看得到池底的燃料架
    deep: [0.015, 0.16, 0.24], // 越深越變成這個顏色（深的藍綠）
    absorb: 0.07,              // 水「吃掉」顏色的速度：每深一公尺越藍一點（照片的水很清，十幾公尺深還看得到底）
    bottomGlow: [0.04, 0.45, 0.85],  // 池底發出的藍光（照片裡池底的燃料架附近最亮）
    lamps: [0.35, 0.75, 1.0],  // 池壁水下的燈（照片 1：水面下一排燈）
    fog: 0.015,                // 地底的霧有多濃：廠房很大，遠處沒入霧裡、看不到邊（原本 0.022，調淡讓近處看得清楚）
    fogColor: [0.05, 0.09, 0.1],
  },

  // 繁殖：自行分裂。在地底冷卻池邊，核心分出一小顆光，包成卵黏在池壁上，孵出幼體
  breeding: {
    minStamina: 0.5,           // 體力至少要多少才能分裂
    cost: 0.3,                 // 分裂一次用掉多少體力
    splitTime: 5,              // 分裂的過程幾秒
    cooldown: 25,              // 分裂完要隔幾秒才能再分裂
    incubate: 80,              // 卵幾秒後孵化（每顆會差一點）
    maxOffspring: 5,           // 卵和幼體加起來最多幾隻
    eggRadius: 0.16,           // 卵的大小（半徑）
    youngStart: 0.22,          // 剛孵出來的幼體是成體的幾倍大
    youngScale: 0.42,          // 長大後（還是幼體）是成體的幾倍大
    growTime: 90,              // 幾秒長到 youngScale
    youngSpeed: 2.2,           // 幼體飛多快（成體是 3.2）
    youngLinger: [3, 8],       // 幼體到了一個地方，停下來看幾秒
    startYoung: 1,             // 每次打開或重新整理網頁，一開始就有幾隻幼體在成體旁邊（0 = 沒有，要自己去冷卻池繁殖）
    youngRoam: 12,             // 幼體通常在附近幾公尺內找下一個想去的地方
    comeSpeed: 1.6,            // 被呼喚時，幼體飛回成體身邊的速度是平常的幾倍
    circleTime: [6, 10],       // 飛到成體身邊後，繞著成體飛幾秒再自己散開
    circleRadius: 2.4,         // 繞著成體飛的半徑（公尺）
    // 分光：呼喚幼體回來後，成體和幼體尾巴碰尾巴（不限方向，碰得到就好），成體把光分給幼體
    //   成體核心快速閃動 → 光沿著成體的尾巴流到末端 → 流進幼體的尾巴 → 換幼體快速閃動（幼體不會突然長大）
    shareTimes: [1.6, 1.2, 0.7, 0.7, 1.2, 1.2],   // 使用者：靠近時不要突然甩尾 → 尾巴伸過去、收回來都放慢  // 各段幾秒：靠過去／尾巴伸過去碰到、成體閃、光流過成體尾巴、流過幼體尾巴、幼體閃、尾巴收回
    youngGlow: 0.55,           // 幼體的菌絲和核心比成體暗多少（菌絲還很微弱）
  },

  // 聲音（瀏覽器內建的 Web Audio API 即時合成，沒有用任何音檔）
  // 牠的聲音是有透明感的「玻璃聲」：核心每次發亮就輕輕響一聲；偶爾發出一串叫聲，幼體會用比較高、比較短的聲音回應
  // （第一版是低鳴的「嗡」98→110 Hz；使用者覺得跟牠半透明、發光的樣子不搭，改成像玻璃、水晶的音色）
  sound: {
    volume: 0.6,               // 總音量（0～1）
    humPitch: 330,             // 核心發亮時那一聲的基本音高（Hz）。數字越大越高
    humTiredPitch: 0.89,       // 累的時候音高變成幾倍（變低）
    humSleepPitch: 0.84,       // 睡著時音高變成幾倍
    humAttack: 0.35,           // 聲音慢慢浮現的時間（秒）。太短會像「敲」鈴鐺；長一點像手指劃過玻璃杯口
    humRelease: 2.6,           // 餘韻慢慢消失的時間（秒），長一點比較通透
    humSleepVolume: 0.25,      // 睡著時剩多大聲
    humWhenFlying: false,      // 飛行時要不要響（使用者覺得飛行時一直響有點煩，關掉；漂浮、睡覺時還是會輕輕響）
    flapVolume: 0,             // 翅膀拍動的「呼」聲有多大（0 = 不要）。試過 0.1、0.035，使用者覺得會出戲，先關掉；想加回來改成 0.035
    flapTone: 520,             // 拍翅聲的音色（Hz）：越小越像低低的風聲，越大越像布料擦過
    // 音色：每一組是 [音高的幾倍, 音量]。主音 + 一個差一點點的音（疊在一起會微微閃動，產生透明感）+ 很淡的泛音
    // （上一版有 2.76、5.4、8.93 倍這種「鐘」的泛音，使用者覺得像鈴鐺、太亮，拿掉了）
    partials: [[1, 1], [1.003, 0.7], [2.0, 0.1], [3.0, 0.025]],
    brightness: 2200,          // 高頻留到多高（Hz）。越小越柔，越大越亮
    autoCall: false,           // 牠會不會自己叫（使用者：不要自己叫，按 C 才叫；改成 true 就會每隔 callEvery 秒自己叫一次）
    callEvery: [25, 45],       // 自己叫的話，隔幾秒叫一次（醒著的時候）
    callPitch: [494, 587, 440],// 叫聲：從第一個音滑到第二個，再滑到第三個（Hz）
    youngPitch: 1.5,           // 幼體回應的音高是成體的幾倍（比較高）
    youngDelay: [2.4, 3.6],    // 幼體聽到叫聲後，隔幾秒回應（從成體開始叫算起；成體叫聲約 1.7 秒，原本 0.6～1.4 秒會疊在一起，改成叫完再停一下才回）
    hearDistance: 4,           // 在這個距離內聽到的是正常音量，越遠越小聲
    caveEcho: 0.55,            // 在地底時的回音有多大（地面上只有一點點）
    // 環境音（使用者選的三種：風聲、廢墟的嘎吱聲、地底滴水聲）。音量都是 0～1，0 = 不要
    wind: 0.1,                 // 風聲大小（0.5 一直吹 → 太大太頻繁 → 0.25 偶爾一陣 → 換亮一點的音色後 0.15 → 使用者：還是有點大聲 → 0.1）
    windEvery: [30, 60],       // 隔幾秒吹一陣風（從上一陣結束算起；風變長了，間隔也拉長，才不會一直在吹）
    windLen: [14, 28],         // 一陣風吹幾秒（原本 5～9 秒，使用者：太短、來得突然又停得突然）
    windHigh: 2.0,             // 飛到最高時，風聲是地面附近的幾倍大
    windTone: 2000,            // 風的音色（Hz）：留到多高的頻率。參考錄音「吹きすさぶ」150～2000 Hz 差不多一樣強、再往上越來越弱（第一版只集中在 360 Hz，太悶）
    leaves: 0.28,              // 樹葉的沙沙聲（原本 0.35）：跟著風一起，有風才響；聲音從最近的那棵大樹傳來（越近越大聲）
    creak: 0,                  // 廢墟嘎吱聲（門被推開的「咿——」）。使用者覺得有點可怕，先關掉；想加回來改成 0.35
    creakEvery: [12, 30],      // 隔幾秒嘎吱一次（風大的時候比較快）
    drip: 0.22,                // 地底滴水聲（照使用者第二個參考範例「寧靜水滴聲」重做）
    dripEvery: [15, 35],       // 隔幾秒滴一下（使用者：偶爾有就好 → 6～16 秒 → 再拉長，不會隨時都有水在滴）
    dripPair: 0.15,            // 有多少機會連著滴兩下（原本 0.3）
    dripCave: 1.0,             // 水滴後面那段很長、很暗的洞穴回音（參考「恐怖水滴聲」的陰森感；使用者：一點點就好、不要太大聲）。0.35 時使用者聽不到，調大
    dripEcho: 2.5,             // 水滴的回音是其他聲音的幾倍（參考「恐怖水滴聲」：水滴後面有很長的洞穴回音，聽起來才像在洞裡滴進水裡）
    rumble: 0.08,               // 背景的低沉轟鳴（參考「外気」「ゴゴゴ激しい地鳴り音」）：一直都在、很小聲
    rumbleCave: 1.7,           // 地底的轟鳴是地面的幾倍，而且比較粗（像地鳴り的「ゴゴゴ」）
    machine: 0.035,            // 地底的機器運轉聲：廢棄的冷卻設備好像還在轉，很小聲（只在地底）
    machinePitch: 55,          // 機器的基本音高（Hz）。很低，筆電喇叭放不出來，但泛音（110、165、220…Hz）聽得到，耳朵會自己補出低音
    groundLeaves: 0.12,        // 地上的落葉＋草叢聲（參考「木枯らし」「草むらガサゴソ」）：跟著風一起，飛得越低越清楚
    water: 0.15,               // 地底很細微的水面晃動聲：很多很小的氣泡聲（見 waterSurfaceBuffer）。每個小氣泡大約是水滴的十分之一大
  },

  // 自己的行為：沒人操作時自己探索、天快亮時自己找地方躲起來
  autonomy: {
    enabled: true,
    idleDelay: 10,             // 幾秒沒按鍵，牠就開始自己探索
    linger: [6, 10],           // 到了一個地方，停下來看幾秒（同時降低高度撒孢子）
    sowBoost: 8,               // 停下來時撒孢子的量是平常的幾倍
    sowHeight: 2.0,            // 停下來撒孢子時，降到離下面多高
    seekHour: 4.5,             // 幾點開始找地方躲（6 點天亮；一天 20 分鐘時，大約有 75 秒可以飛過去）
    seekTimeout: 45,           // 找躲藏點最多花幾秒，超過就原地睡
    giveUpAfter: 25,           // 一個探索目標飛了幾秒還到不了，就換一個（遠的地方會依距離多給一點時間）
  },
  // 孢子落地長出的真菌：人類的廢墟慢慢被發光的菌斑覆蓋
  // 輻射（使用者的設定：牠會發光，是因為和牠共生的真菌會發光；真菌的能量來源是輻射）
  //   輻射源在冷卻池的燃料架、4 號反應爐（拱頂下面）、其他反應爐（位置由 Rust 算好，見 power_plant.rs）
  radiation: {
    background: 0.03,          // 到處都有的一點點輻射
    energyUp: 0.05,            // 待在輻射強的地方，身上真菌的能量（光）每秒充多少（乘上輻射強度）
    energyDown: 0.0025,        // 離開輻射源，能量每秒掉多少
    minGlow: 0.45,             // 能量用完時，光剩幾成
    fungusGrowth: [0.4, 2.4],  // 真菌長大的速度：輻射 0 → 1 時的倍數
    fungusGlow: [0.65, 1.9],   // 真菌的亮度：輻射 0 → 1 時的倍數
  },

  // 生命循環（使用者的設定）：會長大、變老、死去；死在哪裡就在那裡化成一片真菌，最大的孩子接下牠的光
  life: {
    lifespanDays: 20,          // 自然的壽命（遊戲裡的天數；一天 = dayNight.dayLength 秒，按 T 快轉也會加快）
    oldAt: 0.6,                // 活到壽命的幾成開始變老（光變暗、飛得慢）
    fastSeconds: 45,           // 按 G 快速變老：大約幾秒走完一生
    dyingTime: 9,              // 臨終：光閃幾下 → 掉到地上 → 翅膀垂下來、光慢慢熄滅（秒）
    fallAt: 2.5,               // 臨終開始幾秒後掉下去
    passTime: 6,               // 躺在地上、真菌開始長出來，然後孩子接手（秒）
    restTime: 90,              // 孩子接手後，身體留在原地多久（真菌在旁邊慢慢長大）
    sinkTime: 240,             // 接著用多久慢慢沉進土裡（回歸土地；使用者：不要突然縮小消失）
    growTime: 8,               // 接手的孩子長成成體要幾秒
    bloom: 9,                  // 死去的地方長出幾片真菌
  },

  // 天氣：偶爾下雨（按 Y 也可以切換）。下雨時生物會找地方躲雨，真菌變得更亮（使用者的設定）
  weather: {
    every: [360, 720],         // 多久下一場雨（秒）
    length: [100, 200],        // 一場雨下多久（秒）
    fade: 10,                  // 雨慢慢變大、慢慢變小（秒）
    drops: 7000,               // 雨絲的數量
    box: 36,                   // 鏡頭周圍多大的範圍有雨絲（公尺）
    dryTime: 90,               // 雨停之後，地面多久乾
    fogMul: 2.4,               // 下雨時霧濃幾倍
    shelterAt: 0.35,           // 雨大到多少時去躲雨
    fungusBoost: 0.6,          // 下雨時真菌亮多少
    sound: 0.22,               // 雨聲的音量
  },

  fungus: {
    chance: 0.5,               // 每顆落地的孢子長出真菌的機率
    max: 600,                  // 最多幾片
    mergeDist: 0.7,            // 落在已經有真菌的地方附近，就讓那一片長大
    startSize: [0.3, 0.5],     // 剛長出來的大小（半徑）
    growPerSpore: 0.1,         // 每多一顆孢子，那一片長大多少
    maxSize: 1.8,
    growSpeed: 0.08,           // 長大的速度
    glow: 0.9,                 // 夜裡的亮度
    dayGlow: 0.25,             // 白天看起來的亮度
  },

  // 孢子：生物飛行時幫真菌散播
  spores: {
    max: 500,
    hoverRate: 0.5,            // 漂浮時每秒平均掉幾顆
    flyRate: 4.0,              // 飛行時每秒平均掉幾顆（脈動時更多）
    life: [8, 14],             // 存在幾秒
    gravity: 0.24,             // 落下的速度（太慢的話孢子還沒落地就熄了，長不出真菌）
    drag: 0.7,                 // 空氣阻力：越大掉得越慢
    size: 0.045,
  },
};

// ---------------------------------------------------------------------
//  小型矩陣工具（4x4，column-major，與 WebGL 相同）
// ---------------------------------------------------------------------
const Mat = {
  ident() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    return o;
  },
  chain(...ms) { return ms.reduce((acc, m) => Mat.mul(acc, m)); },
  translate(x, y, z) { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]); },
  scale(s) { return new Float32Array([s,0,0,0, 0,s,0,0, 0,0,s,0, 0,0,0,1]); },
  rotX(r) { const c = Math.cos(r), s = Math.sin(r); return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]); },
  rotY(r) { const c = Math.cos(r), s = Math.sin(r); return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]); },
  rotZ(r) { const c = Math.cos(r), s = Math.sin(r); return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]); },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
  },
  lookAt(eye, target, up) {
    const z = norm(sub(eye, target)), x = norm(cross(up, z)), y = cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,  x[1], y[1], z[1], 0,  x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
    ]);
  },
  apply(m, p) {
    return [
      m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12],
      m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13],
      m[2]*p[0] + m[6]*p[1] + m[10]*p[2] + m[14],
    ];
  },
};
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
const lerp = (a, b, t) => a + (b - a) * t;
const deg = (d) => d * Math.PI / 180;
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// ---------------------------------------------------------------------
//  著色器
// ---------------------------------------------------------------------
const MAIN_VS = `#version 300 es
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_nrm;
layout(location=2) in vec2 a_uv;
layout(location=3) in float a_w;
uniform mat4 u_model, u_view, u_proj;
uniform int u_mat;
uniform float u_sway, u_lift, u_breath, u_bend;
// 睡覺時翅膀包住身體
uniform mat4 u_rootModel;
uniform float u_fold, u_side;
uniform vec4 u_body;                 // (半長, 最粗半徑, 尾巴收尖, 正規化係數)
uniform float u_bodyFlat, u_tailLift, u_wrapFrom, u_wrapTo, u_wingSpan, u_wrapGap, u_wrapAngle;
// 尾巴觸手的飄動：(波動相位, 波動幅度, 轉彎甩動, 下垂量)
uniform vec4 u_tendril;
// 分光時尾巴伸過去：末端要多移動多少（身體自己的座標），越往末端彎得越多（只用來補最後一點點距離）
uniform vec3 u_reach;
// 分光時尾巴捲起來：(總共彎幾度[弧度], 往哪個方向彎[弧度，身體的左右/上下平面], 尾巴長度, 伸長幾倍[0 = 不捲])。
// 尾巴是柔軟的：整條均勻地伸長一點再捲過去（不是只把末端拉過去，那樣中間會變成一條硬硬的直線）
// 像真的捲起來一樣，從根部到末端畫出一道平順的弧（不是把末端直直拉過去）
uniform vec4 u_curl; uniform vec3 u_curlRoot;
out vec3 v_wpos; out vec3 v_nrm; out vec2 v_uv; out vec3 v_lpos;

// 觸手上一點的飄動（JS 的 tendrilWorld 用同一個公式算孢子囊的位置）
//   t = 在觸手上的位置（0 根部 → 1 末端），idx = 第幾條
// 把尾巴上的一點沿著「固定彎曲度的弧」捲起來（尾巴原本沿著 -z 往後伸）
vec3 curlTail(vec3 p) {
  vec3 o = p - u_curlRoot;
  float d0 = max(-o.z, 0.0);
  vec3 resid = o - vec3(0.0, 0.0, -d0);
  float d = d0 * u_curl.w;                       // 整條均勻伸長
  float k = u_curl.x / (u_curl.z * u_curl.w);
  vec2 dir = vec2(cos(u_curl.y), sin(u_curl.y));
  vec3 bent = abs(k) < 1e-3 ? vec3(0.0, 0.0, -d) : vec3(dir * (1.0 - cos(k * d)) / k, -sin(k * d) / k);
  return u_curlRoot + bent + resid;
}
vec3 tendrilWave(float t, float idx) {
  float ph = u_tendril.x - t * 3.0 + idx * 1.7;
  float amp = u_tendril.y * t * t;
  return vec3(sin(ph) * amp + u_tendril.z * t * t, cos(ph * 0.8 + idx) * amp * 0.6, 0.0);
}

// 身體在 z 處的半徑（和 Rust 的水滴輪廓同一個公式）
float bodyRadiusAt(float z) {
  float th = acos(clamp(-z / u_body.x, -1.0, 1.0));
  return sin(th) * pow(sin(th * 0.5), u_body.z) / u_body.w * u_body.y;
}

// 把翅膀上的一點「貼」到身體外面：展向 → 沿著身體從尾端往頭（倒掛時往下垂），弦向 → 從背脊繞過側面到肚子
void wrapWing(vec3 lp, out vec3 pos, out vec3 nrm) {
  float span = abs(lp.x);
  float z = mix(u_wrapFrom, u_wrapTo, clamp(span / u_wingSpan, 0.0, 1.0));
  float R = bodyRadiusAt(z) + u_wrapGap + 0.25 * max(lp.y, 0.0);
  float arc = 0.32 - lp.z;                       // 從翅膀前緣量起的距離
  float th = min(0.2 + 0.85 * arc / max(R, 0.12), u_wrapAngle); // 從背脊往肚子繞的角度
  float t = clamp(-z / u_body.x, 0.0, 1.0);
  pos = vec3(u_side * R * sin(th), R * cos(th) * u_bodyFlat + u_tailLift * t * t, z);
  nrm = vec3(u_side * sin(th), cos(th), 0.0);
}

void main() {
  vec3 p = a_pos;
  v_lpos = a_pos;
  if (u_mat == 0 || u_mat == 3 || u_mat == 6) {   // 身體、菌絲、感光點：呼吸般的膨脹 + 擺尾
    p.xy *= 1.0 + u_breath * (1.0 - a_w);
    p.x += u_sway * a_w;
    p.y += u_lift * a_w;
  } else if (u_mat == 5) {          // 尾巴觸手：根部跟著尾巴擺，越往末端飄得越多
    float t = fract(a_uv.y);
    p += vec3(u_sway, u_lift, 0.0) * a_w + tendrilWave(t, floor(a_uv.y));
    if (u_curl.w > 0.0) p = curlTail(p);
    p += u_reach * (t * t * (3.0 - 2.0 * t));
  } else if (u_mat == 1 || u_mat == 4) {   // 翅膀與翅膀上的光點：翅尖因慣性彎曲
    p.y += u_bend * a_w * a_w;
  }
  vec4 w = u_model * vec4(p, 1.0);
  if (u_mat == 5) w.y -= u_tendril.w * pow(fract(a_uv.y), 2.0);   // 觸手受重力往下垂（世界的「下」）
  vec3 n = mat3(u_model) * a_nrm;
  if ((u_mat == 1 || u_mat == 4) && u_fold > 0.0) {
    vec3 fp, fn;
    wrapWing(a_pos, fp, fn);
    w = mix(w, u_rootModel * vec4(fp, 1.0), u_fold);
    n = normalize(mix(n, mat3(u_rootModel) * fn, u_fold));
  }
  v_wpos = w.xyz;
  v_nrm = n;
  v_uv = a_uv;
  gl_Position = u_proj * u_view * w;
}`;

const MAIN_FS = `#version 300 es
precision highp float;
precision highp int;
in vec3 v_wpos; in vec3 v_nrm; in vec2 v_uv; in vec3 v_lpos;
uniform int u_mat;
uniform float u_spotRoot, u_rootBlend, u_strandBright, u_foldOpacity, u_tendrilBright, u_eyeGlow;
uniform vec2 u_share;                 // 分光時尾巴上流動的光：(在尾巴上的位置 0 根部 → 1 末端, 亮度)
uniform vec3 u_camPos, u_corePos, u_lightDir;
uniform vec3 u_bodyColor, u_coreColor, u_wingColor;
uniform float u_coreI, u_alpha;
uniform float u_phase, u_time, u_fly, u_pulseBase, u_pulseAmp, u_breatheSpeed, u_breathePhase, u_glowScale;
uniform float u_flySpeed, u_hoverSpeed, u_pulseFreq, u_pulsePhase, u_pulseSharp, u_fade;
out vec4 o;

// 某個位置的能量強度：核心在 dist = 0，越遠的地方脈動越晚抵達。
// 公式與 JS 裡核心的亮度完全相同，所以光是從核心「流出去」的。
float energyAt(float dist) {
  float lagPhase = dist / u_flySpeed * 6.2832 * u_pulseFreq;
  float flyW = pow(0.5 - 0.5 * sin(u_pulsePhase - lagPhase), u_pulseSharp);
  float hovW = 0.5 + 0.5 * sin(u_breathePhase - dist / u_hoverSpeed * u_breatheSpeed);
  return mix(hovW, flyW, u_fly);
}

// 薄膜干涉的彩虹色（肥皂泡、昆蟲翅膀那種）
vec3 film(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }

void main() {
  vec3 N = normalize(v_nrm);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(u_camPos - v_wpos);
  vec3 L = normalize(u_lightDir);
  vec3 H = normalize(L + V);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.2);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 90.0);
  float d = length(u_corePos - v_wpos);
  float coreLight = u_coreI / (1.0 + 7.0 * d * d);

  if (u_mat == 2) {                    // 核心：自己發光
    vec3 c = u_coreColor * (0.45 + 0.45 * u_coreI) + vec3(1.0) * pow(ndv, 3.0) * 0.3 * u_coreI;
    o = vec4(c, 1.0);
    return;
  }

  if (u_mat == 4) {                    // 翅膀上的光點與小菌絲
    float span = abs(v_lpos.x);
    float rootFade = smoothstep(u_rootBlend * 0.35, u_rootBlend, span);
    float dist = u_spotRoot + v_uv.x;    // 能量：核心 → 翅根 → 光點 → 沿小菌絲往外
    // 平常只留一點微光，能量波經過的時候才亮起來
    float I = energyAt(dist) * exp(-span * 0.22) * u_glowScale;
    vec3 col; float a;
    if (v_uv.y >= 0.0) {                 // 光點：小亮點 + 柔和光暈
      float r = v_uv.y;
      float aa = fwidth(r) + 1e-4;
      float dotC = 1.0 - smoothstep(0.33 - aa, 0.33 + aa, r);
      float halo = exp(-r * r * 9.0) * (1.0 - r);
      col = u_coreColor * (0.25 + 1.6 * I) * dotC + vec3(1.0) * 0.3 * I * dotC + u_coreColor * halo * I * 0.8;
      a = dotC * (0.1 + 0.85 * I) + halo * I * 0.35;
    } else {                             // 小菌絲：淡淡的，越往末端越淡
      float t = -v_uv.y - 1.0;
      float fade = 1.0 - smoothstep(0.2, 1.0, t);
      col = u_coreColor * (0.3 + 1.4 * I);
      a = u_strandBright * (0.05 + 0.85 * I) * fade;
    }
    o = vec4(col, clamp(a * rootFade, 0.0, 1.0));
    return;
  }

  if (u_mat == 5) {                    // 尾巴觸手：和身體一樣的半透明質感（像身體延伸出去），能量淡淡流到末端的孢子囊
    float t = fract(v_uv.y);
    float dist = v_uv.x;
    float I = (u_pulseBase * 0.5 + u_pulseAmp * energyAt(dist)) * exp(-(dist - 1.2) * u_fade * 0.5);
    float bulb = smoothstep(0.84, 0.9, t);
    vec3 base = u_bodyColor * (0.18 + 0.55 * diff);
    vec3 col = base * (0.35 + 1.3 * fres) + film(fres * 1.2 + 0.15) * 0.22 * fres + vec3(1.0) * spec * 0.7
             + u_coreColor * (coreLight * 1.3 + (0.15 + 0.6 * I) * (0.3 + bulb));
    float a = 0.05 + 0.55 * fres + 0.35 * coreLight + spec * 0.5 + (0.1 + 0.3 * I) * (0.3 + bulb);
    float band = u_share.y * exp(-pow((t - u_share.x) * 6.0, 2.0));   // 分光：一團光沿著尾巴流過去
    col += u_coreColor * band * 4.5;                       // 尾巴很細，光要夠亮才看得出在流動
    a += band * 0.9;
    o = vec4(col * u_tendrilBright, clamp(a, 0.0, 1.0));
    return;
  }

  if (u_mat == 6) {                    // 感光點：單色藍綠色的小小光點，中間亮、往外柔和地淡出
    float r = v_uv.x;
    float I = u_eyeGlow * (0.6 + 0.4 * energyAt(0.1));
    float dotA = 1.0 - smoothstep(0.35, 1.0, r);
    o = vec4(u_coreColor * (0.4 + 0.8 * I), clamp(dotA * (0.25 + 0.6 * I), 0.0, 1.0));
    return;
  }

  if (u_mat == 3) {                    // 菌絲：能量沿著它從核心往外流
    float dist = v_uv.x;
    float wave = energyAt(dist);
    float I = (u_pulseBase * 0.5 + u_pulseAmp * wave) * exp(-dist * u_fade);
    vec3 col = u_coreColor * (0.18 + 1.1 * I) + vec3(1.0) * 0.12 * I * I;
    float a = 0.22 + 0.75 * I;
    o = vec4(col, clamp(a, 0.0, 1.0));
    return;
  }

  if (u_mat == 0) {                    // 身體：像玻璃 / 水母，邊緣較實、中間通透
    vec3 base = u_bodyColor * (0.18 + 0.55 * diff);
    vec3 irid = film(fres * 1.2 + 0.15) * 0.22 * fres;
    vec3 col = base * (0.35 + 1.3 * fres) + irid + u_coreColor * coreLight * 1.3 + vec3(1.0) * spec * 0.7 * u_alpha;
    float a = 0.05 + 0.55 * fres + 0.35 * coreLight + spec * 0.5 * u_alpha;
    o = vec4(col, clamp(a * u_alpha, 0.0, 1.0));
    return;
  }

  // 翅膀：乾淨的薄膜（光點和小菌絲另外畫在上面）
  float s = v_uv.x, v = v_uv.y;
  float edge = smoothstep(0.93, 1.0, v) * 0.6 + smoothstep(0.04, 0.0, v) * 0.3 + smoothstep(0.97, 1.0, s) * 0.4;

  // 能量從核心經過翅根，再沿著翅膀往翅尖傳
  float span = abs(v_lpos.x);
  float rootFade = smoothstep(u_rootBlend * 0.35, u_rootBlend, span);   // 翅根融進身體

  vec3 membrane = u_wingColor * (0.25 + 0.45 * diff) + film(fres * 1.6 + s * 0.7) * 0.32;
  vec3 col = membrane + u_coreColor * coreLight * 0.8 + vec3(1.0) * spec * 0.3;
  float a = 0.06 + 0.2 * fres + edge * 0.35 + spec * 0.12 + coreLight * 0.15;
  o = vec4(col, clamp(a * u_alpha * rootFade * u_foldOpacity, 0.0, 0.92));
}`;

const GLOW_VS = `#version 300 es
layout(location=0) in vec2 a_corner;
uniform vec3 u_center; uniform float u_size; uniform mat4 u_view, u_proj;
out vec2 v_c;
void main() {
  v_c = a_corner;
  vec4 c = u_view * vec4(u_center, 1.0);
  c.xy += a_corner * u_size;
  c.z += u_size * 0.3;                 // 往鏡頭拉近一點，不會被身體擋住，但會被前面的牆擋住
  gl_Position = u_proj * c;
}`;
const GLOW_FS = `#version 300 es
precision highp float;
in vec2 v_c; uniform vec3 u_color; uniform float u_int; out vec4 o;
void main() {
  float r2 = dot(v_c, v_c);
  float g = (exp(-r2 * 14.0) * 0.6 + exp(-r2 * 3.2) * 0.2) * u_int * clamp(1.0 - r2, 0.0, 1.0);
  o = vec4(u_color * g, 1.0);
}`;

const BG_VS = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
// 天空：顏色隨時間變化；夜裡是沒有光害的星空和銀河，白天有太陽（鏡頭轉動時天空跟著轉）
const BG_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform vec3 u_camF, u_camR, u_camU;      // 鏡頭的前、右、上
uniform float u_tanH, u_aspect, u_time;
uniform vec3 u_top, u_horizon, u_sunDir, u_moonDir, u_twiColor;
uniform float u_day, u_twi, u_stars;

float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// 一層星星：把天空切成小格子，每格有一定機會放一顆星
float starLayer(vec3 d, float scale, float chance, float size) {
  vec3 p = d * scale;
  vec3 c = floor(p);
  if (hash3(c) > chance) return 0.0;
  vec3 sp = normalize(c + 0.5 + (vec3(hash3(c + 1.7), hash3(c + 3.1), hash3(c + 5.3)) - 0.5) * 0.7) * scale;
  float dist = length(p - sp);
  float bright = 0.35 + 0.65 * hash3(c + 9.1);
  float twinkle = 0.75 + 0.25 * sin(u_time * (1.5 + 3.0 * hash3(c + 4.4)) + hash3(c) * 40.0);
  return smoothstep(size, 0.0, dist) * bright * twinkle;
}

void main() {
  vec2 ndc = v_uv * 2.0 - 1.0;
  vec3 d = normalize(u_camF + u_camR * ndc.x * u_tanH * u_aspect + u_camU * ndc.y * u_tanH);
  float up = max(d.y, 0.0);
  vec3 c = mix(u_horizon, u_top, pow(up, 0.55));

  // 黃昏、黎明：太陽那一側的地平線染成橘紅
  vec2 hz = normalize(d.xz + 1e-5), sz = normalize(u_sunDir.xz + 1e-5);
  float toward = pow(max(dot(hz, sz), 0.0), 2.0);
  c += u_twiColor * u_twi * exp(-up * 5.0) * (0.25 + 0.75 * toward);

  // 星星和銀河：只有夜裡看得到，靠近地平線被霧氣遮住
  float night = u_stars * (1.0 - u_day) * smoothstep(-0.02, 0.18, d.y);
  if (night > 0.001) {
    float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.55, 0.76))) / 0.2, 2.0));
    float cloud = noise3(d * 7.0) * 0.6 + noise3(d * 19.0) * 0.4;
    vec3 milky = vec3(0.1, 0.11, 0.15) * band * smoothstep(0.35, 0.8, cloud);
    float st = starLayer(d, 140.0, 0.05 + 0.08 * band, 0.2) * 0.9
             + starLayer(d, 70.0, 0.012, 0.16) * 1.6
             + starLayer(d, 260.0, 0.06 * band, 0.25) * 0.5;
    c += (milky + vec3(0.85, 0.9, 1.0) * st) * night;
  }

  // 月亮（夜裡）和太陽（白天）
  float md = dot(d, u_moonDir);
  float moonUp = smoothstep(-0.05, 0.05, u_moonDir.y) * (1.0 - u_day * 0.85);
  c += vec3(0.8, 0.83, 0.9) * smoothstep(0.99962, 0.9998, md) * moonUp;
  c += vec3(0.25, 0.3, 0.4) * pow(max(md, 0.0), 400.0) * 0.5 * moonUp;
  float sd = dot(d, u_sunDir);
  float sunUp = smoothstep(-0.08, 0.04, u_sunDir.y);
  c += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9996, sd) * sunUp * 2.0;
  c += vec3(1.0, 0.85, 0.6) * (pow(max(sd, 0.0), 60.0) * 0.35 + pow(max(sd, 0.0), 6.0) * 0.08) * sunUp;
  o = vec4(c, 1.0);
}`;

// 背景微光粒子：在鏡頭周圍的一個箱子裡循環，飛多遠都看得到
const MOTE_VS = `#version 300 es
layout(location=0) in vec4 a_mote;   // xyz + 隨機種子
uniform mat4 u_view, u_proj; uniform float u_time, u_scale, u_night; uniform vec3 u_center;
out float v_a;
void main() {
  float sd = a_mote.w;
  vec3 p = a_mote.xyz + vec3(sin(u_time * 0.13 + sd * 6.0), sin(u_time * 0.09 + sd * 11.0), cos(u_time * 0.11 + sd * 4.0)) * 0.35;
  vec3 box = vec3(26.0, 14.0, 26.0);
  p = u_center + mod(p - u_center + box * 0.5, box) - box * 0.5;
  vec3 q = abs(p - u_center) / (box * 0.5);
  float edge = 1.0 - smoothstep(0.7, 1.0, max(q.x, max(q.y, q.z)));
  vec4 vp = u_view * vec4(p, 1.0);
  gl_Position = u_proj * vp;
  gl_PointSize = u_scale * (0.6 + sd) / max(-vp.z, 0.5);
  v_a = edge * (0.35 + 0.65 * fract(sd * 7.3)) * (0.6 + 0.4 * sin(u_time * (0.5 + sd) + sd * 20.0)) * mix(0.15, 1.0, u_night);
}`;
const MOTE_FS = `#version 300 es
precision highp float;
in float v_a; out vec4 o;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float g = exp(-dot(c, c) * 3.5) * v_a * 0.3;
  o = vec4(vec3(0.5, 0.9, 0.85) * g, 1.0);
}`;

// 卵：半透明的殼，裡面有一顆會脈動的小光核（從成體核心分出來的）和微弱的菌絲
// 快孵化時光核越來越亮、殼會微微顫動。kind = 1 是正在從成體身上分出去的光球
const EGG_VS = `#version 300 es
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 i_pos;
layout(location=2) in vec4 i_info;        // 半徑、種子、孵化進度（0～1）、種類（0 卵 / 1 光球）
uniform mat4 u_view, u_proj; uniform float u_time;
out vec3 v_w, v_n, v_c; out vec4 v_info;
void main() {
  float r = i_info.x * (1.0 + 0.15 * i_info.z);
  float shake = smoothstep(0.88, 1.0, i_info.z) * 0.06 * sin(u_time * 14.0 + i_info.y * 30.0);
  r *= 1.0 + shake;
  vec3 stretch = a_pos * vec3(1.0, 1.15, 1.0);                       // 稍微長一點，像一顆卵
  v_w = i_pos + stretch * r;
  v_n = normalize(a_pos); v_c = i_pos; v_info = i_info;
  gl_Position = u_proj * u_view * vec4(v_w, 1.0);
}`;
const EGG_FS = `#version 300 es
precision highp float;
in vec3 v_w, v_n, v_c; in vec4 v_info; out vec4 o;
uniform vec3 u_camPos, u_shell, u_core; uniform float u_time;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  float prog = v_info.z, seed = v_info.y, r = v_info.x;
  vec3 V = normalize(u_camPos - v_w);
  vec3 N = normalize(v_n);
  if (dot(N, V) < 0.0) N = -N;
  float fres = pow(1.0 - abs(dot(N, V)), 2.5);
  // 視線離卵中心多近 → 裡面的光核
  vec3 rd = -V;
  vec3 oc = v_c - u_camPos;
  float closest = length(oc - rd * dot(oc, rd)) / r;
  float beat = 0.5 + 0.5 * sin(u_time * mix(1.2, 4.0, prog * prog) + seed * 20.0);
  float nucleus = exp(-closest * closest * 9.0) * (0.35 + 0.5 * prog + 0.3 * beat);
  // 微弱的菌絲（卵裡本來就有）
  float line = 1.0 - smoothstep(0.0, 0.07, abs(n3(v_n * 3.2 + seed * 9.0) - 0.5));
  float hyphae = line * (0.25 + 0.5 * prog) * (0.6 + 0.4 * beat);
  if (v_info.w > 0.5) {                                                  // 分出去中的光球：中間最亮、邊緣柔和
    float edge = 1.0 - fres;
    o = vec4(u_core * (0.5 + 1.0 * edge) * (0.8 + 0.4 * beat), clamp(0.15 + 0.85 * edge * edge, 0.0, 1.0));
    return;
  }
  vec3 col = u_shell * (0.15 + 0.6 * fres) + u_core * (nucleus * 1.4 + hyphae * 0.5);
  float a = 0.18 + 0.55 * fres + nucleus * 0.6 + hyphae * 0.3;
  o = vec4(col, clamp(a, 0.0, 1.0));
}`;

// 冷卻池的水：人類離開很久了，池水還留著一點餘溫，發出淡淡的藍光
// （真實的核燃料冷卻池裡，水會發出藍色的「契忍可夫輻射」光）
const WATER_VS = `#version 300 es
layout(location=0) in vec2 a_corner;
uniform mat4 u_view, u_proj; uniform vec4 u_rect; uniform float u_y;
out vec3 v_w;
void main() {
  vec2 t = a_corner * 0.5 + 0.5;
  v_w = vec3(mix(u_rect.x, u_rect.y, t.x), u_y, mix(u_rect.z, u_rect.w, t.y));
  gl_Position = u_proj * u_view * vec4(v_w, 1.0);
}`;
const WATER_FS = `#version 300 es
precision highp float;
in vec3 v_w; out vec4 o;
uniform vec3 u_camPos, u_glow, u_corePos, u_coreColor, u_fogC; uniform float u_time, u_coreI, u_clear, u_fogD; uniform vec4 u_rect;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 p = v_w.xz;
  // 水面的小波紋（兩層往不同方向慢慢流）
  float w1 = vnoise(p * 1.3 + vec2(u_time * 0.12, u_time * 0.05));
  float w2 = vnoise(p * 2.7 - vec2(u_time * 0.07, u_time * 0.11));
  float caustic = pow(1.0 - abs(w1 + w2 - 1.0), 6.0) * 0.6;
  // 水很清：往正下方看幾乎透明（看得到池底），斜斜看過去越來越像一面鏡子（菲涅耳）
  vec3 V = normalize(u_camPos - v_w);
  float fres = pow(1.0 - max(V.y, 0.0), 3.0);
  vec3 col = u_glow * (0.25 + 0.5 * caustic);
  col += vec3(0.3, 0.75, 0.95) * fres * 0.16;
  float a = mix(u_clear, 0.5, fres) + 0.1 * caustic;      // 斜斜看也不要太像鏡子，水裡的藍光才透得出來
  // 生物飛近時，牠的光倒映在水面上
  vec3 L = u_corePos - v_w;
  col += u_coreColor * u_coreI * 0.6 / (1.0 + dot(L, L) * 0.25) * (0.6 + 0.4 * caustic);
  // 遠處的水面沒入地底的黑霧
  float f = 1.0 - exp(-length(u_camPos - v_w) * u_fogD);
  col = mix(col, u_fogC, f);
  a = mix(a, 1.0, f);
  o = vec4(col, min(a, 1.0));
}`;

// 真菌：貼在表面上的一片發光菌斑（菌絲網 + 幾顆小菇），會呼吸般明滅；生物靠近時亮起來
const FUNGUS_VS = `#version 300 es
layout(location=0) in vec2 a_corner;
layout(location=1) in vec3 a_pos;
layout(location=2) in vec3 a_n;
layout(location=3) in vec3 a_info;     // 大小、種子、亮度（輻射越強越亮）
uniform mat4 u_view, u_proj;
out vec2 v_c; out float v_seed; out vec3 v_w; out float v_bright;
void main() {
  vec3 n = normalize(a_n);
  vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n, t);
  float r = a_info.x * 1.3;
  vec3 w = a_pos + n * 0.08 + (t * a_corner.x + b * a_corner.y) * r;
  v_c = a_corner; v_seed = a_info.y; v_w = w; v_bright = a_info.z;
  gl_Position = u_proj * u_view * vec4(w, 1.0);
}`;
const FUNGUS_FS = `#version 300 es
precision highp float;
in vec2 v_c; in float v_seed; in vec3 v_w; in float v_bright; out vec4 o;
uniform vec3 u_color, u_corePos; uniform float u_time, u_glow, u_coreI;
// FIXED(D13): 原本用 sin 做雜湊，有些顯示卡算大數字的 sin 不精確，真菌上出現一格一格的雜點；改用不用 sin 的雜湊
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float r = length(v_c);
  if (r > 1.0) discard;
  vec2 q = v_c * 3.0 + v_seed * 17.0;
  float edge = smoothstep(1.0, 0.25, r + (vnoise(q * 0.8) - 0.5) * 0.45);          // 邊緣不規則
  float net = 1.0 - smoothstep(0.0, 0.07, abs(vnoise(q) - 0.5));                     // 菌絲網
  net += 0.6 * (1.0 - smoothstep(0.0, 0.05, abs(vnoise(q * 2.3 + 5.0) - 0.5)));
  float caps = 0.0;                                                                    // 幾顆小菇的發光頭
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 c = (vec2(h21(vec2(v_seed, fi)), h21(vec2(fi, v_seed))) - 0.5) * 1.3;
    caps += exp(-dot(v_c - c, v_c - c) * 220.0) * (0.5 + h21(vec2(fi * 3.1, v_seed)));
  }
  float breathe = 0.7 + 0.3 * sin(u_time * 0.8 + v_seed * 40.0);
  float near = exp(-dot(v_w - u_corePos, v_w - u_corePos) / 18.0) * (0.6 + u_coreI);  // 生物靠近時亮起來
  float g = (net * 0.35 * edge + caps * 1.4 + edge * 0.08) * breathe * u_glow * v_bright * (1.0 + 1.5 * near);
  o = vec4(u_color * g, 1.0);
}`;

// 雨絲：鏡頭周圍一個大方塊裡的很多條短線，一直往下掉，掉出方塊就從上面再出現（不用存每一滴的位置）
const RAIN_VS = `#version 300 es
uniform mat4 u_view, u_proj; uniform vec3 u_cam; uniform float u_time, u_box;
out float v_e; out float v_d;
uint hashU(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
float rnd(uint x) { return float(hashU(x) & 0xffffffU) / 16777215.0; }
void main() {
  uint id = uint(gl_VertexID / 2);
  float e = float(gl_VertexID % 2);
  vec3 r = vec3(rnd(id * 3u), rnd(id * 3u + 1u), rnd(id * 3u + 2u));
  float fall = 8.0 + 4.0 * rnd(id * 7u + 5u);                 // 每秒掉幾公尺
  vec3 p = r * u_box + vec3(-1.2, -fall, -0.4) * u_time;      // 稍微斜斜的
  vec3 origin = u_cam - u_box * 0.5;
  p = origin + mod(p - origin, u_box);
  vec3 w = p + vec3(0.12, 1.0, 0.04) * (0.55 + 0.4 * r.y) * e;  // 一條雨絲的長度（往上畫）
  v_e = e; v_d = distance(w, u_cam);
  gl_Position = u_proj * u_view * vec4(w, 1.0);
}`;
const RAIN_FS = `#version 300 es
precision highp float;
in float v_e; in float v_d; out vec4 o;
uniform vec3 u_color; uniform float u_rain, u_box;
void main() {
  float a = u_rain * 0.32 * (0.35 + 0.65 * v_e) * smoothstep(u_box * 0.5, u_box * 0.25, v_d) * smoothstep(0.3, 1.5, v_d);
  if (a < 0.003) discard;
  o = vec4(u_color, a);
}`;

// 環境：地面、廢墟、工廠、冷卻塔、草、藤、鐵絲網、警告牌
const ENV_VS = `#version 300 es
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_nrm;
layout(location=2) in vec2 a_uv;
layout(location=3) in float a_w;
layout(location=4) in vec3 a_col;
uniform mat4 u_view, u_proj; uniform float u_time, u_wind;
out vec3 v_wpos; out vec3 v_nrm; out vec2 v_uv; out vec3 v_col; out float v_w;
void main() {
  vec3 p = a_pos;
  if (a_w > 0.0) {                      // 草和藤被風吹動
    float ph = u_time * 1.3 + p.x * 0.35 + p.z * 0.27;
    p.x += sin(ph) * a_w * u_wind;
    p.z += cos(ph * 0.8) * a_w * u_wind * 0.7;
  }
  v_wpos = p; v_nrm = a_nrm; v_uv = a_uv; v_col = a_col; v_w = a_w;
  gl_Position = u_proj * u_view * vec4(p, 1.0);
}`;
const ENV_FS = `#version 300 es
precision highp float;
precision highp int;
in vec3 v_wpos; in vec3 v_nrm; in vec2 v_uv; in vec3 v_col; in float v_w;
uniform int u_mat;                        // 0 一般、1 鐵絲網、2 警告牌
uniform vec3 u_camPos, u_moonDir, u_moonColor, u_skyAmb, u_groundAmb, u_fogColor, u_corePos, u_coreColor;
uniform float u_coreI, u_coreLight, u_fogDensity, u_wet, u_time;
// 地底冷卻池：房間範圍 (x0, x1, z0, z1)、洞口範圍、天花板底面高度、池水的光（位置、顏色）
uniform vec4 u_room, u_hole; uniform float u_ceilY; uniform vec3 u_poolLightPos, u_poolLight;
// 冷卻池（池壁內側的範圍）、水面和池底的高度、水裡的顏色、地底的霧
uniform vec4 u_pool; uniform float u_waterY, u_basinY, u_absorb, u_caveFog; uniform vec3 u_deep, u_bottomGlow, u_lamps, u_caveFogColor, u_caveAmb;
out vec4 o;

float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

// 在地底嗎？（1 = 在地底房間裡，月光、陽光照不到；洞口正下方有一點天光漏下來）
float underground() {
  vec2 p = v_wpos.xz;
  float inRoom = step(u_room.x, p.x) * step(p.x, u_room.y) * step(u_room.z, p.y) * step(p.y, u_room.w);
  float below = 1.0 - smoothstep(u_ceilY - 0.05, u_ceilY + 0.05, v_wpos.y);
  vec2 hc = vec2(u_hole.x + u_hole.y, u_hole.z + u_hole.w) * 0.5, hh = vec2(u_hole.y - u_hole.x, u_hole.w - u_hole.z) * 0.5;
  vec2 q = abs(p - hc) - hh;
  float shaft = 1.0 - smoothstep(0.0, 4.0, max(q.x, q.y));       // 洞口附近
  return inRoom * below * (1.0 - 0.55 * shaft);
}
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}

// 葉片卡：在一張正方形裡畫出一片片小葉子（每一格一片，位置、角度、大小都隨機），葉子以外的地方挖空。
// 卡片外圍是圓的、也有少數空格，所以一叢卡片疊起來，邊緣是一片片參差的葉子，不會是一顆光滑的球。
// 回傳（有沒有蓋到葉子、這片葉子的編號 0~1、在葉子上的位置 -1 葉柄 → 1 葉尖）
vec3 leafCard(vec2 uv, float needle) {
  float cells = mix(6.0, 11.0, needle);
  vec2 g = uv * cells, ci = floor(g);
  vec3 best = vec3(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = ci + vec2(float(i), float(j));
    float h1 = hash3(vec3(c, 3.1)), h2 = hash3(vec3(c, 5.7)), h3 = hash3(vec3(c, 9.3));
    vec2 ctr = c + 0.5 + (vec2(h1, h2) - 0.5) * 0.8;
    vec2 rel = ctr / cells - 0.5;
    if (dot(rel, rel) > 0.19 + 0.05 * h2 || h3 < 0.05) continue;
    float a = h1 * 6.2832 + h2 * 2.0;
    vec2 d = g - ctr;
    d = vec2(cos(a) * d.x + sin(a) * d.y, -sin(a) * d.x + cos(a) * d.y);
    float L = mix(0.7 + 0.3 * h2, 0.95 + 0.3 * h2, needle);      // 葉子長度（針葉比較長）
    float x = d.x / L;
    if (abs(x) > 1.0) continue;
    float w = L * mix(0.5, 0.11, needle) * (1.0 - x * x) * (1.0 - 0.3 * x);   // 靠葉柄那頭比較寬、葉尖尖尖的
    float m = 1.0 - smoothstep(w * 0.75, w + 0.02, abs(d.y));
    if (m > best.x) best = vec3(m, h3, x);
  }
  return best;
}

// 月光 + 環境光 + 生物核心的光
vec3 lit(vec3 N, vec3 base) {
  float moon = max(dot(N, u_moonDir), 0.0);
  vec3 amb = mix(u_groundAmb, u_skyAmb, N.y * 0.5 + 0.5);
  vec3 L = u_corePos - v_wpos;
  float d2 = dot(L, L);
  float facing = max(dot(N, L * inversesqrt(max(d2, 1e-4))), 0.0) * 0.75 + 0.25;
  vec3 core = u_coreColor * u_coreI * u_coreLight * facing / (1.0 + d2 * 0.12);
  // 地底：天光幾乎照不到，只剩池水淡淡的藍光
  float ug = underground();
  // 池水的光：從水面上最近的那一點照過來（池子很大，所以不是一盞燈，而是整片水面在發光）
  vec2 qn = clamp(v_wpos.xz, u_pool.xz, u_pool.yw);
  vec3 P = vec3(qn.x, u_waterY + 0.3, qn.y) - v_wpos;
  float pd2 = dot(P, P);
  float pf = max(dot(N, P * inversesqrt(max(pd2, 1e-4))), 0.0) * 0.8 + 0.2;
  vec3 pool = u_poolLight * pf / (1.0 + pd2 * 0.006) * ug;
  vec3 sky = (amb + u_moonColor * moon) * (1.0 - ug) + u_caveAmb * (0.75 + 0.25 * max(N.y, 0.0)) * ug;   // 地底的環境光
  return base * (sky + core + pool);
}
vec3 fogged(vec3 c) {
  float ug = underground();
  // 在池水裡面（池壁內側、水面以下）：越深越藍，池底發出藍光，池壁上有一排水下的燈
  vec2 pin = step(u_pool.xz - 0.05, v_wpos.xz) * step(v_wpos.xz, u_pool.yw + 0.05);
  if (pin.x * pin.y > 0.5 && v_wpos.y < u_waterY) {
    float depth = u_waterY - v_wpos.y;
    vec3 V = normalize(u_camPos - v_wpos);
    float path = depth / max(V.y, 0.25);               // 光從這裡穿過水到水面要走多遠
    c = mix(c * vec3(0.45, 0.8, 1.0), u_deep, 1.0 - exp(-path * u_absorb));
    c += u_bottomGlow * exp(-(v_wpos.y - u_basinY) * 0.15) * (0.55 + 0.45 * exp(-path * 0.04));   // 池底和燃料架發出藍光
    float lz = abs(fract((v_wpos.z - u_pool.z) / 7.0) - 0.5) * 7.0;          // 每 7 公尺一盞
    float lx = abs(fract((v_wpos.x - u_pool.x) / 7.0) - 0.5) * 7.0;
    float ly = v_wpos.y - (u_waterY - 1.6);
    float nearWall = max(step(v_wpos.x, u_pool.x + 0.1), max(step(u_pool.y - 0.1, v_wpos.x), max(step(v_wpos.z, u_pool.z + 0.1), step(u_pool.w - 0.1, v_wpos.z))));
    float along = (v_wpos.x < u_pool.x + 0.1 || v_wpos.x > u_pool.y - 0.1) ? lz : lx;
    c += u_lamps * nearWall * exp(-(along * along * 1.6 + ly * ly * 4.0)) * 1.2;
  }
  float d = length(v_wpos - u_camPos);
  vec3 fogC = mix(u_fogColor, u_caveFogColor, ug);       // 地底的霧是暗的
  float dens = mix(u_fogDensity, u_caveFog, ug);          // 而且比較濃：廠房很大，遠處看不到邊
  return mix(c, fogC, 1.0 - exp(-d * dens));
}

void main() {
  vec3 N = normalize(v_nrm);
  vec2 uvBlur = fwidth(v_uv);               // 葉片卡用：一個像素跨過卡片的多少（太遠的話葉子比像素還小）
  if (v_uv.y > 9.5) {                       // 葉片卡（樹冠）
    float needle = step(19.5, v_uv.y);
    float cells = mix(6.0, 11.0, needle);
    vec3 lf = leafCard(vec2(v_uv.x, fract(v_uv.y)), needle);
    // 遠處葉子比像素還小，會一直閃：改成「蓋住一部分」的點狀透空，看起來像一片模糊的枝葉
    float far = smoothstep(0.35, 1.1, max(uvBlur.x, uvBlur.y) * cells);
    float cover = mix(lf.x, 0.6 * step(0.0, 0.45 - length(vec2(v_uv.x, fract(v_uv.y)) - 0.5)), far);
    float thr = mix(0.5, hash3(vec3(gl_FragCoord.xy, 1.0)), far);
    if (cover < thr) discard;
    vec3 c = v_col * (0.8 + 0.4 * lf.y) * (1.0 - 0.25 * u_wet * (1.0 - underground()));
    c = mix(c, c * vec3(1.25, 1.1, 0.7), smoothstep(0.75, 1.0, lf.y) * (1.0 - needle) * (1.0 - far));   // 偶爾幾片比較黃
    c *= 0.88 + 0.12 * lf.z * (1.0 - far);                                // 葉柄那頭暗一點、葉尖亮一點
    vec3 col = lit(N, c);                     // N 是「從樹冠中心往外」的方向，整個樹冠才有亮面、暗面
    vec3 V = normalize(u_camPos - v_wpos);
    float back = pow(max(dot(-V, u_moonDir), 0.0), 3.0);
    col += c * u_moonColor * back * 0.5 * (1.0 - underground());          // 逆光時葉子會透光
    o = vec4(fogged(col), 1.0);
    return;
  }
  // FIXED(D11): 原本用「是不是正面」決定要不要翻轉法線，地面的三角形是反面朝上，法線被翻成朝下，
  // 所以地面從來沒被月光（現在加上的太陽）照到，白天也是黑的。改成「朝向鏡頭的那一面」才翻。
  if (dot(N, u_camPos - v_wpos) < 0.0) N = -N;

  if (u_mat == 1) {                       // 鐵絲網：菱形網格，遠處變成半透明的一片
    vec2 uv = v_uv;
    float cell = 0.32;
    float a = (uv.x + uv.y) / cell, b = (uv.x - uv.y) / cell;
    float fa = fwidth(a), fb = fwidth(b);
    float wa = abs(fract(a + 0.5) - 0.5), wb = abs(fract(b + 0.5) - 0.5);
    float wire = 0.07;
    float m = max(1.0 - smoothstep(wire - fa, wire + fa, wa), 1.0 - smoothstep(wire - fb, wire + fb, wb));
    m = mix(m, 0.25, smoothstep(0.15, 0.5, max(fa, fb)));
    float tear = noise3(vec3(uv * 0.55, 3.0));
    m *= 1.0 - smoothstep(0.66, 0.72, tear);            // 鏽蝕破掉的洞
    vec3 base = vec3(0.3, 0.27, 0.24) * (0.7 + 0.6 * noise3(vec3(uv * 2.0, 1.0)));
    base = mix(base, vec3(0.32, 0.16, 0.07), smoothstep(0.5, 0.8, noise3(vec3(uv * 1.3, 7.0))) * 0.7);
    o = vec4(fogged(lit(N, base)), m);
    return;
  }

  if (u_mat == 2) {                       // 輻射警告牌
    if (!gl_FrontFacing) { o = vec4(fogged(lit(N, vec3(0.2, 0.18, 0.16))), 1.0); return; }
    vec2 q = v_uv * 2.0 - 1.0;
    vec3 yellow = vec3(0.78, 0.58, 0.07), black = vec3(0.03);
    float border = step(0.84, max(abs(q.x), abs(q.y)));
    vec2 t = q / 0.66;
    float r = length(t);
    float ang = atan(t.y, t.x) + 12.566;
    float blade = step(mod(ang, 2.0944), 1.0472) * step(0.3, r) * step(r, 1.0);  // 三片扇葉（朝左上、右上、下）
    float trefoil = max(blade, step(r, 0.2));
    vec3 c = mix(yellow, black, max(trefoil, border));
    // 風化：褪色、鏽斑、從螺絲往下流的鏽水痕
    float w = v_w;
    c *= 0.72 + 0.35 * noise3(vec3(v_uv * 18.0, 2.0));
    float rust = smoothstep(0.6, 0.9, noise3(vec3(v_uv * 5.0, w * 9.0)) + w * 0.2);
    c = mix(c, vec3(0.24, 0.11, 0.04), rust * 0.85);
    float streak = smoothstep(0.65, 1.0, noise3(vec3(v_uv.x * 28.0, v_uv.y * 1.5, w * 4.0))) * smoothstep(0.1, 0.9, v_uv.y);
    c = mix(c, vec3(0.18, 0.09, 0.04), streak * 0.6);
    o = vec4(fogged(lit(N, c * 1.6)), 1.0);
    return;
  }

  vec3 base = v_col;
  float kind = v_uv.y, mossAmt = v_uv.x;
  float n = noise3(v_wpos * 0.45) * 0.6 + noise3(v_wpos * 1.9) * 0.4;
  if (kind < 0.5) {                       // 地面：細碎的砂石
    base *= 0.8 + 0.4 * noise3(v_wpos * 3.0);
  } else if (kind < 1.5) {                // 混凝土：斑駁、往下流的污痕
    base *= 0.78 + 0.4 * n;
    base *= 0.8 + 0.25 * noise3(vec3(v_wpos.x * 1.5, v_wpos.y * 0.15, v_wpos.z * 1.5));
    if (abs(N.y) < 0.7) {
      // 使用者：牆面太乾淨平整 → 風化幾十年的預鑄板牆
      // 牆面上的座標（橫向、高度）
      vec2 fp = abs(N.x) > abs(N.z) ? vec2(v_wpos.z, v_wpos.y) : vec2(v_wpos.x, v_wpos.y);
      // 1. 一塊塊預鑄板：每塊顏色都有點不一樣，板和板之間有深色的接縫（太遠就淡掉，免得閃爍）
      vec2 cell = fp / vec2(6.0, 1.2);   // 蘇聯工業建築常見的長條預鑄板
      vec2 id = floor(cell), f = fract(cell);
      vec2 fw = fwidth(cell);
      float far = smoothstep(0.08, 0.3, max(fw.x, fw.y));
      base *= 0.84 + 0.3 * hash3(vec3(id, 4.2));
      float seam = max(1.0 - smoothstep(0.0, 0.02 + fw.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, 0.035 + fw.y, min(f.y, 1.0 - f.y)));
      base *= 1.0 - 0.3 * seam * (1.0 - far);
      // 2. 往下流的水漬（一條條直的，有長有短）和少數鏽水痕
      float streak = smoothstep(0.5, 0.95, noise3(vec3(fp.x * 2.6, fp.y * 0.1, 5.0))) * (0.5 + 0.5 * noise3(vec3(fp.x * 0.7, fp.y * 0.5, 6.0)));
      base = mix(base, base * vec3(0.5, 0.47, 0.42), streak * 0.75);
      float rs = smoothstep(0.78, 0.95, noise3(vec3(fp.x * 5.0, fp.y * 0.18, 11.0))) * step(0.72, hash3(vec3(floor(fp.x * 0.8), 3.0, 9.1)));
      base = mix(base, vec3(0.3, 0.15, 0.07), rs * 0.55);
      // 3. 水泥剝落的坑：露出底下比較暗、比較粗的水泥，坑的邊緣有一點陰影
      float sp = noise3(v_wpos * 0.75) * 0.6 + noise3(v_wpos * 3.3) * 0.4;
      float spall = smoothstep(0.66, 0.69, sp);
      float rim = smoothstep(0.62, 0.66, sp) * (1.0 - spall);
      base = mix(base, base * 0.6 * (0.75 + 0.5 * noise3(v_wpos * 14.0)), spall);
      base *= 1.0 - 0.3 * rim;
      // 坑裡面凹凸不平：把法線稍微打亂，光影就不會是一整片平的
      N = normalize(N + (vec3(noise3(v_wpos * 9.0), noise3(v_wpos * 9.0 + 3.1), noise3(v_wpos * 9.0 + 7.7)) - 0.5) * (0.25 + 0.6 * spall));
      // 4. 裂縫：彎彎曲曲的細黑線，只在某些區域
      float cr = abs(noise3(vec3(fp * 1.3, 2.0)) - 0.5);
      float crack = (1.0 - smoothstep(0.0, 0.008 + fw.x * 0.3, cr)) * smoothstep(0.6, 0.8, noise3(vec3(fp * 0.25, 8.0)));
      base *= 1.0 - 0.4 * crack * (1.0 - far);
      // 5. 牆腳被雨水濺上泥巴（地面附近比較暗、偏褐色；地底的牆不算）
      float splash = (1.0 - smoothstep(-3.3, -0.8, v_wpos.y)) * step(-4.5, v_wpos.y);
      base = mix(base, base * vec3(0.6, 0.55, 0.45), splash * (0.6 + 0.4 * noise3(v_wpos * 2.0)));
    }
  } else if (kind < 2.5) {                // 鏽鐵
    base = mix(base, vec3(0.34, 0.16, 0.07), smoothstep(0.45, 0.75, noise3(v_wpos * 0.9)) * 0.7);
    base *= 0.75 + 0.4 * noise3(v_wpos * 4.0);
  } else if (kind > 4.5) {                // 室內刷了油漆的牆：一塊塊剝落，露出底下的灰色水泥；上面有往下流的水漬
    float peel = noise3(v_wpos * 1.3) * 0.65 + noise3(v_wpos * 4.7) * 0.35;
    float bare = smoothstep(0.52, 0.56, peel);
    float edge = smoothstep(0.47, 0.52, peel) * (1.0 - bare);          // 剝落邊緣翹起來，比較暗
    vec3 concrete = vec3(0.36, 0.35, 0.33) * (0.8 + 0.4 * noise3(v_wpos * 6.0));
    float stripe = 0.94 + 0.06 * step(0.5, fract((v_wpos.x + v_wpos.z) * 2.5));   // 淡淡的壁紙條紋
    base = mix(base * stripe * (0.85 + 0.25 * noise3(v_wpos * 2.2)), concrete, bare);
    base *= 1.0 - edge * 0.35;
    float stain = smoothstep(0.6, 0.95, noise3(vec3(v_wpos.x * 2.0, v_wpos.y * 0.25, v_wpos.z * 2.0)));
    base = mix(base, base * vec3(0.55, 0.5, 0.4), stain * 0.6);
  } else if (kind > 3.5) {                // 冷卻塔：垂直的雨水痕
    base *= 0.7 + 0.45 * noise3(vec3(v_wpos.x * 0.6, v_wpos.y * 0.03, v_wpos.z * 0.6));
  }
  if (mossAmt > 0.0) {                    // 苔蘚：朝上的面和牆腳長得比較多
    float mn = noise3(v_wpos * 0.7) * 0.7 + noise3(v_wpos * 3.1) * 0.3;
    float m = smoothstep(0.6, 0.85, mn + mossAmt * 0.4 + max(N.y, 0.0) * 0.25 - 0.25);
    // 苔蘚：偏暗的橄欖褐色（使用者：整體不要這麼綠，要有點枯萎的感覺）
    vec3 moss = mix(vec3(0.11, 0.12, 0.06), vec3(0.19, 0.18, 0.1), noise3(v_wpos * 5.0));
    base = mix(base, moss, m * 0.75);
  }
  // 下雨：表面變濕（顏色變深、有反光）；平平的地面上有積水，雨滴打出一圈圈漣漪（地底不會淋到雨）
  float wet = u_wet * (1.0 - underground());
  if (wet > 0.001) {
    float level = smoothstep(0.8, 0.95, N.y);          // 平平朝上的面（flat 是著色器的保留字，不能當名字）
    float puddle = level * smoothstep(0.58, 0.66, noise3(vec3(v_wpos.xz * 0.13, 4.0)) * 0.75 + noise3(vec3(v_wpos.xz * 0.9, 9.0)) * 0.25) * smoothstep(0.3, 0.8, wet);
    base *= 1.0 - 0.38 * wet - 0.3 * puddle;
    vec3 V = normalize(u_camPos - v_wpos);
    vec3 Nw = N;
    if (puddle > 0.01) {                     // 漣漪：每一小格有一個雨滴落下的地方，一圈往外擴散、變淡
      vec2 cell = v_wpos.xz / 0.9, ci = floor(cell);
      float ring = 0.0;
      for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
        vec2 c = ci + vec2(float(i), float(j));
        float h = hash3(vec3(c, 2.0));
        float tt = fract(u_time * (0.7 + 0.5 * h) + h * 7.0);
        vec2 ctr = c + vec2(hash3(vec3(c, 5.0)), hash3(vec3(c, 8.0)));
        float dd = length(cell - ctr);
        ring += exp(-pow((dd - tt * 0.55) * 26.0, 2.0)) * (1.0 - tt) * step(0.35, h);
      }
      Nw = normalize(N + vec3(ring * 0.5, 0.0, ring * 0.5) * puddle * u_wet);
    }
    vec3 col = lit(N, base);
    // 反光：照到太陽（月亮）的亮點，還有映出天空的顏色（積水最明顯）
    float spec = pow(max(dot(reflect(-u_moonDir, Nw), V), 0.0), mix(30.0, 120.0, puddle));
    float fres = pow(1.0 - max(dot(Nw, V), 0.0), 4.0);
    col += u_moonColor * spec * wet * (0.25 + 1.2 * puddle);
    col += u_fogColor * fres * wet * (0.15 + 0.6 * puddle) * max(Nw.y, 0.0);
    o = vec4(fogged(col), 1.0);
    return;
  }
  o = vec4(fogged(lit(N, base)), 1.0);
}`;

// 地面：淡淡的點陣，讓飛行時有空間感；核心的光也會映在地上（沒有環境資料時才用）
const FLOOR_VS = `#version 300 es
layout(location=0) in vec2 a_corner;
uniform mat4 u_view, u_proj; uniform vec3 u_center; uniform float u_floorY;
out vec3 v_w;
void main() {
  v_w = vec3(u_center.x + a_corner.x * 60.0, u_floorY, u_center.z + a_corner.y * 60.0);
  gl_Position = u_proj * u_view * vec4(v_w, 1.0);
}`;
const FLOOR_FS = `#version 300 es
precision highp float;
in vec3 v_w;
uniform vec3 u_center, u_corePos, u_coreColor; uniform float u_coreI;
out vec4 o;
void main() {
  vec2 cell = fract(v_w.xz * 0.8) - 0.5;
  float aa = fwidth(v_w.x * 0.8) + fwidth(v_w.z * 0.8);
  float dotv = 1.0 - smoothstep(0.022, 0.022 + aa, length(cell));
  float fade = exp(-length(v_w.xz - u_center.xz) * 0.11);
  vec3 col = vec3(0.3, 0.6, 0.65) * dotv * 0.16 * fade;
  float d = length(v_w - u_corePos);
  col += u_coreColor * u_coreI * 0.16 / (1.0 + d * d * 0.7);
  o = vec4(col, 1.0);
}`;

// 孢子
const SPORE_VS = `#version 300 es
layout(location=0) in vec4 a_s;      // xyz + 生命進度（0 → 1）
layout(location=1) in float a_seed;
uniform mat4 u_view, u_proj; uniform float u_time, u_pxScale, u_size;
out float v_a; out float v_seed;
void main() {
  vec4 vp = u_view * vec4(a_s.xyz, 1.0);
  gl_Position = u_proj * vp;
  float size = u_size * (0.6 + 0.8 * fract(a_seed * 13.1));
  gl_PointSize = max(size * 3.0 * u_pxScale / max(-vp.z, 0.1), 1.5);
  float life = a_s.w;
  float fade = smoothstep(0.0, 0.04, life) * (1.0 - smoothstep(0.6, 1.0, life));
  float twinkle = 0.65 + 0.35 * sin(u_time * (2.0 + 3.0 * a_seed) + a_seed * 40.0);
  v_a = fade * twinkle;
  v_seed = a_seed;
}`;
const SPORE_FS = `#version 300 es
precision highp float;
in float v_a; in float v_seed; uniform vec3 u_color; out vec4 o;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  float g = (exp(-r2 * 22.0) * 1.0 + exp(-r2 * 4.0) * 0.25) * clamp(1.0 - r2, 0.0, 1.0);
  vec3 col = u_color * g + vec3(1.0) * exp(-r2 * 60.0) * 0.4;
  o = vec4(col * v_a, 1.0);
}`;

// ---------------------------------------------------------------------
//  初始化
// ---------------------------------------------------------------------
const canvas = document.getElementById('view');
const errBox = document.getElementById('err');
function fail(msg) { errBox.innerHTML = msg; errBox.style.display = 'grid'; throw new Error(msg); }

const DATA = window.CREATURE_DATA;
if (!DATA) fail('找不到 creature_data.js。<br>請先在專案資料夾執行 <b>cargo run</b> 產生生物資料，再重新整理這個頁面。');

const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
if (!gl) fail('這個瀏覽器不支援 WebGL2，請改用最新版的 Chrome、Edge、Firefox 或 Safari。');


function compile(vsSrc, fsSrc) {
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) fail('著色器編譯失敗：<pre>' + gl.getShaderInfoLog(s) + '</pre>');
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) fail('著色器連結失敗：<pre>' + gl.getProgramInfoLog(p) + '</pre>');
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  const u = {};
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name] = gl.getUniformLocation(p, name);
  }
  return { program: p, u };
}

const progMain = compile(MAIN_VS, MAIN_FS);
const progGlow = compile(GLOW_VS, GLOW_FS);
const progBg = compile(BG_VS, BG_FS);
const progMote = compile(MOTE_VS, MOTE_FS);
const progFloor = compile(FLOOR_VS, FLOOR_FS);
const progEnv = compile(ENV_VS, ENV_FS);
const progFungus = compile(FUNGUS_VS, FUNGUS_FS);
const progRain = compile(RAIN_VS, RAIN_FS);
const progWater = compile(WATER_VS, WATER_FS);
const progEgg = compile(EGG_VS, EGG_FS);
const progSpore = compile(SPORE_VS, SPORE_FS);

// 環境的大網格是壓縮過的（見 src/mesh.rs 的 to_packed_json）：base64 → 小整數 → 換回浮點數
function unpackMesh(m) {
  const bytes = (s) => { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const ints = (s, Type, scale) => {
    const u = bytes(s);
    const a = new Type(u.buffer, 0, Math.floor(u.length / Type.BYTES_PER_ELEMENT));
    const f = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) f[i] = a[i] * scale;
    return f;
  };
  const idx = new Uint32Array(m.count);
  const ib = bytes(m.indices);
  let prev = 0, k = 0;
  for (let i = 0; i < ib.length && k < m.count;) {
    let z = 0, shift = 0, b;
    do { b = ib[i++]; z += (b & 0x7f) * Math.pow(2, shift); shift += 7; } while (b & 0x80);
    const d = z % 2 ? -(z + 1) / 2 : z / 2;
    prev += d;
    idx[k++] = prev;
  }
  return {
    positions: ints(m.positions, Int16Array, 0.01), normals: ints(m.normals, Int8Array, 1 / 127),
    uvs: ints(m.uvs, Int16Array, 0.001), weights: ints(m.weights, Int16Array, 0.001),
    colors: ints(m.colors, Uint8Array, 1 / 255), indices: idx,
  };
}

function uploadMesh(mesh) {
  if (mesh.packed) mesh = unpackMesh(mesh);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attr = (loc, arr, size) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, arr instanceof Float32Array ? arr : new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  attr(0, mesh.positions, 3);
  attr(1, mesh.normals, 3);
  attr(2, mesh.uvs, 2);
  attr(3, mesh.weights, 1);
  if (mesh.colors) attr(4, mesh.colors, 3);
  else gl.vertexAttrib3f(4, 1, 1, 1);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices instanceof Uint32Array ? mesh.indices : new Uint32Array(mesh.indices), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: mesh.indices.length };
}

const MAT_ID = { body: 0, wing: 1, core: 2, hypha: 3, wing_glow: 4, tendril: 5, eye_spot: 6 };
const boneIndex = Object.fromEntries(DATA.bones.map((b, i) => [b.name, i]));
const parts = Object.fromEntries(DATA.parts.map((p) => [p.name, {
  ...uploadMesh(p.mesh), bone: boneIndex[p.bone], mat: MAT_ID[p.material], alpha: p.alpha,
}]));

// 環境（由 Rust 產生，在 environment_data.js；沒有的話就只顯示原本的點陣地面）
const ENV = window.ENVIRONMENT_DATA || null;
const ENV_MAT = { env: 0, fence: 1, sign: 2 };
if (ENV) for (const p of ENV.parts) if (p.mesh.packed) p.mesh = unpackMesh(p.mesh);   // 先解壓縮（地面的頂點也要拿來算高度）
const envParts = ENV ? ENV.parts.map((p) => ({ name: p.name, mat: ENV_MAT[p.material], ...uploadMesh(p.mesh) })) : [];
if (ENV) CONFIG.flight.floorY = ENV.params.ground_y;

// 光暈與地面共用的四邊形
const quadVao = gl.createVertexArray();
gl.bindVertexArray(quadVao);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

// 背景微光粒子
const moteVao = gl.createVertexArray();
gl.bindVertexArray(moteVao);
{
  const arr = [];
  for (let i = 0; i < CONFIG.moteCount; i++) {
    arr.push((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 26, Math.random());
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, arr instanceof Float32Array ? arr : new Float32Array(arr), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
}

// 孢子（每一幀更新內容）
const SP = CONFIG.spores;
const sporeVao = gl.createVertexArray();
const sporeBuf = gl.createBuffer();
const sporeCpu = new Float32Array(SP.max * 5);
gl.bindVertexArray(sporeVao);
gl.bindBuffer(gl.ARRAY_BUFFER, sporeBuf);
gl.bufferData(gl.ARRAY_BUFFER, sporeCpu.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);

const emptyVao = gl.createVertexArray();
gl.bindVertexArray(null);

// ---------------------------------------------------------------------
//  操作：滑鼠視角、模式切換、鍵盤飛行
// ---------------------------------------------------------------------
// 鏡頭角度只在拖曳滑鼠時改變；生物移動時鏡頭只平移跟著牠，角度保持不變
const cam = { ...CONFIG.camera, target: [0, 0, 0], actual: CONFIG.camera.distance };   // actual = 鏡頭實際的距離（被牆擋住時會比 distance 近）
let dragging = null;

// 拖曳旋轉視角；平板上兩指捏合可以縮放（使用者用平板展示）
const touches = new Map();
let pinch = null;
canvas.addEventListener('pointerdown', (e) => {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (touches.size === 2) { const [p, q] = [...touches.values()]; pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), dist: cam.distance }; dragging = null; }
  else if (touches.size === 1) dragging = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    const [p, q] = [...touches.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d > 10) cam.distance = Math.max(cam.min, Math.min(cam.max, pinch.dist * pinch.d / d));   // 兩指張開 → 拉近
    return;
  }
  if (!dragging) return;
  cam.yaw -= (e.clientX - dragging.x) * 0.006;
  cam.pitch = Math.max(-0.5, Math.min(1.3, cam.pitch + (e.clientY - dragging.y) * 0.005));
  dragging = { x: e.clientX, y: e.clientY };
});
const endDrag = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; dragging = null; };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.distance = Math.max(cam.min, Math.min(cam.max, cam.distance * Math.exp(e.deltaY * 0.001)));
}, { passive: false });

let mode = CONFIG.startMode;
let flyBlend = mode === 'fly' ? 1 : 0;
// FIXED(D36): sleepBlend 只有畫面更新（animate）時才會變；自動檢查直接呼叫 updateFlight 時要先把它歸零（見 debug/check_runtime.py 的 reset）
let sleepBlend = 0;
let rainWrap = 0;                  // 躲雨時翅膀包住身體的程度（0 張開 → 1 完全包好，變成水滴形）
const statusEl = document.getElementById('status');
const staminaBar = document.getElementById('staminaBar');
const staminaText = document.getElementById('staminaText');
const clockEl = document.getElementById('clock');
const fungusEl = document.getElementById('fungusCount');
const offspringEl = document.getElementById('offspring');
const lifeEl = document.getElementById('lifeText');
const radEl = document.getElementById('radText');
// 面板最下面的版本號：顯示的是現在真正在跑的程式版本（瀏覽器用了舊的暫存時，這裡會是舊的或沒有這一行）
const VIEWER_VERSION = '20261224-44';
{ const v = document.getElementById('version'); if (v) { v.textContent = VIEWER_VERSION; v.style.opacity = ''; } }
const modeButtons = document.querySelectorAll('.seg button[data-mode]');
function setMode(m) {
  mode = m;
  modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
}
setMode(mode);

// 體力：1 = 精神飽滿，0 = 累倒
let stamina = 1;
let exhausted = false;            // 是不是累倒才睡著的（累倒時要睡夠才叫得醒）
let wakeBlockedAt = -10;          // 上一次想叫醒但叫不醒的時間（面板會短暫提示）
// 想切換模式時都經過這裡：累倒睡著、體力還沒恢復夠時叫不醒
function requestMode(m) {
  if (exhausted && m !== 'sleep' && stamina < CONFIG.stamina.wakeAt) {
    wakeBlockedAt = performance.now() / 1000;
    return;
  }
  if (m !== 'sleep') { exhausted = false; daySleep = false; }    // 你叫醒牠（白天也可以，只是很耗體力）
  setMode(m);
}
modeButtons.forEach((b) => b.addEventListener('click', () => { brainHandOver(); requestMode(b.dataset.mode); b.blur(); }));

// 面板與「操作」資料夾可以收合
function makeCollapsible(container, toggle) {
  toggle.addEventListener('click', () => {
    const closed = container.classList.toggle('closed');
    toggle.setAttribute('aria-expanded', String(!closed));
    toggle.blur();
  });
}
makeCollapsible(document.getElementById('pane'), document.getElementById('paneToggle'));
const keysFolder = document.getElementById('keysFolder');
makeCollapsible(keysFolder, keysFolder.querySelector('.folder-title'));
// 平板、手機（沒有滑鼠、通常也沒有鍵盤）：鍵盤操作的說明先收起來，面板短一點（點標題可以再打開）
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
  keysFolder.classList.add('closed');
  keysFolder.querySelector('.folder-title').setAttribute('aria-expanded', 'false');
}


// 按著的按鍵
const keys = new Set();
const CONTROL_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyV') { if (!e.repeat) toggleTour(); return; }             // 一鍵導覽
  if (tour.active) return;                                                    // 導覽中不理其他按鍵
  brainHandOver();                               // 你一按鍵，就換回你來操控
  // FIXED(D03): 長按 M 時，按鍵自動重複（e.repeat）不再切換飛行／漂浮
  if (e.code === 'KeyY') { if (!e.repeat) toggleRain(); return; }              // 下雨／停雨
  if (e.code === 'KeyG') { if (!e.repeat) toggleFastAging(); return; }         // 快速變老
  if (life.stage !== 'alive' && e.code !== 'KeyT') return;                    // 臨終時其他按鍵都不理
  if (e.code === 'KeyM') { if (!e.repeat) requestMode(mode === 'fly' ? 'hover' : 'fly'); return; }
  // FIXED(D02): 長按 Z 時，按鍵自動重複（e.repeat）不再切換睡覺／醒來
  if (e.code === 'KeyZ') { if (!e.repeat) requestMode(mode === 'sleep' ? 'hover' : 'sleep'); return; }
  if (e.code === 'KeyT') { if (!e.repeat) dayClock.speed = dayClock.speed > 1 ? 1 : DN.fastForward; return; }   // 時間快轉
  if (e.code === 'KeyR') { if (!e.repeat) tryBreed(); return; }                                                        // 分裂
  if (e.code === 'KeyP') { if (!e.repeat) jumpToPool(); return; }
  if (e.code === 'KeyC') { if (!e.repeat && mode !== 'sleep') { playCall(corePosNow); sound.nextCallAt = breedClock + lerp(SND.callEvery[0], SND.callEvery[1], Math.random()); } return; }   // 呼喚                                                      // 直接到冷卻池／回去
  if (CONTROL_KEYS.includes(e.code)) {
    e.preventDefault();
    keys.add(e.code);
    if (mode === 'sleep' && !e.repeat) requestMode('hover');   // 睡著時按方向鍵會叫醒牠（累倒時要睡夠才叫得醒）
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
const held = (...codes) => codes.some((c) => keys.has(c));

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}

// ---------------------------------------------------------------------
//  碰撞：把生物當成一顆球，對牆、柱子、鐵絲網（方塊）、煙囪（圓柱）、冷卻塔（中空的殼）和地形做推出
// ---------------------------------------------------------------------
const COL = ENV && ENV.colliders ? {
  boxes: ENV.colliders.boxes.map((b) => ({
    c: [b[0], b[1], b[2]],
    ax: [[b[3], b[4], b[5]], [b[6], b[7], b[8]], [b[9], b[10], b[11]]],
    h: [b[12], b[13], b[14]],
    r: Math.hypot(b[12], b[13], b[14]),
  })),
  cyls: ENV.colliders.cylinders,
} : null;

// FIXED(D15): 轉視角時鏡頭會突然拉近：鏡頭和生物之間只要有東西就會被拉到它前面，
// 連看得穿的鐵絲網、細細的柱子和樹幹也算。改成鏡頭只躲「真的會擋住視線的牆和建築」，
// 下面這兩種鏡頭不躲（生物本身的碰撞不受影響，還是會被擋住）：
//   - 很薄的板子：鐵絲網的網面（看得穿）
//   - 細桿子，不管直的還是倒的：鐵絲網柱子（包括被藤蔓拉倒的）、車窗框
//   - 直立的細長東西：樹幹、鋼柱（轉過去時只擋住一小條畫面）
if (COL) {
  for (const b of COL.boxes) {
    const sorted = b.h.slice().sort((x, y) => x - y);
    const longest = b.h.indexOf(sorted[2]);
    const upright = Math.abs(b.ax[longest][1]) > 0.8;
    b.cameraIgnores = sorted[0] < 0.1 || sorted[1] < 0.3 || (upright && sorted[1] < 1.5);
  }
}

// 碰撞的分格表：把碰撞方塊依照 x、z 位置放進 8 公尺一格的格子。
// 生物、鏡頭、幼體只要檢查附近幾格裡的方塊，不用每次把全部方塊都檢查一遍（之後建築、樹變多也不會卡）
const COL_CELL = 8;
const colGrid = new Map();
let colStamp = 0;
if (COL) {
  COL.boxes.forEach((b) => {
    b.stamp = 0;
    const x0 = Math.floor((b.c[0] - b.r) / COL_CELL), x1 = Math.floor((b.c[0] + b.r) / COL_CELL);
    const z0 = Math.floor((b.c[2] - b.r) / COL_CELL), z1 = Math.floor((b.c[2] + b.r) / COL_CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const key = i * 4096 + j;
      let cell = colGrid.get(key);
      if (!cell) colGrid.set(key, (cell = []));
      cell.push(b);
    }
  });
}
// x、z 在這個範圍裡的格子中所有的方塊（每個方塊只會出現一次）
function boxesNear(xa, xb, za, zb) {
  const out = [];
  if (!COL) return out;
  colStamp++;
  const x0 = Math.floor(xa / COL_CELL), x1 = Math.floor(xb / COL_CELL), z0 = Math.floor(za / COL_CELL), z1 = Math.floor(zb / COL_CELL);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
    const cell = colGrid.get(i * 4096 + j);
    if (cell) for (const b of cell) if (b.stamp !== colStamp) { b.stamp = colStamp; out.push(b); }
  }
  return out;
}

const GROUND = ENV ? {
  pos: ENV.parts.find((p) => p.name === 'ground').mesh.positions,
  n: ENV.params.ground_grid,
  size: ENV.params.ground_size,
} : null;

// 地形高度（從地面網格雙線性內插）
// 地底冷卻池（Rust 產生的位置和尺寸）
const POOL = ENV && ENV.pool ? ENV.pool : null;
const inRoomXZ = (x, z) => POOL && x > POOL.room[0] && x < POOL.room[1] && z > POOL.room[2] && z < POOL.room[3];
const inPoolXZ = (x, z) => POOL && x > POOL.pool[0] && x < POOL.pool[1] && z > POOL.pool[2] && z < POOL.pool[3];
const inHoleXZ = (x, z, m = 0) => POOL && x > POOL.hole[0] - m && x < POOL.hole[1] + m && z > POOL.hole[2] - m && z < POOL.hole[3] + m;
const inChamber = (p) => inRoomXZ(p[0], p[2]) && p[1] < POOL.ceiling_y + 0.5;    // 在地底房間裡

// 地面高度：在地底廠房裡是走道的地板（冷卻池裡是水面）。
// 廠房很大，地面上也有很大一片在它的正上方，所以要看高度 y：在天花板以下才算地底（沒給 y 就當作在地底）。
// 洞口例外：那裡的地面挖空了，往下就是豎井和廠房，不管多高都要能往下飛
function groundHeightAt(x, z, y) {
  if (inRoomXZ(x, z) && (y === undefined || y < POOL.ceiling_y + 0.5 || inHoleXZ(x, z))) return inPoolXZ(x, z) ? POOL.water_y : POOL.floor_y;
  return terrainHeightAt(x, z);
}
function terrainHeightAt(x, z) {
  if (!GROUND) return CONFIG.flight.floorY;
  const { pos, n, size } = GROUND;
  const step = size / n;
  const fx = (x + size / 2) / step, fz = (z + size / 2) / step;
  const i = Math.max(0, Math.min(n - 1, Math.floor(fx)));
  const j = Math.max(0, Math.min(n - 1, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
  const h = (a, b) => pos[(a * (n + 1) + b) * 3 + 1];
  return lerp(lerp(h(i, j), h(i, j + 1), v), lerp(h(i + 1, j), h(i + 1, j + 1), v), u);
}

const SHELL_HALF = 0.6;   // 冷卻塔殼的半厚度

// FIXED(D05): 身體會被牆、柱子、鐵絲網、煙囪、冷卻塔擋住，不會穿過去
function resolveCollisions(p, radius) {
  const normals = [];
  if (COL) {
    const near = boxesNear(p[0] - radius - 1, p[0] + radius + 1, p[2] - radius - 1, p[2] + radius + 1);
    for (let iter = 0; iter < 2; iter++) {
      for (const b of near) {
        const dx = p[0] - b.c[0], dy = p[1] - b.c[1], dz = p[2] - b.c[2];
        const lim = b.r + radius;
        if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
        // 方塊上離球心最近的點
        let cx = b.c[0], cy = b.c[1], cz = b.c[2];
        const local = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
          const a = b.ax[k];
          const d = dx * a[0] + dy * a[1] + dz * a[2];
          local[k] = d;
          const cl = Math.max(-b.h[k], Math.min(b.h[k], d));
          cx += a[0] * cl; cy += a[1] * cl; cz += a[2] * cl;
        }
        let nx = p[0] - cx, ny = p[1] - cy, nz = p[2] - cz;
        const dist = Math.hypot(nx, ny, nz);
        if (dist >= radius) continue;
        let push;
        if (dist < 1e-5) {
          // 球心已經在方塊裡：從最淺的那一面推出去
          let best = 0, bestPen = Infinity;
          for (let k = 0; k < 3; k++) {
            const pen = b.h[k] - Math.abs(local[k]);
            if (pen < bestPen) { bestPen = pen; best = k; }
          }
          const sgn = Math.sign(local[best]) || 1;
          [nx, ny, nz] = b.ax[best].map((x) => x * sgn);
          push = bestPen + radius;
        } else {
          nx /= dist; ny /= dist; nz /= dist;
          push = radius - dist;
        }
        p[0] += nx * push; p[1] += ny * push; p[2] += nz * push;
        normals.push([nx, ny, nz]);
      }
      for (const c of COL.cyls) {
        const dx = p[0] - c.base[0], dz = p[2] - c.base[2];
        const y = p[1] - c.base[1];
        if (y < -radius || y > c.height + radius) continue;
        const t = Math.max(0, Math.min(1, y / c.height)) * (c.radii.length - 1);
        const i0 = Math.min(Math.floor(t), c.radii.length - 2);
        const R = lerp(c.radii[i0], c.radii[i0 + 1], t - i0);
        const rho = Math.hypot(dx, dz) || 1e-5;
        const ux = dx / rho, uz = dz / rho;
        if (c.shell) {
          const gap = rho - R;
          if (Math.abs(gap) >= radius + SHELL_HALF) continue;
          const side = gap >= 0 ? 1 : -1;               // 在塔外就推到外面，在塔裡就推回裡面
          const push = R + side * (radius + SHELL_HALF) - rho;
          p[0] += ux * push; p[2] += uz * push;
          normals.push([ux * side, 0, uz * side]);
        } else {
          if (rho >= R + radius) continue;
          const push = R + radius - rho;
          p[0] += ux * push; p[2] += uz * push;
          normals.push([ux, 0, uz]);
        }
      }
    }
  }
  const floor = groundHeightAt(p[0], p[2], p[1]) + CONFIG.flight.groundClearance;
  if (p[1] < floor) { p[1] = floor; normals.push([0, 1, 0]); }
  return normals;
}

// ---------------------------------------------------------------------
//  飛行：鍵盤輸入 → 位置、方向、速度
// ---------------------------------------------------------------------
const FL = CONFIG.flight;
const flight = { pos: [0, 0, 0], heading: 0, speed: 0, vy: 0, turn: 0, vel: [0, 0, 0], moving: false };
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

function updateFlight(t, dt) {
  const awake = sleepBlend < 0.05;              // 睡著（或正在入睡／醒來）時不能移動
  // 操控來源：你按的鍵；沒人操作時由 brain（牠自己的決定）給一樣格式的指令
  const src = brain.input || {
    fwd: (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0),
    turn: (held('KeyA', 'ArrowLeft') ? 1 : 0) - (held('KeyD', 'ArrowRight') ? 1 : 0),
    climb: (held('Space', 'KeyE') ? 1 : 0) - (held('ShiftLeft', 'ShiftRight', 'KeyQ') ? 1 : 0),
  };
  const still = !awake || split;                     // 分裂的時候停在原地
  const fwd = still ? 0 : src.fwd;
  const turnIn = still ? 0 : src.turn;
  const climb = still ? 0 : src.climb;

  const vigor = staminaVigor();                // 累的時候飛得比較慢
  const targetSpeed = (fwd > 0 ? FL.maxSpeed * fwd : fwd < 0 ? 0.35 * FL.maxSpeed * fwd : 0) * lerp(CONFIG.stamina.slowest, 1, vigor)
    * (tour.active ? tour.speedMul || 1 : 1)                    // 導覽的飛行段落飛快一點，才帶得到比較多場景
    * (1 - 0.35 * oldness()) * lerp(0.6, 1, life.scale);       // 老了飛得比較慢；剛接手、還小的時候也比較慢
  flight.speed += (targetSpeed - flight.speed) * ease(fwd ? FL.accel : FL.accel * 1.6, dt);
  flight.turn += (turnIn * FL.turnRate - flight.turn) * ease(4, dt);
  flight.heading += flight.turn * dt;
  // 累的時候爬升比較無力；沒按上升時會慢慢往下掉
  const sink = awake && climb <= 0 && mode !== 'hover' ? -CONFIG.stamina.sinkSpeed * (1 - vigor) : 0;
  flight.vy += (climb * FL.climbSpeed * lerp(0.5, 1, vigor) + sink - flight.vy) * ease(3, dt);

  const forward = [Math.sin(flight.heading), 0, Math.cos(flight.heading)];
  flight.vel = [forward[0] * flight.speed, flight.vy, forward[2] * flight.speed];
  flight.pos[0] += flight.vel[0] * dt;
  flight.pos[2] += flight.vel[2] * dt;
  flight.pos[1] = Math.min(FL.ceilingY, flight.pos[1] + flight.vy * dt);
  // 撞到牆就被推回來；因為只推掉「往牆裡」的那一段，剩下的移動會讓牠沿著牆滑過去
  const hits = resolveCollisions(flight.pos, FL.collisionRadius);
  for (const n of hits) {
    if (n[1] > 0.7 && flight.vy < 0) flight.vy = 0;                 // 碰到地面或平台頂就不再往下
    const into = forward[0] * n[0] + forward[2] * n[2];
    if (into < -0.2) flight.speed *= 1 - 0.08 * Math.min(1, -into); // 正面撞上時稍微減速
  }
  flight.moving = Math.abs(flight.speed) > 0.15 || Math.abs(flight.vy) > 0.15 || Math.abs(flight.turn) > 0.15;
}

// ---------------------------------------------------------------------
//  繁殖：自行分裂 → 卵黏在池壁上 → 孵化 → 幼體跟著成體飛
// ---------------------------------------------------------------------
const BR = CONFIG.breeding;
const eggs = [];          // { p, n, age, hatchAt, seed }
const young = [];         // { pos, vel, heading, age, scale }
let split = null;         // 正在分裂：{ t, site, n }
let breedCooldown = 0;
let breedMsg = { text: '', until: -1 };
let breedClock = 0;

// 離成體最近的池壁內側（卵黏的地方）。不在池邊就回傳 null
function poolWallSite() {
  if (!POOL || !inChamber(flight.pos)) return null;
  const p = flight.pos, [x0, x1, z0, z1] = POOL.pool;
  if (p[1] > POOL.rim_y + 3.5) return null;
  const faces = [
    { d: Math.abs(p[0] - x0), n: [1, 0, 0], at: (a) => [x0, a, 'z'] },
    { d: Math.abs(p[0] - x1), n: [-1, 0, 0], at: (a) => [x1, a, 'z'] },
    { d: Math.abs(p[2] - z0), n: [0, 0, 1], at: (a) => [a, z0, 'x'] },
    { d: Math.abs(p[2] - z1), n: [0, 0, -1], at: (a) => [a, z1, 'x'] },
  ];
  // 只算「在這面牆的範圍前面」的牆
  const valid = faces.filter((f) => (f.n[0] ? p[2] > z0 - 1 && p[2] < z1 + 1 : p[0] > x0 - 1 && p[0] < x1 + 1));
  if (!valid.length) return null;
  const f = valid.reduce((a, b) => (b.d < a.d ? b : a));
  if (f.d > 3.5) return null;
  return f;
}
// 這面牆上要黏卵的位置：已經有卵的話黏在旁邊（一串一串的），不然就在正前方
function eggSpot(face) {
  const [x0, x1, z0, z1] = POOL.pool;
  const alongX = !face.n[0];
  const lo = (alongX ? x0 : z0) + 0.4, hi = (alongX ? x1 : z1) - 0.4;
  const onFace = eggs.filter((e) => e.n[0] === face.n[0] && e.n[2] === face.n[2]);
  let a = alongX ? flight.pos[0] : flight.pos[2];
  const near = onFace.filter((e) => Math.abs((alongX ? e.p[0] : e.p[2]) - a) < 2);
  if (near.length) a = (alongX ? near[0].p[0] : near[0].p[2]) + (Math.random() < 0.5 ? -1 : 1) * (0.3 + 0.3 * Math.random());
  a = Math.max(lo, Math.min(hi, a));
  const band = POOL.rim_y - POOL.water_y;
  const y = POOL.water_y + band * (0.25 + 0.6 * Math.random());
  const off = BR.eggRadius + 0.01;
  const w = face.at(a);
  const p = w[2] === 'z' ? [w[0], y, w[1]] : [w[0], y, w[1]];
  return [p[0] + face.n[0] * off, p[1], p[2] + face.n[2] * off];
}

// 快捷鍵 P：直接到冷卻池邊（到了就能按 R 分裂）；在冷卻池時再按一次，回到剛剛的位置
let poolReturn = null;
function jumpToPool() {
  if (!POOL) return;
  const goTo = (p, heading) => {
    flight.pos = p.slice(); flight.speed = 0; flight.vy = 0; flight.turn = 0;
    if (heading !== undefined) flight.heading = heading;
    cam.target = p.slice();
  };
  if (inChamber(flight.pos) && poolReturn) {
    goTo(poolReturn.pos, poolReturn.heading);
    poolReturn = null;
    breedMsg = { text: '回到剛剛的地方', until: breedClock + 2 };
  } else {
    poolReturn = { pos: flight.pos.slice(), heading: flight.heading };
    const m = LANDMARKS.find((l) => l.kind === 5);
    const at = [m.at[0], POOL.water_y + 1.8, m.at[2]];
    goTo(at, Math.atan2(m.look[0] - at[0], m.look[2] - at[2]));      // 面向池壁
    if (mode !== 'sleep') setMode('hover');
    breedMsg = { text: '到冷卻池了 · 按 R 分裂，按 P 回去', until: breedClock + 3 };
  }
}

// 現在不能分裂的原因（可以的話回傳 null）
function breedBlocker() {
  if (split) return '正在分裂';
  if (mode === 'sleep') return '睡著了';
  if (!poolWallSite()) return '要在地底冷卻池的池邊才能分裂';
  if (stamina < BR.minStamina) return `體力不夠（要 ${Math.round(BR.minStamina * 100)}% 以上）`;
  if (eggs.length + young.length >= BR.maxOffspring) return '已經有很多後代了';
  if (breedCooldown > 0) return '剛分裂完，休息一下';
  return null;
}
function tryBreed() {
  const why = breedBlocker();
  if (why) { breedMsg = { text: '還不能分裂：' + why, until: breedClock + 2.5 }; return false; }
  const face = poolWallSite();
  split = { t: 0, site: eggSpot(face), n: face.n.slice() };
  return true;
}

function updateBreeding(dt) {
  breedClock += dt;
  breedCooldown = Math.max(0, breedCooldown - dt);
  if (split) {
    split.t += dt;
    if (split.t >= BR.splitTime) {                                 // 光球黏上池壁，變成一顆卵
      eggs.push({ p: split.site, n: split.n, age: 0, hatchAt: BR.incubate * (0.85 + 0.3 * Math.random()), seed: Math.random() });
      stamina = Math.max(0, stamina - BR.cost);
      breedCooldown = BR.cooldown;
      split = null;
      breedMsg = { text: '產下一顆卵', until: breedClock + 3 };
    }
  }
  for (let i = eggs.length - 1; i >= 0; i--) {
    const e = eggs[i];
    e.age += dt;
    if (e.age >= e.hatchAt) {                                     // 孵化
      eggs.splice(i, 1);
      young.push({ pos: [e.p[0] + e.n[0] * 0.5, e.p[1] + 0.2, e.p[2] + e.n[2] * 0.5],
                   heading: Math.atan2(e.n[0], e.n[2]), age: 0, scale: BR.youngStart, born: e.p.slice(), goal: null });
      breedMsg = { text: '卵孵化了！', until: breedClock + 3 };
    }
  }
  updateYoung(dt);
}

// 幼體：自己決定要去哪裡（不跟著成體）。剛孵出來的前幾秒先在卵旁邊飄一下，
// 之後就自己探索：通常在附近找一個地方飛過去，偶爾去看大樹、汽車、廢墟這些地方；到了停下來看一看，再換下一個。
// 怎麼飛過去和成體自己探索時一樣（steerTo：路上有東西擋住就先爬高；route：進出地底經過洞口）。
function youngPickGoal(y) {
  if (raining()) {                                     // 下雨：去最近的躲雨地點（每隻稍微錯開）
    const s = shelterNear(y.pos);
    if (s) return [s.at[0] + (Math.random() - 0.5) * 1.5, s.at[1] - 0.3 - Math.random() * 0.6, s.at[2] + (Math.random() - 0.5) * 1.5];
  }
  if (Math.random() < 0.3 && LANDMARKS.length) {
    const options = LANDMARKS.filter((m) => m.kind !== 0).map((m) => ({ m, w: Math.exp(-Math.hypot(m.at[0] - y.pos[0], m.at[2] - y.pos[2]) / 30) }));
    let r = Math.random() * options.reduce((a, o) => a + o.w, 0);
    for (const o of options) if ((r -= o.w) <= 0) return o.m.at.slice();
  }
  // 附近隨便一個「進得去」的地方（不在牆裡、離地面有一點高度；在地底的話就留在地底）
  for (let k = 0; k < 12; k++) {
    const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * BR.youngRoam;
    const g = [y.pos[0] + Math.sin(a) * d, y.pos[1] + (Math.random() * 3 - 1.2), y.pos[2] + Math.cos(a) * d];
    const under = inChamber(y.pos);
    if (under && !inRoomXZ(g[0], g[2])) continue;
    const floor = groundHeightAt(g[0], g[2], g[1]) + 1.2;
    g[1] = Math.max(g[1], floor);
    g[1] = Math.min(g[1], under ? POOL.ceiling_y - 1.2 : FL.ceilingY - 2);
    if (TREE_CROWN_LIST.some((c) => Math.hypot(c[0] - g[0], c[1] - g[1], c[2] - g[2]) < 3.5)) continue;   // 不要飛進樹冠裡（葉子沒有碰撞形狀）
    const q = g.slice();
    resolveCollisions(q, 0.6);
    if (Math.hypot(q[0] - g[0], q[1] - g[1], q[2] - g[2]) < 0.05) return g;
  }
  return y.pos.slice();
}

function updateYoung(dt) {
  const asleep = false;                                  // 成體睡著時，幼體不用跟著睡，繼續自己到處飛（使用者的設定）
  for (const y of young) {
    y.age += dt;
    y.scale = lerp(BR.youngStart, BR.youngScale, smooth(Math.min(1, y.age / BR.growTime)));
    let input = { fwd: 0, turn: 0, climb: 0 };
    if (y.age < 4) {                                     // 剛孵出來：在卵旁邊往上飄一點
      input.climb = clamp1((y.born[1] + 0.8 - y.pos[1]) / 1.5) * 0.5;
    } else if (!asleep) {
      y.timer = (y.timer || 0) + dt;
      // 被呼喚了：回應完飛回成體身邊（come），到了就繞著成體飛一下（circle），再自己散開
      if (y.comeAt && breedClock >= y.comeAt) { y.comeAt = 0; y.state = 'come'; y.timer = 0; y.orbitA = Math.atan2(y.pos[0] - flight.pos[0], y.pos[2] - flight.pos[2]); }
      if (y.tourHold) {                                  // 導覽的結尾：飛到臨終的成體旁邊陪牠（位置由導覽決定）
        // 先在成體旁邊慢慢繞一圈（使用者：臨終的時候幼體可以在旁邊飛一下），繞回來再停在側邊
        const H = y.tourHold;
        H.t += dt;
        const lap = smooth(clamp01((H.t - H.wait) / H.lapTime));
        const a = H.a0 + lap * Math.PI * 2, bob = 0.25 * Math.sin(H.t * 1.6) * (1 - lap * lap);
        const T = [H.c[0] + Math.sin(a) * H.r, H.c[1] + bob + 0.3 * Math.sin(lap * Math.PI), H.c[2] + Math.cos(a) * H.r];
        resolveCollisions(T, 0.5);
        const before = y.pos.slice();
        // 速度慢慢變、最快 1.6 公尺／秒（不要一下子衝過來）
        if (!y.sv) y.sv = [Math.sin(y.heading) * (y.speed || 0), 0, Math.cos(y.heading) * (y.speed || 0)];
        const want = sub(T, y.pos).map((v) => v * 1.3), wl = Math.hypot(...want);
        if (wl > 1.6) for (let k = 0; k < 3; k++) want[k] *= 1.6 / wl;
        for (let k = 0; k < 3; k++) { y.sv[k] += (want[k] - y.sv[k]) * ease(2.5, dt); y.pos[k] += y.sv[k] * dt; }
        const mv = Math.hypot(y.pos[0] - before[0], y.pos[2] - before[2]) / Math.max(dt, 1e-4);
        // 飛的時候頭朝飛的方向，慢下來就轉頭看著成體
        const faceTo = mv > 0.35 ? Math.atan2(y.pos[0] - before[0], y.pos[2] - before[2]) : Math.atan2(flight.pos[0] - y.pos[0], flight.pos[2] - y.pos[2]);
        y.heading += Math.atan2(Math.sin(faceTo - y.heading), Math.cos(faceTo - y.heading)) * Math.min(1, dt * 2);
        y.speed = 0; y.vy = 0; input = { fwd: 0, turn: 0, climb: 0 };
      } else if (y.sharing) {                                   // 分光中：幼體躲到成體的翅膀下面、稍微偏後，像依偎在成體旁邊被保護著
        // （使用者：再靠近一點，在翅膀下面、後面一點；成體把尾巴柔軟地捲過去碰幼體的尾巴。位置用程式算過：
        //  側邊 0.7、往後 0.7、往下 0.3 公尺，頭朝同一個方向（稍微往外 10 度）→ 成體的尾巴捲約 100 度、伸長約 1.3 倍就碰得到，
        //  兩隻的身體中心只差約 1 公尺，像依偎在翅膀根部下面）
        const side = Math.sin(y.orbitA - flight.heading) >= 0 ? 1 : -1;
        const right = [Math.cos(flight.heading), 0, -Math.sin(flight.heading)], back = [-Math.sin(flight.heading), 0, -Math.cos(flight.heading)];
        const target = [flight.pos[0] + right[0] * side * 0.7 + back[0] * 0.7, flight.pos[1] - 0.3, flight.pos[2] + right[2] * side * 0.7 + back[2] * 0.7];
        const faceTo = flight.heading + side * deg(10);  // 頭朝同一個方向（稍微往外一點點）
        y.nestGap = Math.hypot(...sub(target, y.pos)) + Math.abs(Math.atan2(Math.sin(faceTo - y.heading), Math.cos(faceTo - y.heading)));   // 還差多少才待好
        // 分光時不用自己找路：直接平順地滑到位置、轉好方向（不然轉向和對齊會互相拉扯）
        // FIXED(D46): 滑過去的速度接著原本飛的速度、慢慢變，最快 1 公尺／秒（使用者：傳送能量時幼體還是會瞬間加速）
        if (!y.sv) y.sv = [Math.sin(y.heading) * (y.speed || 0), y.vy || 0, Math.cos(y.heading) * (y.speed || 0)];
        const want = sub(target, y.pos).map((v) => v * 1.2), wl = Math.hypot(...want);
        if (wl > 1.0) for (let k = 0; k < 3; k++) want[k] *= 1.0 / wl;
        for (let k = 0; k < 3; k++) { y.sv[k] += (want[k] - y.sv[k]) * ease(3, dt); y.pos[k] += y.sv[k] * dt; }
        y.heading += Math.atan2(Math.sin(faceTo - y.heading), Math.cos(faceTo - y.heading)) * Math.min(1, dt * 1.6);
        y.speed = 0; y.vy = 0;
        input = { fwd: 0, turn: 0, climb: 0 };
        y.timer = Math.min(y.timer, 0.5);                // 分完光才開始算繞圈的時間
        y.boost = 1;
      } else if (y.state === 'come' || y.state === 'circle') {
        y.sv = null;
        if (y.state === 'circle') y.orbitA += dt * 0.8;
        const R = BR.circleRadius * (0.85 + 0.3 * Math.sin(y.born[0] * 3.1));
        const target = [flight.pos[0] + Math.sin(y.orbitA) * R, flight.pos[1] + 0.3 + 0.35 * Math.sin(y.timer * 1.3 + y.born[2]), flight.pos[2] + Math.cos(y.orbitA) * R];
        input = steerTo(route(target, y.pos), y.pos, y.heading).input;
        const d = Math.hypot(...sub(target, y.pos));
        if (y.state === 'come' && d < 1.3) {
          y.state = 'circle'; y.timer = 0; y.circleFor = lerp(BR.circleTime[0], BR.circleTime[1], Math.random());
          if (y === life.heir) y.circleFor = 1e9;            // 繼承者：一直陪在臨終的成體旁邊
          else shareStart(y);
        }
        else if ((y.state === 'circle' && y.timer > y.circleFor) || (y.state === 'come' && y.timer > 45)) { y.state = 'go'; y.goal = null; y.timer = 0; }
        // 飛回來的時候：離成體還遠才加速，越靠近越慢（使用者：不要突然加速）
        y.boost = y.state === 'come' ? lerp(1, BR.comeSpeed, clamp01((d - 2.5) / 6)) : 1;
      } else {
      y.boost = 1;
      if (!y.goal) { y.goal = youngPickGoal(y); y.state = 'go'; y.timer = 0; y.best = Infinity; y.lastProgress = 0; }
      if (y.state === 'go') {
        const wp = route(y.goal, y.pos);
        const st = steerTo(wp, y.pos, y.heading);
        input = st.input;
        const real = Math.hypot(...sub(y.goal, y.pos));
        if (real < y.best - 0.3) { y.best = real; y.lastProgress = y.timer; }
        if (real < 1.0) { y.state = 'linger'; y.timer = 0; y.lingerFor = lerp(BR.youngLinger[0], BR.youngLinger[1], Math.random()); y.rainWait = raining(); }
        else if (y.timer - y.lastProgress > 6) y.goal = null;          // 卡住了：換一個地方
      } else {
        input.turn = 0.3 * Math.sin(y.timer * 0.7 + y.born[0]);          // 停下來東張西望
        if (y.timer > y.lingerFor && !(raining() && y.lingerFor > 0)) y.goal = null;   // 下雨時躲好了就待著
        if (!raining() && y.rainWait) { y.rainWait = false; y.goal = null; }
      }
      }
    }
    // 飛起來：和成體一樣的方式（轉向、前進、上升），速度比較慢
    // 轉彎和加速都慢慢變（使用者：幼體靠近時突然加速甩尾，不自然）
    y.turnS = (y.turnS || 0) + (input.turn - (y.turnS || 0)) * ease(2.5, dt);
    y.boostS = (y.boostS || 1) + ((y.boost || 1) - (y.boostS || 1)) * ease(1.2, dt);
    y.heading += y.turnS * FL.turnRate * 0.9 * dt;
    const want = Math.max(0, input.fwd) * BR.youngSpeed * y.boostS;
    y.speed = (y.speed || 0) + (want - (y.speed || 0)) * ease(2.5, dt);
    y.vy = (y.vy || 0) + (input.climb * FL.climbSpeed * 0.8 - (y.vy || 0)) * ease(3, dt);
    y.pos[0] += Math.sin(y.heading) * y.speed * dt;
    y.pos[2] += Math.cos(y.heading) * y.speed * dt;
    y.pos[1] += y.vy * dt;
    const r = 0.95 * y.scale;
    // 不要鑽進成體的身體、也不要和別的幼體疊在一起（被呼喚飛回來時特別容易靠太近）
    const keepOff = (c, minD) => {
      const d = sub(y.pos, c), L = Math.hypot(...d);
      if (L < minD && L > 1e-4) for (let k = 0; k < 3; k++) y.pos[k] = c[k] + d[k] / L * minD;
    };
    // 分光時可以依偎得比較近；分完光要拉開距離時慢慢退開（不然會被一下子推開，看起來像突然加速）
    const keepWant = y.sharing || y.tourHold ? 0.95 : 1.6 + r;
    y.keepD = y.keepD === undefined || keepWant < y.keepD ? keepWant : Math.min(keepWant, y.keepD + dt * 0.5);
    keepOff(flight.pos, y.keepD);
    for (const o of young) if (o !== y) keepOff(o.pos, (o.scale + y.scale) * 0.95);
    resolveCollisions(y.pos, r);
    y.pos[1] = Math.max(y.pos[1], groundHeightAt(y.pos[0], y.pos[2], y.pos[1]) + r + 0.15);
    y.pos[1] = Math.min(y.pos[1], FL.ceilingY);
  }
}

// 分光：成體和幼體尾巴碰尾巴，把光分給幼體
//   被呼喚回來的幼體會排隊，一隻一隻來：先飛到成體旁邊（並排），兩條尾巴伸向中間碰在一起，
//   成體閃 → 光流過成體的尾巴 → 流進幼體的尾巴 → 幼體閃 → 尾巴收回，幼體繼續繞一繞再散開
const shareFx = { y: null, t: 0, adultFlick: 0, reach: null, band: null, queue: [], done: 0 };
function shareStart(y) { if (!shareFx.queue.includes(y) && shareFx.y !== y) shareFx.queue.push(y); }
// 世界座標的位移 → 身體自己的座標（模型矩陣的三個軸，除掉縮放）
function toLocalDir(M, d) {
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) { const c = [M[k * 4], M[k * 4 + 1], M[k * 4 + 2]]; out[k] = dot(c, d) / dot(c, c); }
  return out;
}
function updateShare(dt, pose) {
  const S = shareFx, T = BR.shareTimes;
  S.adultFlick = 0; S.reach = null; S.curl = null; S.band = null;
  for (const y of young) { y.reach = null; y.curl = null; y.shareBand = null; y.shareFlick = Math.max(0, (y.shareFlick || 0) - dt * 3); }
  if (S.y && !young.includes(S.y)) S.y = null;
  if (!S.y) { S.queue = S.queue.filter((y) => young.includes(y)); if (!S.queue.length || sleepBlend > 0.5) return; S.y = S.queue.shift(); S.t = 0; }
  const y = S.y;
  S.t += dt;
  const ends = []; let acc = 0; for (const d of T) { acc += d; ends.push(acc); }
  const seg = ends.findIndex((e) => S.t < e);
  if (seg < 0) { S.y = null; S.done++; y.sharing = false; return; }
  const u = (S.t - (seg ? ends[seg - 1] : 0)) / T[seg];                 // 這一段進行到哪裡（0 → 1）
  y.sharing = true;
  // 尾巴伸過去：兩條尾巴的末端各往中間移動一半（第 0 段慢慢伸、最後一段慢慢收回）
  const yp = youngPose(pose, y);
  const ta = tendrilWorld(0, pose), tb = tendrilWorld(0, yp);
  const mid = [(ta[0] + tb[0]) / 2, (ta[1] + tb[1]) / 2, (ta[2] + tb[2]) / 2];
  const ext = seg === 0 ? smooth(u) : seg === T.length - 1 ? 1 - smooth(u) : 1;
  const gap = Math.hypot(...sub(tb, ta));
  if (gap < 2.2) {                                                     // 夠近才伸（太遠就等幼體再靠過來）
    // 碰面的點：靠幼體那邊（成體把尾巴捲過去，幼體的尾巴只稍微迎過來）
    const meet = [tb[0] + (ta[0] - tb[0]) * 0.3, tb[1] + (ta[1] - tb[1]) * 0.3, tb[2] + (ta[2] - tb[2]) * 0.3];
    // 先用「捲起來」讓末端轉到那個方向（柔軟的弧），剩下一點點距離再用小小的拉伸補上
    const aim = (P, curlObj) => {
      const q = toLocalPoint(P.world[0], meet);
      // 多算兩輪：尾巴本來會往下垂、會飄，捲完還差一點；把差的那段加回目標再捲一次，盡量都靠「捲」碰到
      let aimAt = q, tipNow;
      for (let it = 0; it < 3; it++) {
        curlObj.curl = curlToward(aimAt, ext);
        tipNow = toLocalPoint(P.world[0], tendrilWorld(0, Object.assign({}, P, { curl: curlObj.curl, reach: null })));
        if (ext < 0.999) break;
        aimAt = aimAt.map((v, j) => v + (q[j] - tipNow[j]));
      }
      const k = BULB_T * BULB_T * (3 - 2 * BULB_T);
      return sub(q, tipNow).map((v) => v * ext / k);
    };
    const A = {}, Y = {};
    S.reach = aim(pose, A); S.curl = A.curl;
    y.reach = aim(yp, Y); y.curl = Y.curl;
  } else if (seg > 0) { S.t = Math.min(S.t, ends[0] - 0.01); }        // 還沒碰到就先別開始分
  if (seg < T.length - 1 && (y.nestGap === undefined || y.nestGap > 0.15)) { S.t = 0; S.reach = null; S.curl = null; y.reach = null; y.curl = null; }   // 幼體還沒在翅膀下面待好：尾巴先不動，等牠待好再慢慢捲過去
  if (seg === 1) S.adultFlick = 0.7 * (0.5 + 0.5 * Math.sin(S.t * 22));  // 成體快速閃動（原本 45，使用者覺得太快，慢一半）
  if (seg === 2) S.band = [u, 1];                                       // 光從成體的尾巴根部流到末端
  if (seg === 3) y.shareBand = [1 - u, 1];                              // 再從幼體的尾巴末端流回幼體身上
  if (seg === 4) y.shareFlick = 0.9 * (0.5 + 0.5 * Math.sin(S.t * 22)); // 換幼體快速閃動（一樣慢一半）
}

// 幼體的姿勢：借用成體這一幀的動作（拍翅、脈動），搬到幼體的位置、縮小。
// 成體睡著時（翅膀包起來），幼體還醒著：改用剛剛錄下來的「醒著的動作」重複播放（使用者：成體睡覺時幼體不用跟著睡）
const awakeTape = [];
function youngPose(livePose, y) {
  const pose = livePose.sleep > 0.02 && awakeTape.length > 30
    ? Object.assign({}, awakeTape[Math.floor(breedClock * 60 + (y.born[0] || 0) * 7) % awakeTape.length], { shareFlick: 0 })
    : livePose;
  const A = Mat.chain(
    Mat.translate(...y.pos), Mat.rotY(y.heading), Mat.scale(y.scale),
    Mat.rotY(-pose.anchorYaw), Mat.translate(-pose.anchor[0], -pose.anchor[1], -pose.anchor[2]),
  );
  return Object.assign({}, pose, {
    world: pose.world.map((m) => Mat.mul(A, m)),
    glowScale: pose.glowScale * BR.youngGlow,
    coreI: (pose.coreI - (pose.shareFlick || 0)) * lerp(0.6, 1, BR.youngGlow) + (y.replyGlow || 0) * 0.8 + (y.shareFlick || 0),   // 回應叫聲時亮一下；分到光時快速閃動
    tendril: [pose.tendril[0], pose.tendril[1], pose.tendril[2], pose.tendril[3] * y.scale],
    reach: y.reach || null, curl: y.curl || null, share: y.shareBand || null,
  });
}

// 卵和分裂中光球的繪製資料
const EGG_FLOATS = 7;
const eggCpu = new Float32Array((BR.maxOffspring + 2) * EGG_FLOATS);
const eggBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, eggBuf);
gl.bufferData(gl.ARRAY_BUFFER, eggCpu.byteLength, gl.DYNAMIC_DRAW);
const eggVao = gl.createVertexArray();
let eggIndexCount = 0;
{
  gl.bindVertexArray(eggVao);
  const pos = [], idx = [], R = 10, S = 14;
  for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
    const th = Math.PI * i / R, ph = 2 * Math.PI * j / S;
    pos.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) {
    const a = i * (S + 1) + j;
    idx.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2);
  }
  eggIndexCount = idx.length;
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, eggBuf);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, EGG_FLOATS * 4, 0);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, EGG_FLOATS * 4, 12);
  gl.vertexAttribDivisor(1, 1); gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);
}
// 分裂中的光球在哪裡：前一段在核心裡慢慢長大，後一段從核心飛向池壁
function budState(corePos) {
  if (!split) return null;
  const u = smooth(Math.max(0, Math.min(1, (split.t / BR.splitTime - 0.4) / 0.6)));
  const p = [0, 1, 2].map((a) => lerp(corePos[a], split.site[a], u));
  p[1] += Math.sin(Math.PI * u) * 0.35;
  const grow = Math.min(1, split.t / (BR.splitTime * 0.4));
  return { p, r: u > 0 ? lerp(0.07, BR.eggRadius, u) : 0.03 + 0.04 * grow, landing: u };
}
function fillEggs(corePos) {
  let n = 0;
  const put = (p, r, seed, prog, kind) => {
    const o = n * EGG_FLOATS;
    eggCpu.set([p[0], p[1], p[2], r, seed, prog, kind], o);
    n++;
  };
  for (const e of eggs) put(e.p, BR.eggRadius, e.seed, Math.min(1, e.age / e.hatchAt), 0);
  const bud = budState(corePos);
  if (bud) put(bud.p, bud.r, 0.5, 0, bud.landing > 0.97 ? 0 : 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, eggBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, eggCpu, 0, n * EGG_FLOATS);
  return n;
}

// ---------------------------------------------------------------------
//  聲音：核心每次發亮時的透明的「玻璃聲」、成體的叫聲和幼體的回應
//  全部用 Web Audio API 即時合成：幾個正弦波疊在一起（基本音 + 泛音）→ 音量慢慢變大再慢慢消失 → 放到 3D 空間裡的位置
//  （離鏡頭越近越大聲，聽得出從左邊還是右邊來；在地底會有洞穴的回音）
// ---------------------------------------------------------------------
const SND = CONFIG.sound;
const sound = { ctx: null, on: false, master: null, echo: null, echoSend: null, noise: null, nextCall: 0, amb: null,
                stats: { hums: 0, calls: 0, replies: 0, flaps: 0, creaks: 0, drips: 0, wind: 0, leaves: 0, groundLeaves: 0, rumble: 0 } };

// 洞穴回音：用一段慢慢變小的雜訊當作「房間的回音樣本」
function makeEcho(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  const conv = ctx.createConvolver();
  conv.buffer = buf;
  return conv;
}

// 很長、很暗的洞穴回音（參考「恐怖水滴聲」：水滴落下後音量很快掉到一成，但之後一直維持、超過 1.2 秒都還在；
// 沒有一下一下分開的回音，而是糊成一片 → 像在很大的空洞裡）。只給水滴用
function makeCaveVerb(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds), pre = Math.floor(ctx.sampleRate * 0.03);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = pre; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-6.9 * (i - pre) / (ctx.sampleRate * 4));   // 4 秒才完全安靜
  }
  const conv = ctx.createConvolver();
  conv.buffer = buf;
  return conv;
}

// 建立聲音的「線路」：每個聲音 → 主音量 → 喇叭；另外分一點送到回音
function soundGraph(ctx) {
  const master = ctx.createGain();
  master.gain.value = SND.volume;
  const comp = ctx.createDynamicsCompressor();          // 很多聲音疊在一起時避免爆音
  master.connect(comp).connect(ctx.destination);
  const echo = makeEcho(ctx, 3.5);
  const echoSend = ctx.createGain();
  echoSend.gain.value = 0.2;                            // 地面上也留一點空氣感的回音
  echoSend.connect(echo).connect(master);
  // 一段 1 秒的「沙沙」雜訊，拍翅聲就是從這裡剪一小段、濾成像風的「呼」
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // 水滴專用的長回音：聲音比較暗（只留 2800 Hz 以下），陰森但不刺耳
  const caveVerb = makeCaveVerb(ctx, 5);
  const caveDark = ctx.createBiquadFilter();
  caveDark.type = 'lowpass'; caveDark.frequency.value = 2800;
  const caveSend = ctx.createGain();
  caveSend.gain.value = SND.dripCave;
  caveSend.connect(caveVerb).connect(caveDark).connect(master);
  return { master, echo, echoSend, noise, caveSend };
}

// 一聲：f = 音高，len = 持續多久，glide = 結束時的音高（滑音），vol = 音量，pos = 3D 位置，bright = 多亮
function voice(ctx, graph, when, { f, glide = f, len, vol, pos = null, bright = 1 }) {
  // 音量：慢慢浮現 → 停一下下 → 長長的餘韻慢慢消失（像用手指沿著玻璃杯口劃一圈）
  // 很短的聲音（幼體回應）浮現時間跟著縮短，不然還沒出來就結束了
  const attack = Math.min(SND.humAttack, len * 0.4);
  const hold = len * 0.15;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, when);
  env.gain.linearRampToValueAtTime(vol, when + attack);
  env.gain.setValueAtTime(vol, when + attack + hold);
  env.gain.setTargetAtTime(0, when + attack + hold, len / 4);
  // 只濾掉悶悶的低頻、和最刺耳的極高頻，中間的「亮」保留下來
  const low = ctx.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 160;
  const top = ctx.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = SND.brightness * bright;
  // 每個泛音：高的泛音消失得比較快，所以聲音尾巴會越來越純、越來越透
  for (const [mul, g] of SND.partials) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * mul, when);
    o.frequency.exponentialRampToValueAtTime(glide * mul, when + attack + len * 0.8);
    const og = ctx.createGain();
    const amp = g * 0.2 * Math.min(1, bright);
    og.gain.setValueAtTime(amp, when);
    if (mul > 1.5) og.gain.setTargetAtTime(0, when + attack, len / (2 * mul));
    o.connect(og).connect(env);
    o.start(when);
    o.stop(when + attack + len * 1.6 + 0.3);
  }
  env.connect(low).connect(top);
  let out = top;
  if (pos && ctx.createPanner) {
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF';
    pan.distanceModel = 'inverse';
    pan.refDistance = SND.hearDistance;
    pan.rolloffFactor = 1;
    if (pan.positionX) { pan.positionX.value = pos[0]; pan.positionY.value = pos[1]; pan.positionZ.value = pos[2]; }
    else pan.setPosition(pos[0], pos[1], pos[2]);
    out = top.connect(pan);
  }
  out.connect(graph.master);
  out.connect(graph.echoSend);
}

function soundOn() {
  if (!sound.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    sound.ctx = new AC();
    Object.assign(sound, soundGraph(sound.ctx));
    sound.nextCall = sound.ctx.currentTime + 4;
    sound.amb = startAmbient(sound.ctx, sound);
  }
  sound.ctx.resume();
  sound.on = true;
  return true;
}
function soundOff() { sound.on = false; if (sound.ctx) sound.ctx.suspend(); }

// 核心發亮時：輕輕響一聲（累了比較低、睡著時很輕；飛行時不響，見 humWhenFlying）
function playHum(pose, corePos) {
  sound.stats.hums++;
  if (!sound.on) return;
  const tiredPitch = lerp(1, SND.humTiredPitch, pose.tired || 0);
  const f = SND.humPitch * tiredPitch * lerp(1, SND.humSleepPitch, pose.sleep);
  const vol = 0.3 * lerp(1, SND.humSleepVolume, pose.sleep) * (0.5 + 0.5 * Math.min(1, pose.pulseAmp));
  const len = SND.humRelease * lerp(1, 1.6, pose.sleep);
  voice(sound.ctx, sound, sound.ctx.currentTime + 0.01, { f, glide: f * 0.97, len, vol, pos: corePos, bright: lerp(1, 0.6, pose.sleep) });
}

// 翅膀往下拍：很輕的一聲「呼」（像風吹過，不是叫聲）。拍得越大力越清楚
function playFlap(strength, corePos, ctx = sound.ctx, graph = sound, at = null) {
  if (graph === sound) sound.stats.flaps++;
  if ((graph === sound && !sound.on) || SND.flapVolume <= 0) return;
  const when = at ?? ctx.currentTime + 0.01, len = 0.45;
  const src = ctx.createBufferSource();
  src.buffer = graph.noise;
  const band = ctx.createBiquadFilter();               // 只留中間一段頻率，雜訊就變成柔柔的「呼」
  band.type = 'bandpass';
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(SND.flapTone * 1.3, when);
  band.frequency.exponentialRampToValueAtTime(SND.flapTone * 0.7, when + len);   // 往下拍時聲音稍微往下沉
  const env = ctx.createGain();
  const vol = SND.flapVolume * strength;
  env.gain.setValueAtTime(0, when);
  env.gain.linearRampToValueAtTime(vol, when + 0.12);
  env.gain.setTargetAtTime(0, when + 0.12, 0.1);
  src.connect(band).connect(env);
  let out = env;
  if (ctx.createPanner) {
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = SND.hearDistance;
    if (pan.positionX) { pan.positionX.value = corePos[0]; pan.positionY.value = corePos[1]; pan.positionZ.value = corePos[2]; }
    else pan.setPosition(...corePos);
    out = env.connect(pan);
  }
  out.connect(graph.master);
  src.start(when, Math.random() * 0.4, len + 0.1);
}

// 叫聲：成體發出一串滑音，幼體各自隔一下回應（比較高、比較短，從牠們自己的位置傳來）
let callGlow = 0;
function playCall(corePos) {
  sound.stats.calls++;
  callGlow = 1.2;                                         // 叫的時候核心亮一下
  const [a, b, c] = SND.callPitch;
  young.forEach((y, k) => {
    const delay = lerp(SND.youngDelay[0], SND.youngDelay[1], (k * 0.37 + Math.random() * 0.5) % 1);
    y.replyAt = breedClock + delay;
    y.comeAt = y.replyAt + 0.4;                           // 回應完就飛回成體身邊
  });
  if (!sound.on) return;
  const t0 = sound.ctx.currentTime + 0.02;
  voice(sound.ctx, sound, t0, { f: a, glide: b, len: 0.55, vol: 0.55, pos: corePos, bright: 1.3 });
  voice(sound.ctx, sound, t0 + 0.6, { f: b, glide: c, len: 0.8, vol: 0.5, pos: corePos, bright: 1.3 });
}
function playReply(y, pos) {
  sound.stats.replies++;
  y.replyGlow = 1;
  if (!sound.on) return;
  const [a, b] = SND.callPitch;
  const m = SND.youngPitch * (1 + 0.06 * ((young.indexOf(y) % 3) - 1));   // 每隻幼體音高差一點點
  const t0 = sound.ctx.currentTime + 0.01;
  voice(sound.ctx, sound, t0, { f: a * m, glide: b * m, len: 0.3, vol: 0.32, pos, bright: 1.6 });
  voice(sound.ctx, sound, t0 + 0.32, { f: b * m, glide: a * m, len: 0.35, vol: 0.28, pos, bright: 1.6 });
}

// 每一幀：聽的位置跟著鏡頭；偵測核心亮到最高的那一刻；時間到了就叫一聲；幼體到時間就回應
let lastWave = 0, waveRising = false, lastFlap = 0, flapRising = false;
let corePosNow = [0, 0, 0];

// 面板上的「聲音 開／關」（瀏覽器規定：要使用者點一下才能出聲音，所以預設是關的）
const soundButtons = document.querySelectorAll('[data-sound]');
function showSoundState() { soundButtons.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.sound === 'on') === sound.on))); }
soundButtons.forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.sound === 'on') soundOn(); else soundOff();
  showSoundState();
  b.blur();
}));
// ---------------------------------------------------------------------
//  環境音：風聲（一直都在、會起伏）、廢墟的嘎吱聲（偶爾）、地底滴水聲（只在地底）
// ---------------------------------------------------------------------
// 一段會循環播放的雜訊。brown = true 時是比較低沉的「轟」（每一點都接著上一點慢慢變，像風；false 是「沙沙」）
function loopNoise(ctx, seconds, brown) {
  const buf = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = brown ? (last + 0.02 * w) / 1.02 : w;
      d[i] = brown ? last * 3.5 : w;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

// 樹葉沙沙聲的樣本。
//  第 1 版：很多很短的「沙」平均撒在時間上 → 使用者說像下雨（雨滴就是這樣：密度固定、又短又尖）
//  第 2 版：跟著樹枝擺動，擺到最大時很多片葉子一起響 → 還是一顆一顆分得出來，使用者說「劈哩啪啦」、有點散
//  第 3 版（現在）：不要一顆一顆的聲音，改成連續、柔柔的「唰——」：一片沙聲跟著樹枝擺動平順地變大變小，
//                 裡面只有一點點很細的抖動（每秒十幾次、平滑地變化，耳朵聽不出一顆一顆）
function rustleBuffer(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const ph = ch * 1.7;                                   // 左右兩邊的樹枝擺動不完全一樣
    // 樹枝擺動：幾個慢慢的波疊在一起（頻率都是 1/seconds 的整數倍，循環播放時接得起來）
    const sway = (t) => {
      const v = 0.5 + 0.3 * Math.sin(2 * Math.PI * (4 / seconds) * t + ph) + 0.15 * Math.sin(2 * Math.PI * (2 / seconds) * t + 2 * ph) + 0.1 * Math.sin(2 * Math.PI * (7 / seconds) * t + 1);
      return Math.max(0, Math.min(1, v));
    };
    // 細細的抖動：每秒 14 個隨機值，中間平滑地接起來（頭尾接成同一個值，循環時才不會跳一下）
    const K = Math.round(seconds * 14), pts = Array.from({ length: K }, () => Math.random());
    const flutter = (t) => {
      const x = (t / seconds) * K, k = Math.floor(x) % K, f = x - Math.floor(x), s = f * f * (3 - 2 * f);
      return pts[k] * (1 - s) + pts[(k + 1) % K] * s;
    };
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, w = sway(t);
      const env = 0.08 + 0.9 * w * w * (0.8 + 0.4 * flutter(t));
      lp += 0.5 * ((Math.random() * 2 - 1) - lp);          // 雜訊稍微磨圓，比較柔
      d[i] = lp * env * 1.6;
    }
  }
  return buf;
}

// 地上的落葉＋草叢（參考錄音「木枯らし_風に吹かれる落ち葉」「草むらガサゴソ」）：
//   落葉：聲音很亮（4000 Hz 以上最多，1000～4000 Hz 也有一些），每秒大約 7 下乾乾脆脆的「喀沙」，被風吹著在地上滾
//   草叢：一次大約 1 秒、柔柔的「沙——」，偶爾出現
//   兩種混在一起，底下再墊一層很輕的沙聲
function groundRustleBuffer(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch), env = new Float32Array(n).fill(0.12);
    // 落葉：每秒約 7 下、每下 0.01～0.03 秒，很快消失
    for (let k = 0; k < seconds * 7; k++) {
      const at = Math.floor(Math.random() * n), len = Math.floor(sr * (0.01 + Math.random() * 0.02)), amp = 0.3 + Math.random() * 0.6;
      for (let i = 0; i < len; i++) env[(at + i) % n] += amp * Math.exp(-5 * i / len);
    }
    // 草叢：每 1.5～3 秒一次、每次 0.6～1.1 秒，慢慢起來再慢慢消失
    for (let t = Math.random(); t < seconds; t += 1.5 + Math.random() * 1.5) {
      const at = Math.floor(t * sr), len = Math.floor(sr * (0.6 + Math.random() * 0.5)), amp = 0.25 + Math.random() * 0.25;
      for (let i = 0; i < len; i++) env[(at + i) % n] += amp * Math.sin(Math.PI * i / len);
    }
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1.1, env[i]);
  }
  return buf;
}

// 地底很細微的水面晃動聲：
//   第 1 版（很早以前）：悶悶的低頻雜訊 → 方向錯了
//   第 2 版：照「寧靜水滴聲」水滴之間的頻率分布，做一片 1200～8000 Hz 的雜訊、一波一波起伏
//           → 數字很像，但使用者聽起來是「沙沙聲」（一片雜訊在耳朵裡就是沙沙、嘶嘶，不像水）
//   第 3 版（現在）：拿掉雜訊，改成很多個很小的「氣泡聲」—— 水面晃動、水流的聲音，其實是水裡的小氣泡在響：
//     每個氣泡是很短、有音高的「啵」，音高往上滑一點（跟水滴同樣的原理，只是更小更輕）；
//     大氣泡低沉、比較長（像「咕」），小氣泡高、比較短；
//     跟著水面一波一波（每秒約 0.4～1.7 次）的節奏出現：水波起來時多幾個，退下去時幾乎沒有
function waterSurfaceBuffer(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  const k = 2 * Math.PI / seconds;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const ph = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];
    const lap = (t) => Math.max(0, Math.min(1, 0.35 + 0.3 * Math.sin(k * 3 * t + ph[0]) + 0.22 * Math.sin(k * 7 * t + ph[1]) + 0.15 * Math.sin(k * 10 * t + ph[2]) + 0.1 * Math.sin(k * 14 * t + ph[3])));
    let t = Math.random() * 0.2;
    while (t < seconds) {
      const w = lap(t);
      t += -Math.log(1 - Math.random()) / (0.1 + 2.5 * w * w); // 水波起來時一秒 2～3 個，退下去時很少（原本一秒 7 個，使用者覺得太密）
      if (t >= seconds) break;
      const f0 = Math.pow(10, Math.log10(200) + Math.random() * (Math.log10(900) - Math.log10(200)));   // 原本 380～2400 Hz，使用者覺得太高
      const dur = 0.02 + 0.04 * (300 / f0);                    // 大氣泡（低音）比較長
      const rise = 0.08 + 0.2 * Math.random();                 // 往上滑少一點，比較不會「啾」
      const amp = (0.25 + 0.75 * Math.random()) * (0.4 + 0.6 * w);
      const at = Math.floor(t * sr), m = Math.floor(dur * 4 * sr);
      let p = 0;
      for (let i = 0; i < m; i++) {
        const x = i / sr;
        p += 2 * Math.PI * f0 * (1 + rise * Math.min(1, x / dur)) / sr;
        const e = Math.min(1, x / 0.0015) * Math.exp(-x / (dur / 2.5));
        d[(at + i) % n] += amp * e * Math.sin(p);
      }
    }
  }
  return buf;
}

// 打開聲音時，把一直在播的幾條「環境聲線」接好：風、地底水波。音量先是 0，由 updateAmbient 每一格慢慢調
// 雨聲（照使用者給的參考錄音「雨の音」分析後調整）：
//   參考錄音幾乎是連續的「沙——」（最大聲和平均只差 1.2 倍，聽不太到一顆一顆的滴答），
//   500～16000 Hz 都差不多大聲，500 Hz 以下很快變小。
//   做法：粉紅雜訊（低音比白雜訊多一點、比較柔）＋每秒 1500 顆很小很短的雨滴（只是讓聲音有一點顆粒感），
//   再用濾波器拿掉 550 Hz 以下和 9000 Hz 以上。用 Python 照同樣的方法算過，各頻段的比例和起伏程度都和參考錄音接近。
function rainBuffer(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;   // 粉紅雜訊（Paul Kellet 的濾波器）
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    const drops = Math.floor(seconds * 1500);
    for (let k = 0; k < drops; k++) {
      const at = Math.floor(Math.random() * n), amp = -Math.log(1 - Math.random()) * 0.18;   // 大部分很小、偶爾大一點
      const dec = sr * (0.0002 + Math.random() * 0.0008);
      for (let j = 0; j < dec * 5; j++) d[(at + j) % n] += amp * Math.exp(-j / dec) * (Math.random() * 2 - 1);
    }
    const fade = Math.floor(sr * 0.05);                   // 頭尾接起來不要有「喀」一聲
    for (let i = 0; i < fade; i++) { const w = i / fade; d[i] = d[i] * w + d[n - fade + i] * (1 - w); }
  }
  return buf;
}

function startAmbient(ctx, graph) {
  const wind = loopNoise(ctx, 6, false);
  const windLow = ctx.createBiquadFilter();              // 拿掉 150 Hz 以下（參考錄音的風幾乎沒有這麼低的聲音）
  windLow.type = 'highpass';
  windLow.frequency.value = 150;
  const windTone = ctx.createBiquadFilter();             // 2000 Hz 以上慢慢變弱 → 跟參考錄音的風一樣
  windTone.type = 'lowpass';
  windTone.frequency.value = SND.windTone;
  windTone.Q.value = 0.7;
  const windGain = ctx.createGain();
  windGain.gain.value = 0;
  const windPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;   // 風會慢慢從左邊飄到右邊
  wind.connect(windLow).connect(windTone).connect(windGain);
  if (windPan) windGain.connect(windPan).connect(graph.master); else windGain.connect(graph.master);
  wind.start();

  // 樹葉：樹枝擺動時很多片葉子一起「唰」→ 一波一波的沙沙聲（見 rustleBuffer）
  const leaf = ctx.createBufferSource();
  leaf.buffer = rustleBuffer(ctx, 8);
  leaf.loop = true;
  const leafLow = ctx.createBiquadFilter();
  leafLow.type = 'highpass'; leafLow.frequency.value = 900;
  const leafTop = ctx.createBiquadFilter();
  leafTop.type = 'lowpass'; leafTop.frequency.value = 4200;      // 第一版留到 7500，太尖、像雨
  const leafGain = ctx.createGain();
  leafGain.gain.value = 0;
  leaf.connect(leafLow).connect(leafTop).connect(leafGain);
  let leafOut = leafGain, leafPan = null;
  if (ctx.createPanner) {                                 // 放在最近那棵大樹的樹冠上
    leafPan = ctx.createPanner();
    leafPan.panningModel = 'HRTF'; leafPan.distanceModel = 'inverse'; leafPan.refDistance = 12;
    leafOut = leafGain.connect(leafPan);
  }
  leafOut.connect(graph.master);
  leaf.start();

  // 地上的落葉＋草叢：只留亮亮的高頻（參考錄音大多在 4000 Hz 以上）
  const ground = ctx.createBufferSource();
  ground.buffer = groundRustleBuffer(ctx, 10);
  ground.loop = true;
  const groundLow = ctx.createBiquadFilter();
  groundLow.type = 'highpass'; groundLow.frequency.value = 1100;   // 參考錄音 1000～4000 Hz 也有不少，太高會只剩「嘶」
  const groundTop = ctx.createBiquadFilter();
  groundTop.type = 'lowpass'; groundTop.frequency.value = 11000;
  const groundGain = ctx.createGain();
  groundGain.gain.value = 0;
  ground.connect(groundLow).connect(groundTop).connect(groundGain).connect(graph.master);
  ground.start();

  // 背景的低沉轟鳴：很低的雜訊（參考錄音最強在 80～100 Hz），再加一點每秒 24 次的粗粗抖動（地鳴り的「ゴゴゴ」）
  const bed = loopNoise(ctx, 7, true);
  const bedLow = ctx.createBiquadFilter();
  bedLow.type = 'highpass'; bedLow.frequency.value = 45;
  const bedTop = ctx.createBiquadFilter();
  bedTop.type = 'lowpass'; bedTop.frequency.value = 260;
  const rough = ctx.createGain();                         // 這個音量會被下面的抖動推上推下
  rough.gain.value = 1;
  const shake = ctx.createOscillator();
  shake.frequency.value = 24;
  const shakeDepth = ctx.createGain();
  shakeDepth.gain.value = 0;
  shake.connect(shakeDepth).connect(rough.gain);
  shake.start();
  const bedGain = ctx.createGain();
  bedGain.gain.value = 0;
  bed.connect(bedLow).connect(bedTop).connect(rough).connect(bedGain).connect(graph.master);
  bed.start();

  // 地底的機器運轉聲：兩個鋸齒波（每個都帶一整串泛音），音高差一點點 → 會慢慢「嗡～嗡～」起伏；
  // 只留 700 Hz 以下，聽起來悶悶的、像隔著牆的馬達
  const motor = ctx.createGain();
  for (const df of [0, 0.35]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = SND.machinePitch + df;
    o.connect(motor);
    o.start();
  }
  const motorTone = ctx.createBiquadFilter();
  motorTone.type = 'lowpass'; motorTone.frequency.value = 700; motorTone.Q.value = 0.5;
  const motorBody = ctx.createBiquadFilter();             // 稍微加強 110～330 Hz（筆電喇叭聽得到、又夠低沉的那一段）
  motorBody.type = 'peaking'; motorBody.frequency.value = 200; motorBody.Q.value = 0.8; motorBody.gain.value = 6;
  const machineGain = ctx.createGain();
  machineGain.gain.value = 0;
  motor.gain.value = 0.5;
  motor.connect(motorTone).connect(motorBody).connect(machineGain).connect(graph.master);
  machineGain.connect(graph.echoSend);

  const water = ctx.createBufferSource();
  water.buffer = waterSurfaceBuffer(ctx, 8);
  water.loop = true;
  const waterLow = ctx.createBiquadFilter();
  waterLow.type = 'highpass'; waterLow.frequency.value = 150;
  const waterTop = ctx.createBiquadFilter();
  waterTop.type = 'lowpass'; waterTop.frequency.value = 3000;
  const waterTone = ctx.createBiquadFilter();             // 不特別加強哪一段
  waterTone.type = 'peaking'; waterTone.frequency.value = 1000; waterTone.Q.value = 0.7; waterTone.gain.value = 0;
  const waterGain = ctx.createGain();
  waterGain.gain.value = 0;
  water.connect(waterLow).connect(waterTop).connect(waterTone).connect(waterGain).connect(graph.master);
  waterGain.connect(graph.echoSend);
  water.start();
  // 雨聲（在地底聽起來悶悶的：把高音濾掉）
  const rain = ctx.createBufferSource();
  rain.buffer = rainBuffer(ctx, 6);
  rain.loop = true;
  const rainLow = ctx.createBiquadFilter();
  rainLow.type = 'highpass'; rainLow.frequency.value = 550;
  const rainTop = ctx.createBiquadFilter();
  rainTop.type = 'lowpass'; rainTop.frequency.value = 9000;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0;
  rain.connect(rainLow).connect(rainTop).connect(rainGain).connect(graph.master);
  rain.start();
  return { windTone, windGain, windPan, waterGain, leafGain, leafPan, groundGain, bedGain, bedLow, shakeDepth, machineGain, rainGain, rainTop };
}

// 放到 3D 位置上（和叫聲一樣：越近越大聲、聽得出左右）
function placeAt(ctx, node, pos, ref) {
  if (!ctx.createPanner) return node;
  const pan = ctx.createPanner();
  pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = ref;
  if (pan.positionX) { pan.positionX.value = pos[0]; pan.positionY.value = pos[1]; pan.positionZ.value = pos[2]; }
  else pan.setPosition(...pos);
  return node.connect(pan);
}

// 嘎吱：像老舊的門被風慢慢推開的「咿——」。原理是「卡住 → 滑一下 → 又卡住」，每滑一下就是一個小「喀」。
//  第 1 版：很低的鋸齒波，間隔完全一樣 → 使用者覺得怪，像電子嗡嗡聲
//  第 2 版：每秒 10～85 下的小喀＋低低的共鳴 → 使用者說像蟾蜍（青蛙的叫聲剛好就是這個速度）
//  第 3 版（現在）：開頭幾下慢慢的「喀、喀」→ 很快加速到每秒一兩百下以上，喀連成一條有音高的「咿——」，音高跟著門的移動飄上飄下 → 最後慢下來停住；
//                 共鳴音比較高（木頭、門板的聲音），不再是低低的「咯」
function creakBuffer(ctx, len) {
  const sr = ctx.sampleRate, n = Math.floor(sr * len);
  const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const base = 900 + Math.random() * 500;                         // 這扇門的音色，每次不太一樣
  const modes = [[base, 1, 0.004], [base * 2.1, 0.6, 0.003], [base * 3.4, 0.3, 0.002]];   // [頻率, 大小, 消失時間]
  const top = 160 + Math.random() * 160;                          // 「咿——」的音高（每秒幾下喀）
  const ph = Math.random() * 6.28;
  const rate = (x) => {
    const glide = 1 + 0.22 * Math.sin(2 * Math.PI * 0.9 * x + ph) + 0.08 * Math.sin(2 * Math.PI * 4.5 * x);   // 門移動時音高飄動
    if (x < 0.12) return 18 * Math.pow(top / 18, x / 0.12);       // 開頭：喀、喀 → 很快變快
    if (x > 0.85) return Math.max(25, top * glide * Math.pow(0.12, (x - 0.85) / 0.15));   // 結尾：慢下來停住
    return top * glide;
  };
  let t = 0.01;
  while (t < len - 0.02) {
    const x = t / len;
    const amp = Math.min(1, x / 0.08) * Math.min(1, (1 - x) / 0.15) * (0.75 + 0.25 * Math.random());
    const at = Math.floor(t * sr);
    for (const [f, a, dec] of modes) {
      const m = Math.floor(dec * 5 * sr);
      for (let k = 0; k < m && at + k < n; k++) d[at + k] += amp * a * Math.exp(-k / (dec * sr)) * Math.sin(2 * Math.PI * f * k / sr);
    }
    t += (1 / rate(x)) * (0.94 + 0.12 * Math.random());          // 一點點不規則，聽起來才不像機器
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < n; i++) d[i] *= 0.6 / Math.max(peak, 1e-6);  // 喀變密之後會疊得很大聲，統一音量
  return buf;
}

function playCreak(pos, gust) {
  sound.stats.creaks++;
  if (!sound.on || SND.creak <= 0) return;
  const ctx = sound.ctx;
  const parts = Math.random() < 0.7 ? 1 : 2;             // 大多是「咿——」一聲，有時候門被推回來，再「咿」一次
  let t = ctx.currentTime + 0.02;
  for (let k = 0; k < parts; k++) {
    const len = 0.9 + Math.random() * 0.9;
    const src = ctx.createBufferSource();
    src.buffer = creakBuffer(ctx, len);
    const env = ctx.createGain();
    env.gain.value = SND.creak * (0.6 + 0.4 * gust) * 1.2;
    const placed = placeAt(ctx, src.connect(env), pos, 6);
    placed.connect(sound.master);
    placed.connect(sound.echoSend);
    src.start(t);
    t += len + 0.2 + Math.random() * 0.4;
  }
}

// 滴水：
//   第 1 版：650～1350 Hz、音高往上滑 → 太尖太細
//   第 2 版（參考「水が滴る音」）：700 或 1200 Hz → 太悶
//   第 3 版：取中間、尾巴拉長到 0.15 秒、一串小水滴＋水波聲 → 還是不太像
//   第 4 版（參考「寧靜水滴聲」）：很短的一聲＋1.8／2.5／4.7 倍泛音、音高往下 → 使用者說像木魚
//     原因：①當時分析方法太粗，誤以為音高往下；用更精細的方法重看，範例的水滴其實 0.04 秒內往「上」升約 13%
//          （水滴掉進水裡，水面下的小氣泡越來越小、音就越來越高 —— 木魚的音高完全不動）
//          ②那幾個不整齊的泛音，正是敲木頭、金屬的特徵；範例的水滴其實幾乎是純音
//          ③參考「恐怖水滴聲」：水滴後面有很長的洞穴回音（0.15 秒後還有 20～40%），這是「在洞裡滴進水裡」的感覺
//   第 5 版（現在）：純音、0.04 秒內往上升約 15%；回音加長加強；
//     三種混著出現：大多是清清的「滴」（900～1300 Hz）、有時高一點（1400～1750 Hz）、偶爾一聲低沉的「咚」（380～450 Hz，比較長）
function dripSound(ctx, t, f, vol, pos, len) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  o.frequency.setValueAtTime(f, t + 0.012);                       // 前 0.01 秒音高先不動
  o.frequency.exponentialRampToValueAtTime(f * 1.13, t + 0.045);  // 再往上升（範例：0.02～0.04 秒時升最多）
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.002);
  g.gain.setValueAtTime(vol, t + 0.005);
  g.gain.setTargetAtTime(0, t + 0.005, len);
  o.connect(g);
  o.start(t);
  o.stop(t + len * 8 + 0.05);
  const placed = placeAt(ctx, g, pos, 5);
  placed.connect(sound.master);
  const wet = ctx.createGain();                            // 水滴特別送多一點到回音
  wet.gain.value = SND.dripEcho;
  placed.connect(wet).connect(sound.echoSend);
  if (sound.caveSend) placed.connect(sound.caveSend);    // 陰森的長回音（一點點）
}

function playDrip(pos) {
  sound.stats.drips++;
  if (!sound.on || SND.drip <= 0) return;
  const ctx = sound.ctx, t = ctx.currentTime + 0.01;
  const r = Math.random();
  const [f, len, loud] = r < 0.7 ? [900 + Math.random() * 400, 0.016, 1]        // 清清的「滴」
                      : r < 0.9 ? [1400 + Math.random() * 350, 0.013, 0.8]     // 高一點的「滴」
                      :           [380 + Math.random() * 70, 0.03, 1.3];       // 低沉的「咚」
  const vol = SND.drip * loud * (0.35 + 0.65 * Math.random());   // 有遠有近
  dripSound(ctx, t, f, vol, pos, len);
}

// 每一格都會呼叫：決定風多大、什麼時候嘎吱、什麼時候滴水。聲音關著的時候也照樣算（只是不出聲），方便檢查
const amb = { clock: 0, nextCreak: 8, nextDrip: 1, gustAt: 10, gustLen: 7, gustPower: 1 };
function updateAmbient(dt) {
  amb.clock += dt;
  const c = amb.clock;
  const under = !!(POOL && inChamber(flight.pos));
  // 陣風：平常沒有風；時間到了吹一陣（慢慢變大 → 慢慢停），吹完再等一段時間
  if (c >= amb.gustAt + amb.gustLen) {
    amb.gustLen = lerp(SND.windLen[0], SND.windLen[1], Math.random());
    amb.gustAt = c + lerp(SND.windEvery[0], SND.windEvery[1], Math.random());
    amb.gustPower = 0.75 + 0.25 * Math.random();
  }
  const u = (c - amb.gustAt) / amb.gustLen;                // 這一陣風吹到哪裡了（0 開始 → 1 結束）
  // 開頭和結尾都很平緩（慢慢起風、慢慢停），中間忽強忽弱
  const shape = u > 0 && u < 1 ? Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * u), 0.7) * 0.75 * (0.85 + 0.1 * Math.sin(c * 0.7) + 0.05 * Math.sin(c * 1.9)) : 0;   // 最大聲的地方壓低（使用者：最大聲時再小一點），整陣風比較平均
  const gust = shape * amb.gustPower;
  amb.gustNow = under ? 0 : gust;                        // 給翅膀用：起風時往兩側收
  const height = clamp01((flight.pos[1] - groundHeightAt(flight.pos[0], flight.pos[2], flight.pos[1])) / 20);
  const wind = under ? 0 : SND.wind * gust * lerp(1, SND.windHigh, height);
  sound.stats.wind = wind;
  // 樹葉：有風才響（和風一起變大變小），地底沒有
  const leaves = under ? 0 : SND.leaves * gust;
  sound.stats.leaves = leaves;
  // 地上的落葉＋草叢：也跟著風；離地面越近越清楚（飛高了就聽不太到）
  const groundLeaves = under ? 0 : SND.groundLeaves * gust * (1 - 0.85 * height);
  sound.stats.groundLeaves = groundLeaves;
  // 背景轟鳴：一直都在；地底比較大聲、比較粗
  const rumble = SND.rumble * (under ? SND.rumbleCave : 1) * (0.92 + 0.08 * Math.sin(c * 8.6));
  sound.stats.rumble = rumble;
  const machine = under ? SND.machine * (0.9 + 0.1 * Math.sin(c * 0.7)) : 0;
  sound.stats.machine = machine;
  let tree = null, td = Infinity;
  for (const m of LANDMARKS) if (m.kind === 0) { const d = Math.hypot(m.look[0] - flight.pos[0], m.look[2] - flight.pos[2]); if (d < td) { td = d; tree = m.look; } }
  // 嘎吱：只在地面上；風越大越快來下一聲
  if (!under && c >= amb.nextCreak) {
    const near = LANDMARKS.filter((m) => m.kind >= 1 && m.kind <= 3 && Math.hypot(m.at[0] - flight.pos[0], m.at[2] - flight.pos[2]) < 45);
    let pos;
    if (near.length) { const m = near[Math.floor(Math.random() * near.length)]; pos = [m.look[0], m.look[1] + 1, m.look[2]]; }
    else { const a = Math.random() * Math.PI * 2; pos = [flight.pos[0] + Math.sin(a) * 15, groundHeightAt(flight.pos[0], flight.pos[2], flight.pos[1]) + 3, flight.pos[2] + Math.cos(a) * 15]; }
    playCreak(pos, gust);
    amb.nextCreak = c + lerp(SND.creakEvery[0], SND.creakEvery[1], Math.random()) * (1.3 - 0.6 * gust);
  }
  // 滴水：只在地底
  if (under && c >= amb.nextDrip) {
    // 在牠附近 25 公尺內的池子裡滴（池子很大，太遠的聽不到）
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 22;
    const x = clamp(flight.pos[0] + Math.cos(a) * r, POOL.pool[0] + 0.5, POOL.pool[1] - 0.5);
    const z = clamp(flight.pos[2] + Math.sin(a) * r, POOL.pool[2] + 0.5, POOL.pool[3] - 0.5);
    playDrip([x, POOL.water_y, z]);
    // 偶爾連著滴兩下（第二下隔一點點、從別的地方）；不然就等久一點
    amb.nextDrip = !amb.pairDone && Math.random() < SND.dripPair ? c + 0.3 + Math.random() * 0.6 : c + lerp(SND.dripEvery[0], SND.dripEvery[1], Math.random());
    amb.pairDone = amb.nextDrip - c < 1;
  } else if (!under) { amb.nextDrip = c + 1.5; amb.pairDone = false; }   // 一下去過一下下就會聽到第一滴
  if (!sound.on || !sound.amb) return;
  const now = sound.ctx.currentTime, A = sound.amb;
  A.windGain.gain.setTargetAtTime(wind * 0.6, now, under ? 0.4 : 0.8);
  A.windTone.frequency.setTargetAtTime(SND.windTone * (0.8 + 0.5 * gust), now, 0.8);
  if (A.windPan) A.windPan.pan.setTargetAtTime(0.45 * Math.sin(c * 0.05), now, 1);
  A.leafGain.gain.setTargetAtTime(leaves, now, 0.5);
  A.groundGain.gain.setTargetAtTime(groundLeaves, now, 0.4);
  A.bedGain.gain.setTargetAtTime(rumble, now, 1.2);
  A.machineGain.gain.setTargetAtTime(machine, now, 1.5);
  const rainVol = WE.sound * weather.rain * (under ? 0.35 : 1) * (0.88 + 0.08 * Math.sin(c * 0.23) + 0.04 * Math.sin(c * 0.71));   // 雨勢有一點點起伏
  sound.stats.rain = rainVol;
  A.rainGain.gain.setTargetAtTime(rainVol, now, 0.8);
  A.rainTop.frequency.setTargetAtTime(under ? 600 : 9000, now, 0.8);
  A.shakeDepth.gain.setTargetAtTime(under ? 0.45 : 0.12, now, 1.2);
  A.bedLow.frequency.setTargetAtTime(under ? 70 : 45, now, 1.2);   // 地底：參考的地鳴り集中在 60～250 Hz，更低的拿掉一些
  if (A.leafPan && tree) {
    if (A.leafPan.positionX) { A.leafPan.positionX.value = tree[0]; A.leafPan.positionY.value = tree[1]; A.leafPan.positionZ.value = tree[2]; }
    else A.leafPan.setPosition(...tree);
  }
  A.waterGain.gain.setTargetAtTime(under ? SND.water * (0.7 + 0.3 * Math.sin(c * 0.6)) * 0.5 : 0, now, 0.6);
}

function updateSound(dt, pose, corePos, eye, target) {
  callGlow = Math.max(0, callGlow - dt * 1.5);
  // 核心亮度到頂（剛剛還在變亮、現在開始變暗）→ 響一聲
  const w = pose.wave;
  const flying = pose.fly > 0.5;
  if (w < lastWave && waveRising && lastWave > 0.6 && (SND.humWhenFlying || !flying)) playHum(pose, corePos);
  waveRising = w > lastWave;
  lastWave = w;
  // 翅膀拍到最高、開始往下拍的那一刻 → 呼
  const fs = Math.sin(pose.phase);
  if (fs < lastFlap && flapRising && lastFlap > 0.9 && pose.fly > 0.3) playFlap(Math.min(1, pose.fly), corePos);
  flapRising = fs > lastFlap;
  lastFlap = fs;
  // 醒著的時候，偶爾自己叫一聲
  const now = breedClock;
  if (!sound.nextCallAt) sound.nextCallAt = now + 6;
  if (SND.autoCall && mode !== 'sleep' && pose.sleep < 0.1 && now >= sound.nextCallAt) {
    playCall(corePos);
    sound.nextCallAt = now + lerp(SND.callEvery[0], SND.callEvery[1], Math.random());
  }
  for (const y of young) {
    y.replyGlow = Math.max(0, (y.replyGlow || 0) - dt * 1.5);
    if (y.replyAt && now >= y.replyAt) { y.replyAt = 0; playReply(y, y.pos); }
  }
  updateAmbient(dt);
  if (!sound.on) return;
  // 聽的人站在鏡頭的位置，面向鏡頭看的方向
  const L = sound.ctx.listener, f = norm(sub(target, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  if (L.positionX) {
    L.positionX.value = eye[0]; L.positionY.value = eye[1]; L.positionZ.value = eye[2];
    L.forwardX.value = f[0]; L.forwardY.value = f[1]; L.forwardZ.value = f[2];
    L.upX.value = u[0]; L.upY.value = u[1]; L.upZ.value = u[2];
  } else { L.setPosition(...eye); L.setOrientation(...f, ...u); }
  // 在地底：回音變大
  const want = POOL && inChamber(flight.pos) ? SND.caveEcho : 0.2;
  sound.echoSend.gain.setTargetAtTime(want, sound.ctx.currentTime, 0.5);
}

// ---------------------------------------------------------------------
//  牠自己的行為（brain）：沒人操作時自己探索；天快亮時自己飛去躲起來睡
//  做法：brain 決定「要去哪裡」，再換成和按鍵一樣的指令（前進、轉向、上升）交給飛行
// ---------------------------------------------------------------------
const AU = CONFIG.autonomy;
const LANDMARK_NAMES = ['大樹', '汽車', '警告牌', '廢墟', '真菌', '冷卻池'];
const LANDMARKS = ENV && ENV.landmarks ? ENV.landmarks.map((m) => ({ at: [m[0], m[1], m[2]], look: [m[3], m[4], m[5]], kind: m[6] })) : [];
// 躲藏點：只留下「生物真的進得去」的（不卡在牆或樓板裡、正上方沒有東西擋住，從上面可以直接降落進去）
// （第一次用到時才檢查：碰撞和射線的程式在檔案後面才準備好）
let shelterCache = null;
function shelters() {
  if (shelterCache) return shelterCache;
  shelterCache = (ENV && ENV.shelters ? ENV.shelters : []).map((s) => ({ at: [s[0], s[1], s[2]], kind: s[3] })).filter((s) => {
    const p = s.at.slice();
    resolveCollisions(p, FL.collisionRadius + 0.15);
    if (Math.hypot(p[0] - s.at[0], p[1] - s.at[1], p[2] - s.at[2]) > 0.05) return false;
    if (s.kind === 2) return true;                        // 地底：從洞口進去（route 會帶路），不用檢查正上方
    const up = FL.ceilingY - 1 - s.at[1];
    return up > 0 && rayClearance(s.at, [0, 1, 0], up) >= up - 0.01;
  });
  return shelterCache;
}

const brain = {
  state: 'manual',        // manual 你在操控、explore 飛去探索、linger 停下來看、rest 累了休息、seek 找地方躲、hidden 躲好了
  input: null,            // 給飛行的指令（null = 用鍵盤）
  idle: 0,                // 多久沒按鍵了（秒）
  goal: null, look: null, label: '',
  timer: 0,               // 目前這件事做了多久
  best: Infinity, lastProgress: 0,
  disabled: false,        // 自動檢查時關掉
};
function brainHandOver() {
  brain.idle = 0;
  if (brain.state !== 'manual' && brain.state !== 'hidden') { brain.state = 'manual'; brain.input = null; }
}
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp1 = (x) => Math.max(-1, Math.min(1, x));

// 樹冠的位置（大約是樹幹七成高的地方），飛行時要避開
const TREE_CROWN_LIST = ENV && ENV.landmarks ? ENV.landmarks.filter((m) => m[6] === 0).map((m) => [m[3], m[4], m[5]]) : [];
// 朝目標飛：路上有東西擋住就先往上爬，越過去再前進；快到了就減速、對準高度
function steerTo(goal, p = flight.pos, heading = flight.heading) {
  const d = sub(goal, p);
  const hd = Math.hypot(d[0], d[2]);
  const dist = Math.hypot(d[0], d[1], d[2]);
  const diff = wrapAngle(Math.atan2(d[0], d[2]) - heading);
  let fwd = hd > 0.6 ? Math.max(0, 1 - Math.abs(diff) / 1.2) * Math.min(1, hd / 4) : 0;
  let climb = clamp1(d[1] / 1.5);
  if (dist > 1.5) {
    const clear = rayClearance(p, [d[0] / dist, d[1] / dist, d[2] / dist], dist) >= dist - 0.3;
    if (!clear) {
      const look = Math.min(hd, 8);
      const ahead = hd > 0.5 && rayClearance(p, [d[0] / hd, 0, d[2] / hd], look) < look - 0.3;
      if (ahead) { climb = 1; fwd *= 0.25; }              // 正前方有東西：先爬高
      else climb = Math.max(climb, 0);                     // 前面空了，但直直飛過去會撞到：保持高度往前
    }
  }
  // FIXED(D45): 樹冠（葉子沒有碰撞形狀）也要避開：前方 12 公尺內、路線旁邊 4 公尺內有樹冠，而且高度差不多，就先爬高從上面飛過去
  // （目的地本來就在那棵樹下面的話，例如躲雨、睡覺，就不用繞開）
  if (hd > 1.5) {
    const ux = d[0] / hd, uz = d[2] / hd;
    for (const c of TREE_CROWN_LIST) {
      const rx = c[0] - p[0], rz = c[2] - p[2];
      const along = rx * ux + rz * uz;
      if (along < -1 || along > Math.min(12, hd + 4)) continue;
      if (Math.abs(rx * uz - rz * ux) > 4) continue;                 // 離路線太遠
      if (p[1] > c[1] + 3.8 || p[1] < c[1] - 4.5) continue;          // 已經在樹冠上面，或在樹冠下面很低的地方
      if (Math.hypot(goal[0] - c[0], goal[2] - c[2]) < 4.5 && goal[1] < c[1] + 1) continue; // 目的地就在這棵樹的樹冠下面（躲雨、睡覺）
      climb = 1; fwd *= along < 4 ? 0.2 : 0.55;
      break;
    }
  }
  // 牠的翅膀在牆邊會收起來，太靠近目標的時候放慢
  return { input: { fwd, turn: clamp1(diff * 2), climb }, dist, hd };
}

// 要進出地底時，先經過洞口：地面上 → 洞口正上方 → 往下穿過洞口 → 地底（出來時反過來）
function route(goal, p = flight.pos) {
  if (!POOL) return goal;
  const hc = [(POOL.hole[0] + POOL.hole[1]) / 2, (POOL.hole[2] + POOL.hole[3]) / 2];
  const nearHole = Math.hypot(p[0] - hc[0], p[2] - hc[1]) < 1.8;
  const inShaft = inHoleXZ(p[0], p[2]) && p[1] < POOL.surface_y + 1.5 && p[1] > POOL.ceiling_y - 1.5;
  const pIn = inChamber(p), gIn = inChamber(goal);
  // 從地面上飛去洞口：先在比較高的地方（地面上 6 公尺）飛到洞口正上方，再往下降（太低會撞到倒下的鐵絲網、瓦礫）
  if (gIn && !pIn) return inShaft || nearHole ? [hc[0], POOL.floor_y + 4, hc[1]] : [hc[0], POOL.surface_y + 6, hc[1]];
  if (!gIn && (pIn || inShaft)) return nearHole ? [hc[0], POOL.surface_y + 3.5, hc[1]] : [hc[0], POOL.ceiling_y - 2.5, hc[1]];
  return goal;
}

function nearestShelter() {
  let best = null, bd = Infinity;
  for (const s of shelters()) {
    const d = Math.hypot(s.at[0] - flight.pos[0], s.at[2] - flight.pos[2]) + Math.abs(s.at[1] - flight.pos[1]) * 1.5;
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function pickLandmark() {
  // 有自己種的真菌時，偶爾回去看看
  if (fungi.length && Math.random() < 0.25) {
    const f = fungi[Math.floor(Math.random() * fungi.length)];
    return { at: [f.p[0] + f.n[0] * 2, f.p[1] + f.n[1] * 2 + 0.5, f.p[2] + f.n[2] * 2], look: f.p, kind: 4 };
  }
  // 越近的地方越容易被選中，但不要一直回到剛剛那個
  const options = LANDMARKS.filter((m) => m !== brain.lastMark).map((m) => {
    const d = Math.hypot(m.at[0] - flight.pos[0], m.at[2] - flight.pos[2]);
    let w = Math.exp(-d / 25);
    // 冷卻池：體力夠、後代還不多的時候特別想去（去繁殖）
    if (m.kind === 5) w *= stamina >= BR.minStamina && eggs.length + young.length < BR.maxOffspring ? 6 : 0.3;
    return { m, w };
  });
  let r = Math.random() * options.reduce((a, o) => a + o.w, 0);
  for (const o of options) { if ((r -= o.w) <= 0) return o.m; }
  return options.length ? options[0].m : null;
}

function startGoing(state, goal, look, label) {
  brain.state = state; brain.goal = goal; brain.look = look; brain.label = label;
  brain.timer = 0; brain.best = Infinity; brain.lastProgress = 0;
  // 遠的地方多給一點時間（要進出地底的話再多一點）
  const far = Math.hypot(...sub(goal, flight.pos)) / FL.maxSpeed;
  brain.giveUp = Math.max(AU.giveUpAfter, far * 2 + (POOL && inChamber(goal) !== inChamber(flight.pos) ? 20 : 0));
}

function updateBrain(dt) {
  brain.idle += dt;
  if (life.stage !== 'alive') { brain.input = dyingInput(); brain.state = 'manual'; return; }   // 臨終：不再聽按鍵，慢慢降下來
  if (tour.active) { brain.input = tour.input; return; }    // 導覽中：動作由導覽決定
  if (brain.disabled || !AU.enabled) { brain.input = null; return; }
  if (split) { brain.input = null; return; }                // 分裂的時候不動
  if (mode === 'sleep') { brain.input = null; if (brain.state !== 'hidden') brain.state = 'manual'; return; }
  if (brain.state === 'hidden') brain.state = 'manual';     // 醒來了
  brain.timer += dt;
  const hour = dayClock.phase * 24;
  const userIdle = brain.idle > 3;

  // 1. 天快亮了：自己找地方躲（你在操控時不搶，但你一停手牠就去）
  const preDawn = (hour >= AU.seekHour && hour < 6) || (isDaytime() && brain.state === 'seek');
  if (preDawn && userIdle && brain.state !== 'seek') {
    const s = nearestShelter();
    if (s) startGoing('seek', s.at, null, s.kind === 0 ? '飛去樹冠下躲起來' : '飛進廢墟裡躲起來');
  }
  if (brain.state === 'seek') {
    if (mode !== 'fly') setMode('fly');
    const st = steerTo(route(brain.goal));
    brain.input = st.input;
    const realDist = Math.hypot(...sub(brain.goal, flight.pos));
    if (realDist < 0.9 || brain.timer > AU.seekTimeout) {     // 到了（或找太久了）：就地睡
      brain.state = 'hidden'; brain.input = null;
      daySleep = true; keys.clear(); setMode('sleep');
    }
    return;
  }

  // 1b. 下雨了：自己飛去躲雨（你在操控時不搶）；躲好了就停在那裡，雨停了再出來
  if (raining() && userIdle && brain.state !== 'rain' && brain.state !== 'rainHide') {
    const s = shelterNear(flight.pos);
    if (s) startGoing('rain', s.at, null, s.kind === 0 ? '飛去樹冠下躲雨' : s.kind === 2 ? '飛去地底躲雨' : '飛進廢墟裡躲雨');
  }
  if (brain.state === 'rain') {
    if (mode !== 'fly') setMode('fly');
    brain.input = steerTo(route(brain.goal)).input;
    if (Math.hypot(...sub(brain.goal, flight.pos)) < 0.9 || brain.timer > AU.seekTimeout) { brain.state = 'rainHide'; brain.timer = 0; }
    if (!raining() && weather.target === 0) { brain.state = 'manual'; brain.idle = AU.idleDelay; }
    return;
  }
  if (brain.state === 'rainHide') {
    if (mode !== 'hover') setMode('hover');
    brain.input = { fwd: 0, turn: 0, climb: 0 };
    if (weather.rain < 0.1) { brain.state = 'manual'; brain.idle = AU.idleDelay; }   // 雨停了：出來
    return;
  }

  // 2. 太久沒人操作（而且是晚上）：自己探索
  if (brain.state === 'manual') {
    if (brain.idle > AU.idleDelay && !isDaytime() && LANDMARKS.length) {
      const m = pickLandmark();
      if (m) { brain.lastMark = m; startGoing('explore', m.at, m.look, LANDMARK_NAMES[m.kind]); }
    } else { brain.input = null; return; }
  }
  if (isDaytime()) { brain.state = 'manual'; brain.input = null; return; }   // 白天被你叫醒時不自己亂飛

  if (brain.state !== 'rest' && stamina < CONFIG.stamina.tiredBelow) {      // 累了：停下來漂浮休息
    brain.state = 'rest'; brain.timer = 0;
  }
  if (brain.state === 'rest') {
    if (mode !== 'hover') setMode('hover');
    brain.input = { fwd: 0, turn: 0, climb: 0 };
    if (stamina > 0.6) brain.state = 'manual';               // 休息夠了，再去探索
    return;
  }
  // 起風了：停止飛行，在空中漂浮，風停了再繼續（使用者的設定）
  if (brain.state === 'explore' && (amb.gustNow || 0) > 0.3) {
    if (mode !== 'hover') setMode('hover');
    brain.input = { fwd: 0, turn: 0, climb: 0 };
    brain.lastProgress += dt; brain.giveUp += dt;            // 等風的時間不算「卡住」
    brain.windHold = true;
    return;
  }
  brain.windHold = false;
  if (brain.state === 'explore') {
    if (mode !== 'fly') setMode('fly');
    const wp = route(brain.goal);
    const wpKey = wp.map((x) => x.toFixed(1)).join();
    if (wpKey !== brain.wpKey) { brain.wpKey = wpKey; brain.best = Infinity; brain.lastProgress = brain.timer; }  // 換下一段路
    const st = steerTo(wp);
    brain.input = st.input;
    if (st.dist < brain.best - 0.5) { brain.best = st.dist; brain.lastProgress = brain.timer; }
    const realDist = Math.hypot(...sub(brain.goal, flight.pos));
    if (realDist < 1.2) {                                    // 到了：停下來看一看
      brain.state = 'linger'; brain.timer = 0;
      brain.lingerFor = lerp(AU.linger[0], AU.linger[1], Math.random());
    } else if (brain.timer - brain.lastProgress > 8 || brain.timer > brain.giveUp) {
      brain.state = 'manual'; brain.idle = AU.idleDelay;     // 到不了：換一個地方
    }
    return;
  }
  if (brain.state === 'linger') {
    if (mode !== 'hover') setMode('hover');
    const d = sub(brain.look, flight.pos);
    const diff = wrapAngle(Math.atan2(d[0], d[2]) - flight.heading);
    // 停下來時慢慢降到離下面的東西（地面、車頂、牆頂）約 2 公尺，孢子才落得到，在那裡長出真菌
    const below = Math.min(rayClearance(flight.pos, [0, -1, 0], 30), flight.pos[1] - groundHeightAt(flight.pos[0], flight.pos[2], flight.pos[1]));
    const sink = Math.max(0, below - AU.sowHeight);
    brain.input = { fwd: 0, turn: clamp1(diff * 1.5) * 0.6, climb: -clamp1(sink / 1.5) * 0.6 };
    // 在冷卻池邊、可以分裂的時候：分裂（繁殖）；只差一點體力的話，就在池邊休息到夠了
    if (brain.label === '冷卻池' && !split && brain.timer > 1.5) {
      const why = breedBlocker();
      if (!why) {
        tryBreed();
        brain.lingerFor = brain.timer + BR.splitTime + 3;
      } else if (why.startsWith('體力') && brain.timer < 40) {
        brain.lingerFor = Math.max(brain.lingerFor, brain.timer + 1);
      }
    }
    if (brain.timer > brain.lingerFor && !split) { brain.state = 'manual'; brain.idle = AU.idleDelay; }
  }
}

function brainStatus() {
  switch (brain.state) {
    case 'seek': return isDaytime() ? '天亮了！' + brain.label : '天快亮了，' + brain.label;
    case 'explore': return brain.windHold ? '起風了，停下來漂浮' : '自己探索中 · 去看看' + brain.label;
    case 'linger': return brain.label === '冷卻池' ? '在冷卻池邊' : '正在看' + brain.label + '…';
    case 'rest': return '自己探索中 · 累了，休息一下';
    case 'rain': return '下雨了，' + brain.label;
    case 'rainHide': return '躲雨中（雨停了會出來）';
    default: return null;
  }
}

// ---------------------------------------------------------------------
//  輻射：真菌的能量來源（使用者的設定）
//  牠會發光，是因為和牠共生的真菌會發光；真菌靠輻射發光、長大。
//  所以待在輻射強的地方（冷卻池、反應爐附近），牠身上真菌的能量會慢慢充滿，光比較亮；
//  離開太久，能量慢慢用掉，光會暗一點（但不會熄掉）。
// ---------------------------------------------------------------------
const RAD = CONFIG.radiation;
const RAD_SRC = ENV && ENV.radiation ? ENV.radiation.map((r) => ({ p: [r[0], r[1], r[2]], k: r[3], r: r[4] })) : [];
function radiationAt(p) {
  let s = RAD.background;
  for (const q of RAD_SRC) {
    const d2 = (p[0] - q.p[0]) ** 2 + (p[1] - q.p[1]) ** 2 + (p[2] - q.p[2]) ** 2;
    s += q.k * Math.exp(-d2 / (q.r * q.r));
  }
  return Math.min(1.5, s);
}
let lightEnergy = 0.8;              // 身上真菌的能量（0～1），決定牠的光有多亮
function updateRadiation(dt) {
  const rad = radiationAt(flight.pos);
  if (rad > 0.12) lightEnergy += RAD.energyUp * rad * dt;
  else lightEnergy -= RAD.energyDown * dt;
  lightEnergy = Math.max(0, Math.min(1, lightEnergy));
  return rad;
}
function radiationText(rad) {
  const word = rad < 0.08 ? '很弱' : rad < 0.25 ? '弱' : rad < 0.6 ? '中' : '強';
  return `${word} · 光 ${Math.round(lerp(RAD.minGlow, 1, lightEnergy) * 100)}%`;
}

// ---------------------------------------------------------------------
//  生命循環（使用者的設定）
//  卵 → 幼體 → 成體 → 變老（光變暗、飛得慢）→ 死去：在原地慢慢降到地面，光一閃一閃地熄掉，
//  身體化成一大片發光真菌（真菌養牠、牠散播真菌、死後又變回真菌）。
//  最大的孩子會飛過來，接下牠最後的光、長成新的成體，你就換成操控牠（一代接一代）。
//  沒有孩子的話，那片真菌裡會長出一隻新的幼體。按 G 可以讓牠快速變老。
// ---------------------------------------------------------------------
const LF = CONFIG.life;
const life = { age: 0, gen: 1, fast: false, stage: 'alive', t: 0, scale: 1, heir: null, bloom: null, deaths: 0, noHandover: false };
const lifeFrac = () => Math.min(1, life.age / LF.lifespanDays);
const oldness = () => smooth(Math.max(0, Math.min(1, (lifeFrac() - LF.oldAt) / (1 - LF.oldAt))));   // 0 年輕 → 1 很老
function lifeText() {
  const day = Math.floor(life.age) + 1;
  const stage = life.stage !== 'alive' ? '臨終' : life.scale < 0.99 ? '長大中' : oldness() > 0.5 ? '老年' : oldness() > 0 ? '漸漸變老' : '壯年';
  return `第 ${life.gen} 代 · 第 ${day} 天 · ${stage}${life.fast ? ' ▸▸' : ''}`;
}
function toggleFastAging() {
  if (life.stage !== 'alive') return;
  life.fast = !life.fast;
  breedMsg = { text: life.fast ? '快速變老中（再按 G 停止）' : '恢復正常的速度', until: breedClock + 2.5 };
}
// FIXED(D42): 正下方的表面（地面，或下面那塊平放的方塊的頂面，例如樓板、瓦礫）有多遠。
// 原本用 rayClearance，但那是給鏡頭用的，會預留 0.3 公尺不要貼著牆 → 死去的地方長出的真菌浮在地上 0.3～0.5 公尺
function surfaceBelow(p) {
  let y = groundHeightAt(p[0], p[2], p[1]);
  for (const b of boxesNear(p[0] - 0.1, p[0] + 0.1, p[2] - 0.1, p[2] + 0.1)) {
    if (Math.abs(b.ax[1][1]) < 0.9) continue;                    // 只看平放的方塊
    const d = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]];
    if (Math.abs(d[0] * b.ax[0][0] + d[1] * b.ax[0][1] + d[2] * b.ax[0][2]) > b.h[0]) continue;
    if (Math.abs(d[0] * b.ax[2][0] + d[1] * b.ax[2][1] + d[2] * b.ax[2][2]) > b.h[2]) continue;
    const top = b.c[1] + b.h[1] * Math.abs(b.ax[1][1]);
    if (top <= p[1] + 0.01 && top > y) y = top;
  }
  return y;
}
function belowDistance(p) {
  return p[1] - surfaceBelow(p);
}
function startDying() {
  life.stage = 'dying'; life.t = 0; life.fast = false; life.bloomed = false;
  split = null; keys.clear();
  if (mode !== 'hover') setMode('hover');
  // 最大（最早孵出來）的孩子是繼承者：飛回來繞著牠
  life.heir = young.length ? young.reduce((a, b) => (b.age > a.age ? b : a)) : null;
  if (life.heir) { life.heir.state = 'come'; life.heir.timer = 0; life.heir.comeAt = 0; life.heir.sharing = false;
    life.heir.orbitA = Math.atan2(life.heir.pos[0] - flight.pos[0], life.heir.pos[2] - flight.pos[2]); }
  breedMsg = { text: '老了……慢慢停了下來', until: breedClock + 4 };
}
// 死去的地方長出一大片真菌，孢子一下子散開
// 死去的地方長出真菌：先從身體邊緣長出第一圈，再一圈一圈往外擴散（使用者：要從身體周邊開始長）
//   每一圈：離身體中心多遠、幾片、什麼時候開始長（秒）、長多大
const BLOOM_RINGS = [
  { r: 0.9, n: 5, at: [0.2, 1.2], size: [1.0, 1.4] },
  { r: 1.7, n: 6, at: [2.5, 4.0], size: [0.9, 1.3] },
  { r: 2.6, n: 7, at: [5.0, 7.5], size: [0.7, 1.1] },
  { r: 3.5, n: 7, at: [8.5, 12], size: [0.5, 0.9] },
];
const bloom = { queue: [], clock: 0 };
function bloomAt(p) {
  bloom.clock = 0; bloom.queue = [];
  const a0 = Math.random() * Math.PI * 2;
  for (const ring of BLOOM_RINGS) {
    for (let k = 0; k < ring.n; k++) {
      const a = a0 + (k + Math.random() * 0.6) / ring.n * Math.PI * 2, r = ring.r * (0.85 + 0.3 * Math.random());
      bloom.queue.push({ at: lerp(ring.at[0], ring.at[1], Math.random()), q: [p[0] + Math.sin(a) * r, p[1] + 0.5, p[2] + Math.cos(a) * r], size: lerp(ring.size[0], ring.size[1], Math.random()) });
    }
  }
  bloom.queue.sort((x, y) => x.at - y.at);
  for (let k = 0; k < 25 && spores.length < SP.max; k++) {          // 最後幾顆孢子，輕輕飄起來
    const r = randInSphere();
    spores.push({ p: [p[0], p[1] + 0.3, p[2]], v: [r[0] * 0.25, 0.15 + Math.abs(r[1]) * 0.2, r[2] * 0.25], age: 0, life: lerp(SP.life[0], SP.life[1], Math.random()), seed: Math.random() });
  }
}
function updateBloom(dt) {
  if (!bloom.queue.length) return;
  bloom.clock += dt;
  while (bloom.queue.length && bloom.clock >= bloom.queue[0].at) {
    const b = bloom.queue.shift(), q = b.q.slice();
    q[1] = q[1] - belowDistance(q);                       // 貼在正下方的地面（或地板）上
    const before = fungi.length;
    seedFungus(q, [0, 1, 0]);
    const f = fungi.length > before ? fungi[fungi.length - 1] : null;
    if (f) { f.target = b.size; f.size = 0; f.bright = Math.max(f.bright, 1.6); }   // 從很小開始，慢慢長出來
  }
}
// 遺體：孩子接手後，身體還躺在原地（真菌在旁邊慢慢長大），過一陣子才慢慢沉進土裡
const remains = [];
let lastAdultPose = null, lastAdultCore = null;
function updateRemains(dt) {
  for (let i = remains.length - 1; i >= 0; i--) {
    const r = remains[i];
    r.t += dt;
    r.sink = smooth(Math.max(0, Math.min(1, (r.t - LF.restTime) / LF.sinkTime))) * 1.6;
    if (r.t > LF.restTime + LF.sinkTime) remains.splice(i, 1);   // 已經完全沉進土裡了
  }
}
function remainsPose(r) {
  if (r.sink <= 0) return r.pose;
  const T = Mat.translate(0, -r.sink, 0);
  return Object.assign({}, r.pose, { world: r.pose.world.map((m) => Mat.mul(T, m)) });
}

// 換成孩子（或從真菌裡長出來的新幼體）
function handOver() {
  if (lastAdultPose) {                                   // 留下遺體（不發光、不動）
    remains.push({ pose: Object.assign({}, lastAdultPose, { coreI: 0, eyeGlow: 0, glowScale: 0, pulseBase: 0, pulseAmp: 0, shareFlick: 0, reach: null, curl: null, share: null,
      tendril: [lastAdultPose.tendril[0], 0, 0, lastAdultPose.tendril[3]] }), core: lastAdultCore.slice(), t: 0, sink: 0 });
    if (remains.length > 3) remains.shift();
  }
  const heir = life.heir && young.includes(life.heir) ? life.heir : null;
  if (heir) {
    young.splice(young.indexOf(heir), 1);
    flight.pos = heir.pos.slice(); flight.heading = heir.heading;
    life.scale = heir.scale;
  } else {
    flight.pos = [life.bloom[0], life.bloom[1] + 1.2, life.bloom[2]];
    life.scale = BR.youngStart;
  }
  flight.speed = 0; flight.vy = 0; flight.turn = 0;
  cam.target = flight.pos.slice();
  life.age = 0; life.gen += 1; life.stage = 'alive'; life.t = 0; life.heir = null; life.deaths += 1;
  stamina = 1; lightEnergy = 0.8; exhausted = false;
  if (mode === 'sleep') setMode('hover');
  brain.state = 'manual'; brain.input = null; brain.idle = 0;
  breedMsg = { text: heir ? `第 ${life.gen} 代：幼體接下了成體的光，長成新的成體` : `第 ${life.gen} 代：真菌裡長出了新的幼體`, until: breedClock + 5 };
}
function updateLife(dt) {
  updateBloom(dt);
  if (life.stage === 'alive') {
    const daysPerSecond = life.fast ? LF.lifespanDays / LF.fastSeconds : dayClock.speed / DN.dayLength;
    life.age += daysPerSecond * dt;
    // 接手的孩子慢慢長成成體
    if (life.scale < 1) life.scale = Math.min(1, life.scale + dt * (1 - BR.youngStart) / LF.growTime);
    if (life.age >= LF.lifespanDays) startDying();
    return;
  }
  life.t += dt;
  // FIXED(D49): 要等身體真的碰到地面才開始長（使用者），不再用「掉下去幾秒後」當備案
  // FIXED(D47): 臨終時、身體一落地就開始長真菌，從身體邊緣一圈一圈往外長（使用者：臨終的時候真菌要從身體周邊開始長）
  const startBloom = () => {
    life.bloomed = true;
    life.bloom = [flight.pos[0], flight.pos[1] - belowDistance(flight.pos), flight.pos[2]];
    bloomAt(life.bloom);
  };
  if ((life.stage === 'dying' || life.stage === 'passing') && !life.bloomed && bodyOnGround) startBloom();   // 從比較高的地方掉下來時，可能光熄了還沒落地：落地才長
  if (life.stage === 'dying' && life.t >= LF.dyingTime) {
    life.stage = 'passing'; life.t = 0;
    breedMsg = { text: '光熄了……地上慢慢長出真菌', until: breedClock + 4 };
  } else if (life.stage === 'passing' && life.t >= LF.passTime && (life.bloomed || life.t > LF.passTime + 15)) {
    if (!life.noHandover) handOver();                      // 導覽的結尾：停在倒下的畫面，不換下一代
  }
}
// 臨終：慢慢降到地面附近，停在那裡
function dyingInput() {
  const below = belowDistance(flight.pos);
  // 使用者：死亡的時候掉到地上。一開始還撐著（光閃幾下），然後掉下去
  if (life.stage === 'dying' && life.t < LF.fallAt) return { fwd: 0, turn: 0, climb: 0 };
  return { fwd: 0, turn: 0, climb: below > 0.3 ? -1 : 0 };
}
// 這一幀成體的樣子：年紀（光變暗）、能量、臨終（一閃一閃熄掉）、化成真菌（身體縮小消失）、長大中（比較小）
function lifePose(raw, t) {
  let glow = lerp(RAD.minGlow, 1, lightEnergy) * (1 - 0.5 * oldness());
  let s = life.scale;
  if (life.stage === 'dying') {
    // 先閃幾下，掉到地上之後慢慢熄滅
    const flicker = 0.55 + 0.45 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1.0);
    const fade = 1 - smooth(Math.max(0, Math.min(1, (life.t - LF.fallAt) / (LF.dyingTime - LF.fallAt))));
    glow *= lerp(1, flicker, smooth(Math.min(1, life.t / 1.5))) * fade;
  } else if (life.stage === 'passing') {
    glow = 0;                                           // 光熄了；身體留在地上，不會縮小消失
  }
  if (glow > 0.999 && s > 0.999) return raw;
  s = Math.max(0.001, s);
  const c = flight.pos;
  const S = Mat.chain(Mat.translate(c[0], c[1], c[2]), Mat.scale(s), Mat.translate(-c[0], -c[1], -c[2]));
  return Object.assign({}, raw, {
    world: s > 0.999 ? raw.world : raw.world.map((m) => Mat.mul(S, m)),
    coreI: raw.coreI * glow,
    pulseBase: raw.pulseBase * glow, pulseAmp: raw.pulseAmp * glow,   // 菌絲和翅膀上的光也跟著熄滅
    glowScale: raw.glowScale * s * glow,
    tendril: [raw.tendril[0], raw.tendril[1], raw.tendril[2], raw.tendril[3] * s],
    eyeGlow: raw.eyeGlow * glow,
  });
}

// ---------------------------------------------------------------------
//  天氣：偶爾下雨（按 Y 也可以切換）
//  下雨時：雨絲、天色變暗、霧變濃、地面和牆變濕（變暗、有反光、積水上有漣漪）、雨聲；
//  牠和幼體會找地方躲雨（樹冠下、陽台下、地底），真菌變得更亮（使用者的設定）
// ---------------------------------------------------------------------
const WE = CONFIG.weather;
const weather = { rain: 0, wet: 0, target: 0, clock: 0, next: lerp(WE.every[0], WE.every[1], Math.random()), until: 0 };
function toggleRain() {
  if (weather.target > 0) { weather.target = 0; weather.next = weather.clock + lerp(WE.every[0], WE.every[1], Math.random()); }
  else { weather.target = 1; weather.until = weather.clock + lerp(WE.length[0], WE.length[1], Math.random()); }
  breedMsg = { text: weather.target ? '開始下雨了' : '雨要停了', until: breedClock + 2.5 };
}
function updateWeather(dt) {
  weather.clock += dt;
  if (weather.target === 0 && weather.clock >= weather.next) { weather.target = 1; weather.until = weather.clock + lerp(WE.length[0], WE.length[1], Math.random()); }
  if (weather.target === 1 && weather.clock >= weather.until) { weather.target = 0; weather.next = weather.clock + lerp(WE.every[0], WE.every[1], Math.random()); }
  weather.rain += Math.sign(weather.target - weather.rain) * Math.min(Math.abs(weather.target - weather.rain), dt / WE.fade);
  // 地面：下雨時很快變濕，雨停之後慢慢乾
  weather.wet = weather.rain > weather.wet ? Math.min(weather.rain, weather.wet + dt / 8) : Math.max(weather.rain, weather.wet - dt / WE.dryTime);
}
const raining = () => weather.rain > WE.shelterAt;
// 離 p 最近的躲雨地點（樹冠下、陽台下、地底）
function shelterNear(p) {
  let best = null, bd = Infinity;
  for (const s of shelters()) {
    const d = Math.hypot(s.at[0] - p[0], s.at[2] - p[2]) + Math.abs(s.at[1] - p[1]) * 1.5 + (s.kind === 2 ? 25 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// ---------------------------------------------------------------------
//  一鍵導覽（按 V）：老師要我們做一個快捷鍵，一鍵展示這個生物的外貌、習性和所有功能
//  順序和時間是使用者決定的（一晚 → 一個白天 → 再到晚上，大約 3 分鐘）：
//    1 牠的樣子（21:30）→ 2 飛行與漂浮 → 3 散播孢子、長出真菌 → 4 呼喚與分光
//    → 5 地底冷卻池：輻射與繁殖（23:00～00:30）→ 6 起風（01:00）→ 7 下雨（01:30～03:00）
//    → 8 天快亮，飛去樹冠下倒掛睡覺（05:30～06:30）→ 9 牠睡覺時，鏡頭去看整個世界（白天 07:00～17:00）
//    → 10 傍晚回到牠身邊，天黑醒來（～19:00）→ 11 一生的結尾：變老、掉到地上、光熄滅、長出真菌（停在這裡，不換下一代）
//  導覽時：牠的動作由導覽決定（不聽其他按鍵），時間由導覽控制（面板上的時鐘會快轉），畫面下方有字幕。
//  再按一次 V：中途停止（回到一般操作）；看完之後按 V：從頭再看一次。
// ---------------------------------------------------------------------
const tour = { active: false, done: false, i: 0, u: 0, input: null, cam: null, camTarget: null, home: null, spots: {} };
const tourCaption = (() => {
  const el = document.createElement('div');
  el.id = 'tourCaption';
  el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:min(820px,86vw);padding:10px 18px;' +
    'border-radius:10px;background:rgba(12,16,18,0.72);color:#eef6f4;font:16px/1.55 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;' +
    'text-align:center;pointer-events:none;display:none;letter-spacing:0.02em;backdrop-filter:blur(4px);white-space:pre-line';   // 字幕裡的 \n 會換行
  document.body.appendChild(el);
  return el;
})();
// 換場景的淡出淡入：一層全黑的幕，蓋在畫面上、控制面板和字幕下面
const tourFade = (() => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none';
  canvas.parentNode.insertBefore(el, canvas.nextSibling);
  return el;
})();
tourCaption.style.zIndex = '20';
const FADE_OUT = 0.8, FADE_HOLD = 0.35, FADE_IN = 0.9;   // 淡出、黑畫面停一下、淡入（秒）
function tourSay(text) {
  if (tourCaption.textContent !== text) tourCaption.textContent = text;
  tourCaption.style.display = text ? 'block' : 'none';
}
const tourGround = (x, z, y) => groundHeightAt(x, z, y === undefined ? 5 : y);
function tourPlace(p, heading) {
  const q = p.slice(); resolveCollisions(q, FL.collisionRadius);
  flight.pos = q; flight.speed = 0; flight.vy = 0; flight.turn = 0;
  if (heading !== undefined) flight.heading = heading;
  cam.target = q.slice();
}
function tourFly(goal) {
  if (mode !== 'fly') setMode('fly');
  tour.input = steerTo(route(goal)).input;
  return Math.hypot(...sub(goal, flight.pos));
}
function tourHover() { if (mode !== 'hover' && mode !== 'sleep') setMode('hover'); tour.input = { fwd: 0, turn: 0, climb: 0 }; }
function tourHoverAt(goal) {           // 在一個點附近漂浮（慢慢靠過去）
  if (mode !== 'hover') setMode('hover');
  const st = steerTo(goal);
  tour.input = { fwd: st.input.fwd * 0.5, turn: st.input.turn, climb: st.input.climb };
}
function tourTime(h0, h1, u, dur, fastPart = 1) {
  const k = smooth(Math.min(1, u / (dur * fastPart)));
  dayClock.phase = (((h0 + (h1 - h0) * k) % 24) + 24) % 24 / 24;
  dayClock.speed = (h1 - h0) / (dur * fastPart) > 0.03 && k < 1 ? DN.fastForward : 1;   // 面板上的時鐘顯示 ▸▸
}
const tourEase = (a, b, k) => a + (b - a) * k;
// 樹冠的位置（大約是樹幹七成高的地方）：樹葉沒有碰撞形狀，鏡頭要自己避開
const TREE_CROWNS = LANDMARKS.filter((m) => m.kind === 0).map((m) => m.look);
function crownBlocks(from, to) {
  // FIXED(D50): 樹冠用「直立的圓柱」來算（半徑 4.2 公尺、樹冠中心往下 3 到往上 5.5 公尺），原本用半徑 3.2 的球太小，
  //   葉子伸出去的部分擋住了也不知道（使用者：停下來漂浮那一幕被樹擋住）
  const d = sub(to, from), L = Math.hypot(...d);
  for (let t = 1.2; t <= L; t += 0.4) {
    const q = [from[0] + d[0] * t / L, from[1] + d[1] * t / L, from[2] + d[2] * t / L];
    for (const c of TREE_CROWNS) {
      const h = Math.hypot(q[0] - c[0], q[2] - c[2]);
      if (q[1] < c[1] && h < 0.9) return true;                         // 樹幹
      if (h < 4.2 && q[1] > c[1] - 3 && q[1] < c[1] + 5.5
        && Math.hypot(from[0] - c[0], from[2] - c[2]) > 4.2) return true;   // 樹冠（牠自己躲在下面的那棵樹不算）
    }
  }
  return false;
}
// 從想要的角度開始，左右輪流試，找第一個看得到牠（沒被樹冠、牆擋住）的角度
function clearYaw(target, yaw, pitch, dist) {
  for (let k = 0; k <= 16; k++) {
    const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35;
    const dir = [Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch)];
    const eye = [target[0] + dir[0] * dist, target[1] + dir[1] * dist, target[2] + dir[2] * dist];
    if (!crownBlocks(target, eye) && rayClearance(target, dir, dist, true) > dist * 0.8) return a;
  }
  return yaw;
}
function tourAngle(a, b, k) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k; }

// 每一段：名稱、長度（秒）、開始時做什麼、每一幀做什麼（回傳字幕）。字幕用「成體」「幼體」（使用者）
const TOUR = [
  { name: '牠的樣子', dur: 20, fadeIn: true, enter() { tourPlace(tour.spots.p0, tour.spots.face); tourHover(); },
    step(u, dt) {
      tourTime(21.5, 21.6, u, 20); tourHover();
      // 在四周空曠的地方，鏡頭保持距離慢慢繞一圈（使用者：不要突然靠太近）
      tour.cam = { yaw: tour.spots.face + 0.4 + Math.min(1, u / 16) * Math.PI * 2, pitch: 0.12, dist: tourEase(6, 5, smooth(Math.min(1, u / 16))), fixed: true };
      return u < 10 ? '這是我的生物：半透明的水滴形身體，\n裡面是發光的核心，和像血管一樣的菌絲'
        : '翅膀上有光點和小菌絲，後面有長長的尾巴；\n核心的光會一亮一暗地脈動';
    } },
  { name: '飛行與漂浮', dur: 26, enter() { tour.wp = 0; tour.speedMul = 1.8; tour.hoverYaw = undefined; },
    step(u, dt) {
      tourTime(21.6, 21.8, u, 26);
      // 依序飛過附近幾個晚上的場景（使用者：飛行的畫面多換幾個場景，帶到晚上的建築、廢墟）
      const W = tour.spots.flyRoute;
      if (u < 23) {
        if (tour.wp < W.length) { if (tourFly(W[tour.wp]) < 3.5) tour.wp++; } else tourFly(tour.spots.sow);
        tour.cam = { yaw: flight.heading + Math.PI + 0.5 + 0.35 * Math.sin(u * 0.25), pitch: 0.26, dist: 9.5 };   // 拉高拉遠一點：建築的輪廓襯著夜空
      } else {
        // FIXED(D50): 停下來漂浮：就在原地停下（不再轉彎飛向下一個地點），鏡頭固定在一個看得到牠、沒被樹擋住的角度
        tour.speedMul = 1; tourHover();
        if (tour.hoverYaw === undefined) tour.hoverYaw = clearYaw(flight.pos, cam.yaw, 0.26, 9.5);
        tour.cam = { yaw: tour.hoverYaw, pitch: 0.26, dist: 9.5 };
      }
      return u < 23 ? '在夜晚的廢墟之間飛行：\n拍翅的時候，光會從核心沿著菌絲傳到翅尖' : '停下來的時候，會漂浮在空中';
    } },
  { name: '散播孢子、長出真菌', dur: 15, enter() { brain.state = 'linger'; tour.speedMul = 1; },
    step(u, dt) {
      tourTime(21.75, 22.0, u, 15);
      tourHoverAt(tour.spots.sowLow); brain.state = 'linger';
      tour.cam = { yaw: flight.heading + 1.2, pitch: 0.5, dist: 6 };
      return u < 7 ? '和真菌共生：\n飛行時幫真菌散播孢子，孢子慢慢飄落到地上' : '孢子落地的地方，長出發光的真菌';
    } },
  { name: '呼喚與分光', dur: 25, enter() {
      brain.state = 'manual';
      if (!young.length) spawnStartYoung();
      young.forEach((y, k) => { const a = flight.heading + 2 + k; y.pos = [flight.pos[0] + Math.sin(a) * 9, flight.pos[1] + 1.5, flight.pos[2] + Math.cos(a) * 9]; y.goal = null; y.state = 'go'; });
      tour.called = false;
    },
    step(u, dt) {
      tourTime(22.0, 22.5, u, 25); tourHover();
      if (!tour.called && u > 1.5) { tour.called = true; playCall(corePosNow); }
      tour.cam = { yaw: flight.heading + 1.4 + u * 0.02, pitch: 0.2, dist: 6.5 };
      return u < 8 ? '成體叫一聲呼喚幼體，\n幼體回應之後飛回成體身邊'
        : '幼體依偎在成體的翅膀下，\n尾巴碰尾巴：成體把能量分給幼體';
    } },
  { name: '地底冷卻池：輻射與繁殖', dur: 30, fadeIn: true, enter() {
      lightEnergy = 0.4; poolReturn = null; jumpToPool(); poolReturn = null; tour.bred = false; tour.egg = null;
      // 一下去先拉遠：看到整個地底廠房、池水、燃料架、吊車
      tour.poolYaw0 = flight.heading + Math.PI + 0.9;
      cam.yaw = tour.poolYaw0; cam.pitch = 0.3; cam.distance = cam.actual = 16; cam.target = flight.pos.slice();
      tour.drips = [2.5, 7, 13.5, 19, 25];
    },
    step(u, dt) {
      tourTime(23.0, 24.5, u, 30); tourHover(); stamina = 1;
      if (!tour.bred && u > 11) {
        tour.bred = true; breedCooldown = 0;
        while (eggs.length + young.length >= BR.maxOffspring && young.length) young.pop();
        tryBreed();
      }
      if (tour.bred && !tour.egg && !split && eggs.length) { tour.egg = eggs[eggs.length - 1]; tour.egg.hatchAt = tour.egg.age + 6; }   // 導覽時孵快一點
      // 先拉遠看整個場景，快分裂的時候慢慢拉近（使用者）
      // 先拉遠，繞著成體轉一圈看整個地底廠房（使用者），轉完再拉近看分裂
      tour.cam = u < 10 ? { yaw: tour.poolYaw0 + smooth(u / 10) * Math.PI * 2, pitch: 0.3, dist: 16, fixed: true, quick: true }
        : { yaw: tour.poolYaw0 + Math.PI * 2 - 0.2, pitch: 0.18, dist: 5.5, fixed: true };
      // 地底的水滴聲（平常 15～35 秒才滴一次，導覽時安排幾聲，才聽得到）
      while (tour.drips.length && u >= tour.drips[0]) {
        tour.drips.shift();
        const a = Math.random() * Math.PI * 2;
        playDrip([flight.pos[0] + Math.sin(a) * (4 + Math.random() * 8), POOL.water_y + 0.2, flight.pos[2] + Math.cos(a) * (4 + Math.random() * 8)]);
      }
      return u < 11 ? '從洞口下到地底的冷卻池。這裡輻射很強：\n牠的光來自共生的真菌，真菌的能量來自輻射，所以光慢慢變亮'
        : u < 22 ? '在冷卻池邊分裂出一顆卵，黏在池壁上' : '卵孵化了，新的幼體飛出來';
    } },
  { name: '起風', dur: 13, fadeIn: true, enter() { tourPlace(tour.spots.wind, tour.spots.windHeading); tour.gust = false; },
    step(u, dt) {
      tourTime(1.0, 1.1, u, 13);
      if (!tour.gust && u > 1.5) { tour.gust = true; amb.gustAt = amb.clock; amb.gustLen = 9; amb.gustPower = 1; }
      // 戶外空曠的地方：原本在飛，起風了就停止飛行、在空中漂浮（使用者的設定）；風停了再繼續飛
      if ((amb.gustNow || 0) > 0.2 || (u > 2.5 && u < 9)) tourHover(); else tourFly(tour.spots.windEnd);
      tour.cam = { yaw: flight.heading + 1.1, pitch: 0.12, dist: 6 };
      return u < 2.5 ? '在空曠的地方飛著……' : u < 10.5 ? '起風了：停止飛行，在空中漂浮，等風過去' : '風停了，繼續飛';
    } },
  { name: '下雨', dur: 25, enter() { weather.target = 1; weather.until = 1e9; weather.rain = Math.max(weather.rain, 0.5); },
    step(u, dt) {
      tourTime(1.5, 3.0, u, 25);
      if (u < 17) {
        weather.target = 1;
        if (u < 2) tourHover();
        else if (brain.state !== 'rainHide') { if (tourFly(tour.spots.tree) < 0.9) brain.state = 'rainHide'; }
        else {                                            // 躲好了：轉身，讓鏡頭從側面看到整個水滴形
          tourHover();
          tour.input.turn = clamp1(wrapAngle(tour.spots.treeYaw + Math.PI / 2 - flight.heading) * 1.5) * 0.6;
        }
      } else {
        weather.target = 0; weather.rain = Math.max(0, weather.rain - dt * 0.35);
        if (weather.rain < 0.15) { brain.state = 'manual'; if (u > 19.5) tourFly(tour.spots.treeOut); else tourHover(); } else tourHover();
      }
      // 鏡頭在樹冠下面，從空地那一側平平地看過去（才不會被樹葉擋住）；躲好之後鏡頭在成體的正側面
      tour.cam = { yaw: tour.spots.treeYaw, pitch: 0.03, dist: brain.state === 'rainHide' ? 4.5 : 6.5, fixed: brain.state === 'rainHide' };
      return u < 17 ? '下雨了：飛到樹下躲雨，用翅膀把身體包成水滴形；\n雨水讓地上的真菌更亮' : '雨停了，張開翅膀飛出來';
    } },
  { name: '天亮：躲起來睡覺', dur: 15, enter() { brain.state = 'manual'; },
    step(u, dt) {
      tourTime(u < 4 ? 3.0 : 5.5, u < 4 ? 5.5 : 6.6, u < 4 ? u : u - 4, u < 4 ? 4 : 11);
      if (mode !== 'sleep') {
        if (tourFly(tour.spots.tree) < 0.9 && u > 4) { tour.input = null; daySleep = true; brain.state = 'hidden'; setMode('sleep'); }
      } else tour.input = { fwd: 0, turn: 0, climb: 0 };
      // 和躲雨不同的視角：從斜前方、稍微低一點往上看倒掛的成體
      tour.cam = { yaw: tour.spots.treeYaw - 0.95, pitch: -0.08, dist: 5.5 };
      return '天快亮了：白天不活動，\n飛到樹下倒掛著睡覺，翅膀包住身體';
    } },
  { name: '牠睡覺時的世界', dur: 29, enter() {
      // 鏡頭的路線：從成體身邊出發 → 樹林 → 公寓社區 → 飯店 → 轉向南邊 → 核電廠 → 飛回成體身邊
      // 每一站鏡頭會慢下來停一下，站和站之間沿著一條平順的曲線飛（使用者：鏡頭切換不太自然）
      const dir = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)];
      const eye0 = [0, 1, 2].map((i) => cam.target[i] + dir[i] * cam.actual);
      const o = tour.spots.p0, back = tour.spots.treeView();
      tour.path = [
        { at: 0, eye: eye0, look: cam.target.slice() },
        { at: 4, eye: [o[0] + 30, o[1] + 22, o[2] - 30], look: [o[0], o[1], o[2]] },
        { at: 10, eye: [55, 40, 95], look: [0, 18, 190] },
        { at: 14, eye: [22, 15, 96], look: [0, 10, 128] },
        { at: 17.5, eye: [45, 55, 40], look: [0, 15, -60] },
        { at: 21.5, eye: [25, 42, -95], look: [-10, 28, -205] },
        { at: 24.5, eye: [-35, 42, -98], look: [20, 28, -205] },
        { at: 29, eye: back.eye, look: back.look },
      ];
    },
    step(u, dt) {
      tourTime(7.0, 17.0, u, 29); tour.input = { fwd: 0, turn: 0, climb: 0 };
      const K = tour.path;
      let j = 0;
      while (j < K.length - 2 && u > K[j + 1].at) j++;
      const k = smooth(Math.max(0, Math.min(1, (u - K[j].at) / (K[j + 1].at - K[j].at))));
      const P = (key) => [K[Math.max(0, j - 1)][key], K[j][key], K[j + 1][key], K[Math.min(K.length - 1, j + 2)][key]];
      const cr = (p0, p1, p2, p3, t) => [0, 1, 2].map((i) => 0.5 * (2 * p1[i] + (p2[i] - p0[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t * t + (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t * t * t));
      tour.eye = cr(...P('eye'), k); tour.look = cr(...P('look'), k);
      return u < 7 ? '牠睡覺的時候，世界是這個樣子：\n人類離開之後，樹木長滿了廢墟'
        : u < 16 ? '北邊是人類留下的公寓社區，\n廣場上是屋頂有標語鐵架的飯店'
        : u < 26 ? '南邊是核電廠：反應爐、紅白煙囪，和罩住 4 號反應爐的拱頂。\n牠的光，就來自這些輻射'
        : '傍晚，回到牠身邊';
    } },
  { name: '傍晚醒來', dur: 10, enter() {
      // 從場景巡禮最後的位置接回來：鏡頭的角度、距離和巡禮結束時一樣，不會跳
      const d = sub(tour.eye, tour.look), L = Math.hypot(...d);
      cam.yaw = Math.atan2(d[0], d[2]); cam.pitch = Math.asin(d[1] / L); cam.distance = cam.actual = L; cam.target = tour.look.slice();
      tour.eye = null; tour.camTarget = null;
    },
    step(u, dt) {
      tourTime(17.0, 19.0, u, 10);
      if (u > 6 && mode === 'sleep') { daySleep = false; brain.state = 'manual'; setMode('hover'); }
      if (mode !== 'sleep') tourHoverAt(tour.spots.treeOut); else tour.input = { fwd: 0, turn: 0, climb: 0 };
      tour.cam = { yaw: tour.spots.treeYaw + 0.1, pitch: 0.06, dist: 6 };
      return u < 6 ? '傍晚，回到牠身邊' : '天黑了，牠醒來，繼續夜晚的生活';
    } },
  { name: '一生的結尾', dur: 34, enter() { life.noHandover = true; life.fast = false; tour.heirPlaced = false; tour.ageFrom = Math.max(life.age, LF.lifespanDays * 0.5); },
    step(u, dt) {
      tourTime(19.0, 19.5, u, 34);
      if (life.stage !== 'alive' && !tour.heirPlaced) {
        tour.heirPlaced = true;
        if (!young.length) spawnStartYoung();
        tour.cam = { yaw: tour.spots.restYaw, pitch: 0.45, dist: 6 }; cam.yaw = clearYaw(flight.pos, tour.spots.restYaw, 0.45, 6);   // 先決定鏡頭的方向，幼體才知道要停在哪一邊
        if (!life.heir || !young.includes(life.heir)) life.heir = young.reduce((a, b) => (b.age > a.age ? b : a));
        const h = life.heir, a = tour.spots.restYaw + 0.5;
        // 從鏡頭那一側、離成體 5 公尺的地方飛過來，停在成體旁邊（鏡頭看得到兩隻）
        h.pos = [flight.pos[0] + Math.sin(a) * 5, flight.pos[1] + 1.5, flight.pos[2] + Math.cos(a) * 5];
        resolveCollisions(h.pos, 0.6);
        h.state = 'come'; h.sharing = false; h.goal = null; h.sv = null; h.speed = 0.8;
        // 停在成體的側邊（從鏡頭看是並排的，不會擋在成體前面）
        const b = cam.yaw + Math.PI / 2, ground = surfaceBelow(flight.pos);
        h.tourHold = { c: [flight.pos[0], ground + 1.2, flight.pos[2]], r: 2.3, a0: b, t: 0, wait: 3, lapTime: 16 };   // 飛過來 3 秒 → 繞一圈 16 秒 → 停在側邊
      }
      if (life.stage === 'alive') {
        // 一邊變老，一邊慢慢飛進附近的廢墟裡（使用者：最後死在廢墟裡）
        life.age = Math.min(LF.lifespanDays, tourEase(tour.ageFrom, LF.lifespanDays, Math.min(1, u / 17)));
        if (tourFly(tour.spots.rest) < 1.2) tourHover();
      }
      // 倒下之後：從比較高的地方往下看，自動找沒被廢墟的牆擋住的方向
      tour.cam = life.stage === 'alive' ? { yaw: flight.heading + Math.PI + 0.6, pitch: 0.18, dist: 6.5 } : { yaw: tour.spots.restYaw, pitch: 0.45, dist: 6 };
      return life.stage === 'alive' ? (u < 8 ? '慢慢變老：光越來越暗，飛得越來越慢' : '老了以後，慢慢飛進廢墟裡')
        : life.stage === 'dying' ? '臨終：光閃了幾下，掉到地上，\n翅膀垂下，光熄滅了'
        : '地上慢慢長出真菌。\n真菌養育了牠，牠最後也回到了真菌';
    } },
];

// 找導覽要用的地點
//   空地：起點附近四周最空曠的地方（看外型、起風都在這裡，鏡頭繞一圈也不會撞到東西）
//   樹下：空地附近一棵樹幹比較高、旁邊沒有別的樹的樹，成體躲在樹冠下面靠近樹幹的地方（下雨、睡覺）
function tourSpots() {
  const ok = (p) => { const q = p.slice(); resolveCollisions(q, FL.collisionRadius); return Math.hypot(...sub(q, p)) < 0.05 && !(POOL && inHoleXZ(p[0], p[2])); };
  const crownDist = (p) => TREE_CROWNS.reduce((m, c) => Math.min(m, Math.hypot(c[0] - p[0], c[2] - p[2])), 99);
  let open = null, bs = -1;
  for (let k = 0; k < 90; k++) {
    const a = k * 2.39996, r = 8 + 32 * ((k * 0.618034) % 1);
    const p = [Math.sin(a) * r, 0, Math.cos(a) * r]; p[1] = tourGround(p[0], p[2]) + 2.8;
    if (!ok(p)) continue;
    let m = 99;
    for (let j = 0; j < 16; j++) { const b = j / 16 * Math.PI * 2; m = Math.min(m, rayClearance(p, [Math.sin(b), 0.2, Math.cos(b)], 10, true)); }
    const score = m + 0.6 * Math.min(crownDist(p), 9);
    if (score > bs) { bs = score; open = p; }
  }
  const O = open;
  const around = (ang, d, up) => { const p = [O[0] + Math.sin(ang) * d, 0, O[2] + Math.cos(ang) * d]; p[1] = tourGround(p[0], p[2]) + up; resolveCollisions(p, FL.collisionRadius); return p; };
  // 樹：樹冠夠高（成體躲在下面時，鏡頭平平地看過去不會被葉子擋住）、旁邊 7 公尺內沒有別的樹
  const trees = LANDMARKS.filter((m) => m.kind === 0).map((m) => m.look).filter((c) => {
    const g = tourGround(c[0], c[2], c[1]);
    return c[1] - g > 5 && Math.hypot(c[0] - O[0], c[2] - O[2]) < 45 && TREE_CROWNS.every((o) => o === c || Math.hypot(o[0] - c[0], o[2] - c[2]) > 7);
  }).sort((a, b) => Math.hypot(a[0] - O[0], a[2] - O[2]) - Math.hypot(b[0] - O[0], b[2] - O[2]));
  const T = trees[0] || TREE_CROWNS[0];
  const toOpen = Math.atan2(O[0] - T[0], O[2] - T[2]);
  const tree = [T[0] + Math.sin(toOpen) * 1.5, tourGround(T[0], T[2]) + 2.1, T[2] + Math.cos(toOpen) * 1.5];
  resolveCollisions(tree, FL.collisionRadius);
  const treeOut = [tree[0] + Math.sin(toOpen) * 4, tree[1] + 0.8, tree[2] + Math.cos(toOpen) * 4];
  const face = Math.atan2(T[0] - O[0], T[2] - O[2]);
  const ruins = LANDMARKS.filter((m) => m.kind === 3).map((m) => m.at).sort((a, b) => Math.hypot(a[0] - O[0], a[2] - O[2]) - Math.hypot(b[0] - O[0], b[2] - O[2]));
  const ruin = ruins.find((r) => Math.hypot(r[0] - O[0], r[2] - O[2]) > 10 && Math.hypot(r[0] - O[0], r[2] - O[2]) < 30) || around(face + 1.2, 18, 4);
  const sow = around(face + 0.6, 4, 3.2);
  // 飛行路線：從空地出發，依序飛過附近的廢墟、汽車、警告牌（每次挑最近、還沒去過的），最後回到空地旁邊
  const flyRoute = [];
  {
    // 不去離樹冠太近的地點（葉子沒有碰撞形狀，飛過去會穿過樹冠）
    let cur = O, pool = LANDMARKS.filter((m) => (m.kind === 3 || m.kind === 1 || m.kind === 2) && Math.hypot(m.at[0] - O[0], m.at[2] - O[2]) < 80 && !(POOL && inChamber(m.at))
      && TREE_CROWN_LIST.every((c) => Math.hypot(c[0] - m.at[0], c[2] - m.at[2]) > 6));
    for (let k = 0; k < 5 && pool.length; k++) {
      pool.sort((a, b) => Math.hypot(a.at[0] - cur[0], a.at[2] - cur[2]) - Math.hypot(b.at[0] - cur[0], b.at[2] - cur[2]));
      const m = pool.find((q) => Math.hypot(q.at[0] - cur[0], q.at[2] - cur[2]) > 12) || pool[0];
      pool = pool.filter((q) => q !== m);
      const at = [m.at[0], Math.max(m.at[1], tourGround(m.at[0], m.at[2]) + 3.5), m.at[2]];
      flyRoute.push(at); cur = at;
    }
  }
  // 死去的地方：廢墟裡（離樹最近的廢墟躲藏點；沒有的話用最近的廢墟）
  const ruinShelters = shelters().filter((s) => s.kind === 1).map((s) => s.at).sort((a, b) => Math.hypot(a[0] - T[0], a[2] - T[2]) - Math.hypot(b[0] - T[0], b[2] - T[2]));
  const restAt = ruinShelters.find((r) => Math.hypot(r[0] - T[0], r[2] - T[2]) < 60) || ruin;
  const rest = [restAt[0], Math.min(restAt[1], tourGround(restAt[0], restAt[2], restAt[1]) + 2.5), restAt[2]];
  resolveCollisions(rest, FL.collisionRadius);
  let restYaw = 0, rb = -1;                              // 死去時鏡頭從哪個方向看（找一個沒被牆擋住的方向）
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, c = rayClearance(rest, [Math.sin(a) * 0.85, 0.52, Math.cos(a) * 0.85], 6, true); if (c > rb) { rb = c; restYaw = a; } }
  // FIXED(D48): 起風那一段要在真正空曠的地方（使用者：停下來漂浮那一幕被樹擋住了）：
  //   找附近離每一棵樹都夠遠（9 公尺以上）的空地；風停後往也是空曠的方向飛走
  function windSpot() {
    const treeGap = (p) => Math.min(...TREE_CROWNS.map((c) => Math.hypot(c[0] - p[0], c[2] - p[2])));
    let best = null, bestGap = -1;
    for (let d = 8; d <= 34 && bestGap < 9; d += 3) for (let k = 0; k < 24; k++) {
      const p = around(face + k / 24 * Math.PI * 2, d, 3.2);
      if (POOL && inChamber(p)) continue;
      const g = treeGap(p);
      if (g > bestGap) { bestGap = g; best = p; }
    }
    let endBest = null, endGap = -1, endYaw = 0;
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, q = [best[0] + Math.sin(a) * 8, 0, best[2] + Math.cos(a) * 8];
      q[1] = tourGround(q[0], q[2]) + 3.2; resolveCollisions(q, FL.collisionRadius);
      const g = treeGap(q);
      if (g > endGap) { endGap = g; endBest = q; endYaw = a; }
    }
    return { wind: best, windEnd: endBest, windHeading: endYaw };
  }
  return {
    rest, restYaw,
    face, p0: O.slice(), flyRoute, ruin: [ruin[0], Math.max(ruin[1], tourGround(ruin[0], ruin[2]) + 3), ruin[2]],
    sow, sowLow: [sow[0], tourGround(sow[0], sow[2]) + 1.6, sow[2]],
    ...windSpot(),
    tree, treeOut, treeYaw: toOpen,
    treeView() { const yaw = toOpen - 0.25, pitch = 0.08; return { look: flight.pos.slice(), eye: [flight.pos[0] + Math.sin(yaw) * Math.cos(pitch) * 6, flight.pos[1] + Math.sin(pitch) * 6, flight.pos[2] + Math.cos(yaw) * Math.cos(pitch) * 6] }; },
  };
}

function startTour() {
  if (!soundOn()) {} else showSoundState();
  tour.spots = tourSpots();
  tour.active = true; tour.done = false; tour.i = 0; tour.u = 0; tour.camTarget = null; tour.eye = null;
  keys.clear(); split = null;
  life.stage = 'alive'; life.age = 0; life.t = 0; life.fast = false; life.scale = 1; life.heir = null; life.noHandover = true;
  weather.target = 0; weather.rain = 0; weather.next = 1e9; exhausted = false; stamina = 1; daySleep = false;
  dayClock.frozen = true;
  if (mode === 'sleep') setMode('hover');
  TOUR[0].enter();
}
function stopTour() {
  tourFade.style.opacity = '0';
  for (const y of young) y.tourHold = null;
  tour.active = false; tour.done = false; tour.input = null; tour.cam = null; tour.camTarget = null; tour.eye = null;
  life.noHandover = false;
  dayClock.frozen = false; dayClock.speed = 1;
  weather.next = weather.clock + lerp(WE.every[0], WE.every[1], Math.random());
  brain.state = 'manual'; brain.input = null; brain.idle = 0;
  tourSay('');
}
// 導覽按鈕（平板沒有鍵盤，用點的；使用者）
const tourBtn = document.getElementById('tourBtn');
if (tourBtn) tourBtn.addEventListener('click', () => { toggleTour(); tourBtn.blur(); });
function updateTourButton() {
  if (!tourBtn) return;
  const t = tour.active ? '■ 停止導覽' : tour.done ? '↻ 重看導覽' : '▶ 一鍵導覽（約 4 分鐘）';
  if (tourBtn.textContent !== t) { tourBtn.textContent = t; tourBtn.classList.toggle('on', tour.active); }
}
function toggleTour() {
  if (tour.active) { stopTour(); breedMsg = { text: '導覽停止了', until: breedClock + 2 }; return; }
  if (tour.done) { remains.length = 0; }
  for (const y of young) y.tourHold = null;
  startTour();
}
function updateTour(dt) {
  updateTourButton();
  if (!tour.active) { if (tourFade.style.opacity !== '0') tourFade.style.opacity = '0'; return; }
  const S = TOUR[tour.i];
  // 換場景（瞬間移到別的地方）的前後：這一段最後淡出成黑畫面，下一段開始時黑一下再淡入（使用者）
  {
    const next = TOUR[tour.i + 1];
    let a = 0;
    if (S.fadeIn) a = tour.u < FADE_HOLD ? 1 : Math.max(0, 1 - (tour.u - FADE_HOLD) / FADE_IN);
    if (next && next.fadeIn) a = Math.max(a, Math.max(0, 1 - (S.dur - tour.u) / FADE_OUT));
    tourFade.style.opacity = a.toFixed(3);
  }
  // FIXED(D41): 呼喚幼體的那一段不要有風聲（使用者：有風聲會聽不到）；其他段有一點風聲沒關係
  // 其他段的風是平常那樣偶爾吹一陣；呼喚那一段開始前 15 秒起就不排新的風，正在吹的讓它自然吹完
  const nextIsCall = TOUR[tour.i + 1] && TOUR[tour.i + 1].name === '呼喚與分光' && S.dur - tour.u < 15;
  if (S.name === '呼喚與分光' || nextIsCall) {
    if (amb.clock < amb.gustAt) amb.gustAt = Math.max(amb.gustAt, amb.clock + 30);
    else if (S.name === '呼喚與分光' && amb.clock < amb.gustAt + amb.gustLen) amb.gustPower = Math.max(0, amb.gustPower - dt * 0.6);   // 萬一還在吹：很快地小下去
  }
  tour.u += dt;
  tourSay(S.step(tour.u, dt));
  if (tour.cam && !tour.cam.snap && !tour.cam.fixed) {     // 看成體的時候：避開擋住視線的樹冠和牆（每半秒重新找一次）
    tour.yawAt = (tour.yawAt || 0) - dt;
    if (tour.yawAt <= 0 || tour.yawWant === undefined) { tour.yawAt = 0.5; tour.yawWant = clearYaw(flight.pos, tour.cam.yaw, tour.cam.pitch, tour.cam.dist); tour.yawBase = tour.cam.yaw; }
    tour.cam.yaw = tour.yawWant + (tour.cam.yaw - tour.yawBase);
  }
  if (tour.cam) {                                         // 鏡頭慢慢轉到這一段要的角度
    const k = tour.cam.snap ? ease(3, dt) : tour.cam.quick ? ease(8, dt) : ease(1.2, dt);
    cam.yaw = tourAngle(cam.yaw, tour.cam.yaw, k);
    cam.pitch += (tour.cam.pitch - cam.pitch) * k;
    cam.distance += (tour.cam.dist - cam.distance) * k;
  }
  if (tour.u >= S.dur) {
    if (tour.i + 1 < TOUR.length) { tour.i++; tour.u = 0; TOUR[tour.i].enter(); }
    else { tour.active = false; tour.done = true; tour.input = null; dayClock.speed = 1; }   // 停在最後的畫面（倒下、長出真菌），字幕留著
  }
}

// ---------------------------------------------------------------------
//  晝夜：太陽東升西落，夜裡月亮和星星；牠白天睡覺、晚上活動
// ---------------------------------------------------------------------
const DN = CONFIG.dayNight;
// phase：一天裡的位置，0 = 半夜 12 點、0.25 = 早上 6 點日出、0.5 = 中午、0.75 = 傍晚 6 點日落
const dayClock = { phase: DN.startHour / 24, speed: 1, frozen: false };
let daySleep = false;              // 是不是因為天亮才睡的（天黑會自己醒來）
const sunHeight = (phase) => Math.sin((phase - 0.25) * Math.PI * 2);
const isDaytime = () => sunHeight(dayClock.phase) > 0;

function updateDayNight(dt) {
  const wasDay = isDaytime();
  if (!dayClock.frozen) dayClock.phase = (dayClock.phase + dt * dayClock.speed / DN.dayLength) % 1;
  const nowDay = isDaytime();
  if (!wasDay && nowDay) {                 // 天亮了：回去睡覺（正在飛去躲藏點的話，讓牠飛到再睡）
    daySleep = true;
    if (mode !== 'sleep' && brain.state !== 'seek') { keys.clear(); setMode('sleep'); }
  }
  if (wasDay && !nowDay && daySleep) {     // 天黑了：醒來活動（累倒時還是要睡夠才會醒）
    daySleep = false;
    if (mode === 'sleep' && !(exhausted && stamina < CONFIG.stamina.wakeAt)) { exhausted = false; setMode('hover'); }
  }
}

// 這個時間的天空和光線
function skyState(phase) {
  const E = CONFIG.environment;
  const a = (phase - 0.25) * Math.PI * 2;
  const h = Math.sin(a);
  const sunDir = norm([Math.cos(a) * 0.9, h, 0.35]);
  const moonDir = norm([-sunDir[0], Math.max(-sunDir[1], -0.2) + 0.35, -0.3]);
  const day = smooth(Math.max(0, Math.min(1, (h + 0.05) / 0.35)));
  const twi = Math.exp(-Math.pow(h / 0.16, 2));
  const mix3 = (x, y, t) => [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
  const add3 = (x, y, k) => [x[0] + y[0] * k, x[1] + y[1] * k, x[2] + y[2] * k];
  // 主要的光：白天是太陽，夜裡是月亮；日出日落時光很弱、偏橘
  // 太陽在地平線上時用太陽、下面時用月亮；兩個在地平線附近都淡到 0，交接時才不會突然跳一下
  const sunW = smooth(Math.max(0, Math.min(1, h / 0.25)));
  const moonW = smooth(Math.max(0, Math.min(1, -h / 0.2)));
  const lightDir = h > 0 ? sunDir : moonDir;
  let lightColor = h > 0 ? DN.sunColor.map((x) => x * sunW) : E.moonColor.map((x) => x * moonW * DN.moonStrength);
  lightColor = add3(lightColor, DN.duskHorizon, twi * 0.2);
  let horizon = mix3(E.fogColor, DN.dayHorizon, day);
  horizon = mix3(horizon, DN.duskHorizon, twi * 0.75);
  let top = mix3(DN.nightTop, DN.dayTop, day);
  top = mix3(top, DN.duskTop, twi * 0.5);
  // 下雨：天色變灰變暗、陽光（月光）變弱
  const r = weather.rain;
  if (r > 0) {
    const grey = [0.33, 0.35, 0.38].map((x) => x * lerp(0.08, 1, day));
    top = mix3(top, grey.map((x) => x * 0.85), r * 0.85);
    horizon = mix3(horizon, grey, r * 0.8);
    lightColor = lightColor.map((x) => x * (1 - 0.7 * r));
  }
  return {
    rain: r,
    sunDir, moonDir, day, twi, lightDir, lightColor, top, horizon,
    fogColor: horizon,
    skyAmb: mix3(E.skyAmbient, DN.daySkyAmbient, day).map((x) => x * (1 - 0.3 * r)),
    groundAmb: mix3(E.groundAmbient, DN.dayGroundAmbient, day),
  };
}

// 面板上顯示的時間
function clockText() {
  const hours = dayClock.phase * 24;
  const hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60);
  const name = hours < 5 ? '深夜' : hours < 7 ? '黎明' : hours < 17 ? '白天' : hours < 19 ? '黃昏' : '夜晚';
  return `${name} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}${dayClock.speed > 1 ? ' ▸▸' : ''}`;
}

// ---------------------------------------------------------------------
//  體力：飛行會消耗，漂浮慢慢恢復，睡覺恢復最快；累倒會自己睡著，睡飽會自己醒來
// ---------------------------------------------------------------------
// 累的程度換成 0～1：1 = 還有精神，0 = 累到極點（體力低於 tiredBelow 才開始往下降）
function staminaVigor() {
  return smooth(Math.max(0, Math.min(1, stamina / CONFIG.stamina.tiredBelow)));
}

function updateStamina(dt) {
  const ST = CONFIG.stamina;
  if (life.stage !== 'alive') return;
  if (mode === 'sleep') {
    if (sleepBlend > 0.95) stamina += ST.sleepRecover * dt;      // 真的睡著了才開始恢復
  } else if (flight.moving) {
    stamina -= ST.flyDrain * dt * (isDaytime() ? DN.dayDrainMul : 1) * (1 + oldness());   // 白天硬要飛，很耗體力；老了也比較容易累
  } else if (mode === 'fly') {
    stamina -= ST.flyIdleDrain * dt * (isDaytime() ? DN.dayDrainMul : 1);
  } else {
    stamina += ST.hoverRecover * dt * (isDaytime() ? 0 : 1);             // 白天漂浮也休息不到
  }
  stamina = Math.max(0, Math.min(1, stamina));

  if (stamina <= 0 && mode !== 'sleep') {                       // 累倒了：自己睡著
    exhausted = true;
    keys.clear();
    setMode('sleep');
  }
  if (exhausted && mode === 'sleep' && stamina >= 1) {          // 累倒的那一次，睡飽了會自己醒來
    exhausted = false;
    if (daySleep) return;                                         // 但如果是白天，就繼續睡到天黑
    setMode('hover');
  }
}

// ---------------------------------------------------------------------
//  動畫：算出每根骨骼這一幀的姿勢
// ---------------------------------------------------------------------
let phase = 0;
let breathePhase = 0;
let tendrilPhase = 0;
let shareCalm = 0;                 // 分光時翅膀拍得輕一點（0 → 1）
const wingFold = { r: 0, l: 0 };   // 兩邊翅膀現在往後收了幾度（弧度）

// 翅膀收到 angle（弧度）時，翅膀會不會碰到東西：從翅根往翅尖、前緣中段、後緣中段各射一條線
// （座標是翅膀自己的座標，數值來自 Rust 產生的鳥翅外形：翅尖大約在 x = 展長、z = -0.9）
function wingIsClear(root, side, angle) {
  const span = DATA.params.wing_span, pv = DATA.bones[boneIndex.wing_r].pivot;
  const M = Mat.chain(root, Mat.translate(side * pv[0], pv[1], pv[2]), Mat.rotY(side * angle));
  const o = Mat.apply(M, [side * 0.4, 0, -0.3]);
  for (const local of [[side * span, 0, -0.9], [side * span * 0.7, 0, -0.05], [side * span * 0.7, 0, -1.1]]) {
    const q = Mat.apply(M, local);
    const d = sub(q, o), len = Math.hypot(d[0], d[1], d[2]);
    const want = len + CONFIG.wingFold.margin;
    if (rayClearance(o, [d[0] / len, d[1] / len, d[2] / len], want) < want - 1e-3) return false;
  }
  return true;
}

const WF0 = CONFIG.wingFold;
let bodyOnGround = false;
const deadWing = { r: -18, l: -18, set: false };   // 死去時兩片翅膀各自垂下的角度（碰到地面就抬高一點）
let deadDrop = 0;                  // 死去時，畫面上的身體比飛行的位置低多少（鏡頭要跟著身體往下）
function animate(t, dt) {
  // 在空中移動時一定是飛行姿態；停下來後回到選擇的模式
  const SL = CONFIG.sleep;
  const target = mode !== 'sleep' && (mode === 'fly' || flight.moving) ? 1 : 0;
  flyBlend += Math.sign(target - flyBlend) * Math.min(Math.abs(target - flyBlend), dt * CONFIG.modeBlendSpeed);
  const k = smooth(flyBlend);
  const sTarget = mode === 'sleep' ? 1 : 0;
  sleepBlend += Math.sign(sTarget - sleepBlend) * Math.min(Math.abs(sTarget - sleepBlend), dt * SL.blendSpeed);
  const sk = smooth(sleepBlend);
  const H = CONFIG.hover, F = CONFIG.fly;
  const p = {};
  for (const key of Object.keys(H)) p[key] = lerp(lerp(H[key], F[key], k), SL[key], sk);
  const speedFrac = Math.max(0, flight.speed) / FL.maxSpeed;
  p.flapFreq *= 1 + 0.25 * speedFrac;          // 飛快一點時拍得稍微快一些
  // 死去：0 = 還活著 → 1 = 躺在地上不動（開始往下掉之後慢慢變成這樣）
  const dead = life.stage === 'passing' ? 1 : life.stage === 'dying' ? smooth(Math.max(0, Math.min(1, (life.t - LF.fallAt) / 2.5))) : 0;
  p.flapAmp *= 1 - dead; p.bob *= 1 - dead;
  // 躲雨：用翅膀把身體包起來（包法和睡覺一樣，但身體不倒掛），包好時翅膀不拍動
  const wrapTarget = brain.state === 'rainHide' && life.stage === 'alive' && sk < 0.5 ? 1 : 0;
  rainWrap += Math.sign(wrapTarget - rainWrap) * Math.min(Math.abs(wrapTarget - rainWrap), dt * WF0.rainWrapSpeed);
  const wrap = smooth(rainWrap);
  p.flapAmp *= 1 - wrap;
  // 累了：拍翅變慢、變小，核心的脈動變弱變暗（睡著時不受影響，改成看恢復了多少）
  const vigor = staminaVigor();
  const tired = (1 - vigor) * (1 - sk);
  p.flapFreq *= 1 - 0.35 * tired;
  p.flapAmp *= 1 - 0.3 * tired;
  p.pulseAmp *= 1 - 0.65 * tired;
  p.pulseBase *= 1 - 0.4 * tired;
  p.bob *= 1 + 1.2 * tired;                     // 飛得搖搖晃晃
  p.pulseAmp *= lerp(1, 0.6 + 0.4 * stamina, sk);  // 睡著時，越睡越飽，光也慢慢回來

  // 用累加相位，切換頻率時翅膀才不會突然跳動
  phase += 2 * Math.PI * p.flapFreq * dt;
  const s = Math.sin(phase), c = Math.cos(phase);

  const flapDeg = DATA.params.wing_rest_angle_deg + p.flapAmp * s;
  const flapVel = p.flapAmp * c * p.flapFreq * 2 * Math.PI;   // 度/秒

  // 核心亮度：飛行時在每次下拍到底（sin = -1）時最亮；漂浮時緩慢呼吸
  // 脈動相位：每 flapsPerPulse 次拍翅一次，並對齊在某一次下拍到底（sin = -1）
  const N = CONFIG.flapsPerPulse;
  const pulsePhase = (phase - 1.5 * Math.PI) / N + 1.5 * Math.PI;
  const flapPulse = Math.pow(0.5 - 0.5 * Math.sin(pulsePhase), CONFIG.pulseSharpness);
  const breatheSpeed = lerp(CONFIG.breatheSpeed, SL.breatheSpeed, sk);
  breathePhase += breatheSpeed * dt;            // 累加相位：改變速度時不會跳動
  const breathe = 0.5 + 0.5 * Math.sin(breathePhase);
  const wave = lerp(breathe, flapPulse, k);
  let coreI = p.pulseBase + p.pulseAmp * wave;
  coreI += callGlow * 0.6 * (1 - sk);                    // 叫的時候核心亮一下
  const shareFlick = shareFx.adultFlick * (1 - sk);     // 分光：成體核心快速閃動
  coreI += shareFlick;
  if (split) {                                          // 分裂中：核心快速閃動、越來越亮
    const g = smooth(Math.min(1, split.t / 1.2)) * (1 - smooth(Math.max(0, (split.t - BR.splitTime * 0.7) / (BR.splitTime * 0.3))));
    coreI += g * (0.5 + 0.5 * Math.sin(t * 11));
  }

  const bob = -p.bob * Math.sin(phase - 0.6) + 0.06 * Math.sin(t * 0.7);
  const noseDownAwake = -p.pitchDeg + 2.5 * s * k + 8 * speedFrac - 14 * (flight.vy / FL.climbSpeed);
  const noseDown = lerp(lerp(noseDownAwake + 10 * tired, 90, sk), 6, dead);   // 累的時候頭垂下來一點  // 睡覺：翻成頭朝下、尾巴朝上  // 死去：平躺
  const bank = lerp(-FL.bankDeg * (flight.turn / FL.turnRate) * (1 - sk), 22, dead);                       // 死去：微微側躺
  const swing = (3 * Math.sin(t * 0.5) * (1 - sk) + 2.5 * Math.sin(t * 0.33) * sk) * (1 - dead);   // 睡著時飄在空中輕輕晃
  // 死去：身體真的躺到地上（飛行時至少離地 groundClearance，這裡只在畫面上把身體往下放）
  // 只在快到地面的那一段才把身體放下來（從高處掉下來時，身體跟著實際的位置往下掉，不會瞬間移到地上）
  deadDrop = dead * Math.min(Math.max(0, belowDistance(flight.pos) - 0.42), CONFIG.flight.groundClearance - 0.42 + 0.3);
  // 身體真的碰到地面了嗎：已經躺平、看得到的身體離地面不到 0.5 公尺、不再往下掉（真菌要等到這時候才開始長）
  bodyOnGround = dead > 0.97 && belowDistance(flight.pos) - deadDrop < 0.5 && Math.abs(flight.vy) < 0.15;
  const anchor = [flight.pos[0], flight.pos[1] + bob - deadDrop, flight.pos[2]];
  const anchorYaw = flight.heading + deg(4) * Math.sin(t * 0.37) * (1 - sk);
  const root = Mat.chain(
    Mat.translate(...anchor),
    Mat.rotY(anchorYaw),
    Mat.rotX(deg(noseDown)),
    Mat.rotZ(deg(bank + swing)),
  );

  const feather = deg(-CONFIG.featherDeg * c * k);
  const coreScale = 1 + 0.07 * (coreI - p.pulseBase);

  // FIXED(D06): 翅膀碰到牆會自動往後收。從 0° 開始一個角度一個角度試，
  // 檢查「翅膀收到這個角度時，整片翅膀實際的位置」有沒有碰到東西，選第一個不會碰到的角度
  const WF = CONFIG.wingFold;
  for (const [side, key] of [[1, 'r'], [-1, 'l']]) {
    let target = 0;
    if (COL && sk < 0.5 && dead < 0.5) {         // 睡覺時翅膀包著身體，不用算；死去時翅膀攤開垂在地上
      target = deg(WF.maxDeg);                   // 全部角度都會碰到時，就收到最底
      for (let a = 0; a < WF.maxDeg + 0.1; a += WF.stepDeg) {
        if (wingIsClear(root, side, deg(a))) { target = deg(a); break; }
      }
    }
    // 起風時：翅膀往身體兩側收一點（風越大收越多），風停了再慢慢張開
    if (sk < 0.5) target = Math.max(target, deg(WF.windDeg) * clamp01((amb.gustNow || 0) / 0.6));
    if (dead > 0) target *= 1 - dead;
    if (target > wingFold[key] && COL && sk < 0.5 && dead < 0.5 && !wingIsClear(root, side, wingFold[key])) {
      wingFold[key] = target;                    // 現在的角度已經碰到東西了：立刻收好，不慢慢收
    } else {
      const rate = target > wingFold[key] ? WF.foldSpeed : WF.openSpeed;
      wingFold[key] += (target - wingFold[key]) * ease(rate, dt);
    }
  }
  // 分光時翅膀拍得輕一點：幼體依偎在翅膀下面，像被護著
  shareCalm += ((shareFx.y ? 1 : 0) - shareCalm) * ease(2, dt);
  const calm = 1 - 0.65 * shareCalm;
  // 死去：翅膀垂下來，攤在地上（往下 18 度；再垂一點會插進土裡）
  // FIXED(D51): 垂下的翅膀不能插進地板（使用者：去世時翅膀跑到地板裡面，應該要在地板上）。
  //   牠側躺著，低的那一邊翅膀容易插進地面、或碰到地上的瓦礫：檢查翅膀的三個點（翅尖、前緣、後緣），
  //   哪一點低於正下方的地面，就把那片翅膀往上抬（每次 2 度），直到整片都在地面上；角度慢慢變，不會跳
  if (dead > 0) {
    const span = DATA.params.wing_span;
    for (const [side, key] of [[1, 'r'], [-1, 'l']]) {
      const pv = DATA.bones[boneIndex.wing_r].pivot;
      let a = -18;
      for (; a < 40; a += 2) {
        const M = Mat.chain(root, Mat.translate(side * pv[0], pv[1], pv[2]), Mat.rotY(side * wingFold[key]), Mat.rotZ(deg(side * a)));
        let ok = true;
        for (const lp of [[side * span, 0, -0.9], [side * span * 0.7, 0, -0.05], [side * span * 0.7, 0, -1.1], [side * span * 0.85, 0, -1.4]]) {
          const q = Mat.apply(M, lp);
          if (q[1] < surfaceBelow([q[0], anchor[1] + 0.6, q[2]]) + 0.06) { ok = false; break; }
        }
        if (ok) break;
      }
      deadWing[key] += (a - deadWing[key]) * (deadWing.set ? ease(6, dt) : 1);
    }
    deadWing.set = true;
  } else { deadWing.r = -18; deadWing.l = -18; deadWing.set = false; }
  const flapR = lerp(flapDeg * calm * (1 - WF.flapReduce * wingFold.r / deg(WF.maxDeg)), deadWing.r, dead);
  const flapL = lerp(flapDeg * calm * (1 - WF.flapReduce * wingFold.l / deg(WF.maxDeg)), deadWing.l, dead);
  const local = {
    root: root,
    core: Mat.mul(Mat.translate(...DATA.bones[boneIndex.core].pivot), Mat.scale(coreScale)),
    // 翅根 → 往後收（rotY）→ 上下拍動（rotZ）→ 扭轉（rotX）。右翼正角度往後，左翼負角度往後
    wing_r: Mat.chain(Mat.translate(...DATA.bones[boneIndex.wing_r].pivot), Mat.rotY(wingFold.r), Mat.rotZ(deg(flapR)), Mat.rotX(feather)),
    wing_l: Mat.chain(Mat.translate(...DATA.bones[boneIndex.wing_l].pivot), Mat.rotY(-wingFold.l), Mat.rotZ(deg(-flapL)), Mat.rotX(feather)),
  };

  // 尾巴觸手：飛行時被氣流拉直、波動快一點；睡著時幾乎不動、垂下來
  const TD = CONFIG.tendrils;
  tendrilPhase += TD.waveSpeed * (1 + 0.6 * k) * (1 - 0.75 * sk) * dt;
  const tendril = [
    tendrilPhase,
    TD.waveAmp * (1 - 0.6 * sk) * (1 - dead),
    -TD.turnLag * (flight.turn / FL.turnRate) * (1 - sk),
    lerp(lerp(lerp(TD.droop, TD.droop * 0.3, k), TD.droop * 1.4, sk), TD.droop * 1.8, dead),   // 死去：尾巴垂下來
  ];

  const world = [];
  DATA.bones.forEach((b, i) => {
    const l = local[b.name] || Mat.translate(...b.pivot);
    world[i] = b.parent < 0 ? l : Mat.mul(world[b.parent], l);
  });

  const out = {
    world,
    coreI,
    wave,
    sway: (CONFIG.tailSway * (1 + k) * Math.sin(t * 1.3 + 0.4) - 0.12 * (flight.turn / FL.turnRate)) * (1 - sk),
    lift: 0.05 * k * Math.sin(phase + 1.0),
    breath: lerp(0.012 * Math.sin(t * 1.1), 0.02 * Math.sin(breathePhase), sk) * (1 - dead),
    bend: -CONFIG.wingBend * flapVel,
    phase, pulsePhase, pulseFreq: p.flapFreq / N, fly: k, pulseBase: p.pulseBase, pulseAmp: p.pulseAmp, wave,
    sleep: sk, wrap, breathePhase, breatheSpeed, glowScale: lerp(1, SL.glow, sk) * (1 - 0.5 * tired), tendril, tired, shareFlick,
    eyeGlow: CONFIG.eyeSpots.glow * lerp(1, CONFIG.eyeSpots.sleepGlow, sk),
    anchor, anchorYaw,                                  // 幼體借用這一幀的動作時，用來換算位置
  };
  // 把醒著的動作錄下來（最近 2 秒）：成體睡著時，幼體還是醒著，就重複播放這段動作（繼續拍翅膀飛）
  if (sk < 0.02 && !shareFx.y) { awakeTape.push(out); if (awakeTape.length > 120) awakeTape.shift(); }
  return out;
}

// ---------------------------------------------------------------------
//  孢子：從菌絲上隨機釋放，慢慢飄落、淡出
// ---------------------------------------------------------------------
const hyphaPts = DATA.parts.find((p) => p.name === 'hyphae').mesh.positions;
const spores = [];

// 觸手末端孢子囊現在的位置：和著色器 tendrilWave 用同一個公式，孢子才會從看得到的孢子囊灑出來
const TIPS = DATA.tendril_tips || [];
const BULB_T = 0.93;
// 尾巴根部（身體自己的座標；從 Rust 產生的觸手網格量出來的）和捲曲的公式（跟著色器 curlTail 一樣）
const TAIL_ROOT = [0, 0.0753, -0.97];
const TAIL_LEN = 0.73;
function curlLocal(p, curl) {
  const o = sub(p, TAIL_ROOT), d0 = Math.max(-o[2], 0), resid = [o[0], o[1], 0], d = d0 * curl[3];
  const k = curl[0] / (curl[2] * curl[3]), dx = Math.cos(curl[1]), dy = Math.sin(curl[1]);
  const bent = Math.abs(k) < 1e-3 ? [0, 0, -d] : [dx * (1 - Math.cos(k * d)) / k, dy * (1 - Math.cos(k * d)) / k, -Math.sin(k * d) / k];
  return [TAIL_ROOT[0] + bent[0] + resid[0], TAIL_ROOT[1] + bent[1] + resid[1], TAIL_ROOT[2] + bent[2] + resid[2]];
}
// 要讓尾巴末端捲到某一點（身體座標）：算出要彎幾度、往哪個方向彎
function curlToward(q, amount) {
  const o = sub(q, TAIL_ROOT), a = Math.hypot(o[0], o[1]), b = -o[2], dist = Math.hypot(a, b);
  const th = Math.min(3.0, 2 * Math.atan2(a, b));                     // 弦的方向 = 彎了一半的角度
  // 這樣彎的時候，末端離根部多遠（弦長）；不夠的話整條伸長一點（最多 1.8 倍）
  const chord = th < 1e-3 ? TAIL_LEN * 0.93 : 2 * TAIL_LEN * 0.93 * Math.sin(th / 2) / th;
  const ext = Math.min(1.8, Math.max(1, dist / chord));
  return [th * amount, Math.atan2(o[1], o[0]), TAIL_LEN, lerp(1, ext, amount)];
}
const toLocalPoint = (M, P) => toLocalDir(M, [P[0] - M[12], P[1] - M[13], P[2] - M[14]]);
function tendrilWorld(i, pose) {
  const [ph, amp, lag, droop] = pose.tendril;
  const w = ph - BULB_T * 3 + i * 1.7;
  const a = amp * BULB_T * BULB_T;
  const local = [
    TIPS[i][0] + pose.sway + Math.sin(w) * a + lag * BULB_T * BULB_T,
    TIPS[i][1] + pose.lift + Math.cos(w * 0.8 + i) * a * 0.6,
    TIPS[i][2],
  ];
  if (pose.curl && pose.curl[3] > 0 && (pose.curl[0] !== 0 || pose.curl[3] !== 1)) { const c = curlLocal(local, pose.curl); local[0] = c[0]; local[1] = c[1]; local[2] = c[2]; }
  if (pose.reach) { const k = BULB_T * BULB_T * (3 - 2 * BULB_T); for (let j = 0; j < 3; j++) local[j] += pose.reach[j] * k; }
  const p = Mat.apply(pose.world[0], local);
  p[1] -= droop * BULB_T * BULB_T;
  return p;
}

function randInSphere() {
  for (;;) {
    const v = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1];
    if (dot(v, v) <= 1) return v;
  }
}

// 孢子碰撞用的分格表：把碰撞方塊依照 x、z 位置放進 8×8 的格子，孢子只要檢查自己那一格
const SPORE_CELL = 8;
const sporeGrid = new Map();
if (COL) {
  for (const b of COL.boxes) {
    const x0 = Math.floor((b.c[0] - b.r) / SPORE_CELL), x1 = Math.floor((b.c[0] + b.r) / SPORE_CELL);
    const z0 = Math.floor((b.c[2] - b.r) / SPORE_CELL), z1 = Math.floor((b.c[2] + b.r) / SPORE_CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const key = i + ',' + j;
      if (!sporeGrid.has(key)) sporeGrid.set(key, []);
      sporeGrid.get(key).push(b);
    }
  }
}

// 孢子如果跑進某個方塊裡，就把它推到最近的表面上（屋頂、樓板的頂面，或牆面），回傳有沒有碰到
function pushSporeOut(p) {
  const list = sporeGrid.get(Math.floor(p[0] / SPORE_CELL) + ',' + Math.floor(p[2] / SPORE_CELL));
  if (!list) return false;
  for (const b of list) {
    const d = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]];
    if (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] > b.r * b.r) continue;
    const local = b.ax.map((a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]);
    if (local.some((v, k) => Math.abs(v) > b.h[k])) continue;
    // 在方塊裡面：從最淺的那一面推出去
    let best = 0, bestPen = Infinity;
    for (let k = 0; k < 3; k++) {
      const pen = b.h[k] - Math.abs(local[k]);
      if (pen < bestPen) { bestPen = pen; best = k; }
    }
    const sgn = Math.sign(local[best]) || 1;
    for (let a = 0; a < 3; a++) p[a] += b.ax[best][a] * sgn * (bestPen + 0.005);
    return b.ax[best].map((x) => x * sgn);                      // 回傳落在哪一面（朝外的方向），真菌會貼著這一面長
  }
  return null;
}

function updateSpores(t, dt, pose) {
  const rate = lerp(SP.hoverRate, SP.flyRate, pose.fly) * (0.3 + 1.4 * pose.wave) * (1 - pose.sleep) * (1 - 0.6 * (pose.tired || 0))
    // 自己探索時停下來看一個地方，會刻意在那裡撒孢子（幫真菌「播種」）
    * (brain.state === 'linger' ? CONFIG.autonomy.sowBoost : 1);
  let toSpawn = rate * dt;
  const rootM = pose.world[0];
  const back = [-Math.sin(flight.heading), 0, -Math.cos(flight.heading)];
  while ((toSpawn >= 1 || Math.random() < toSpawn) && spores.length < SP.max) {
    toSpawn -= 1;
    let pos;
    if (TIPS.length && Math.random() < CONFIG.tendrils.sporeShare) {   // 從觸手末端的孢子囊灑出來
      pos = tendrilWorld(Math.floor(Math.random() * TIPS.length), pose);
    } else {                                                           // 從身體裡的菌絲飄出來
      const i = Math.floor(Math.random() * (hyphaPts.length / 3));
      pos = Mat.apply(rootM, [hyphaPts[i * 3], hyphaPts[i * 3 + 1], hyphaPts[i * 3 + 2]]);
    }
    const r = randInSphere();
    spores.push({
      p: pos,
      v: [
        flight.vel[0] * 0.4 + back[0] * 0.15 + r[0] * 0.1,
        flight.vel[1] * 0.4 - 0.06 + r[1] * 0.06,
        flight.vel[2] * 0.4 + back[2] * 0.15 + r[2] * 0.1,
      ],
      age: 0,
      life: lerp(SP.life[0], SP.life[1], Math.random()),
      seed: Math.random(),
    });
  }

  const damp = Math.exp(-SP.drag * dt);
  for (let n = spores.length - 1; n >= 0; n--) {
    const sp = spores[n];
    sp.age += dt;
    if (sp.age >= sp.life) { spores.splice(n, 1); continue; }
    if (sp.landed) continue;                                      // 已經停住的孢子不再移動，只會慢慢熄滅
    sp.v[1] -= SP.gravity * dt;
    sp.v[0] += Math.sin(t * 0.7 + sp.seed * 30) * 0.05 * dt;   // 微弱的氣流
    sp.v[2] += Math.cos(t * 0.6 + sp.seed * 17) * 0.05 * dt;
    for (let a = 0; a < 3; a++) { sp.v[a] *= damp; sp.p[a] += sp.v[a] * dt; }
    // FIXED(D07): 除了地面，也會停在屋頂、樓板、牆面上（用分格表只檢查附近的方塊）
    const g = groundHeightAt(sp.p[0], sp.p[2], sp.p[1]);
    let land = sp.p[1] <= g ? [0, 1, 0] : null;
    if (land) sp.p[1] = g;
    else land = pushSporeOut(sp.p);
    if (land) {                                                   // 落地後停住、慢慢熄滅
      sp.v = [0, 0, 0];
      sp.landed = true;
      sp.life = Math.min(sp.life, sp.age + 2.5);
      if (Math.random() < CONFIG.fungus.chance) seedFungus(sp.p, land);   // 有些會長成真菌
    }
  }

  for (let n = 0; n < spores.length; n++) {
    const sp = spores[n], o = n * 5;
    sporeCpu[o] = sp.p[0]; sporeCpu[o + 1] = sp.p[1]; sporeCpu[o + 2] = sp.p[2];
    sporeCpu[o + 3] = sp.age / sp.life;
    sporeCpu[o + 4] = sp.seed;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, sporeBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, sporeCpu, 0, spores.length * 5);
}

// ---------------------------------------------------------------------
//  真菌：孢子落地的地方慢慢長出發光的菌斑；同一個地方落越多孢子，那一片就長越大
// ---------------------------------------------------------------------
const FG = CONFIG.fungus;
const fungi = [];
function seedFungus(p, n) {
  if (inPoolXZ(p[0], p[2]) && p[1] < POOL.water_y + 0.05) return;     // 掉進水裡的孢子長不出真菌
  for (const f of fungi) {
    const d = Math.hypot(f.p[0] - p[0], f.p[1] - p[1], f.p[2] - p[2]);
    // 輻射越強，多落一顆孢子長得越多
    if (d < FG.mergeDist && dot(f.n, n) > 0.8) { f.target = Math.min(FG.maxSize, f.target + FG.growPerSpore * lerp(RAD.fungusGrowth[0], RAD.fungusGrowth[1], Math.min(1, f.rad || 0)) * (1 + 0.5 * weather.rain)); return; }
  }
  if (fungi.length >= FG.max) return;
  const rad = radiationAt(p);
  fungi.push({ p: p.slice(), n: n.slice(), size: 0, target: lerp(FG.startSize[0], FG.startSize[1], Math.random()), seed: Math.random(), rad,
               bright: lerp(RAD.fungusGlow[0], RAD.fungusGlow[1], Math.min(1, rad)) });
}
const FUNGUS_FLOATS = 9;
const fungusCpu = new Float32Array(FG.max * FUNGUS_FLOATS);
const fungusBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, fungusBuf);
gl.bufferData(gl.ARRAY_BUFFER, fungusCpu.byteLength, gl.DYNAMIC_DRAW);
const fungusVao = gl.createVertexArray();
gl.bindVertexArray(fungusVao);
{
  const corner = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corner);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, fungusBuf);
  const stride = FUNGUS_FLOATS * 4;
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 0);    // 位置
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 12);   // 朝向
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 24);   // 大小、種子、亮度
  for (const a of [1, 2, 3]) gl.vertexAttribDivisor(a, 1);
}
gl.bindVertexArray(null);

function updateFungi(dt) {
  for (let k = 0; k < fungi.length; k++) {
    const f = fungi[k];
    // 輻射越強長得越快；下雨時也長得比較好
    const grow = FG.growSpeed * lerp(RAD.fungusGrowth[0], RAD.fungusGrowth[1], Math.min(1, f.rad || 0)) * (1 + 0.5 * weather.rain)
      * (tour.active ? 6 : 1);                             // 導覽時間很短：真菌長快一點，才看得到
    f.size += (f.target - f.size) * (1 - Math.exp(-grow * dt));
    const o = k * FUNGUS_FLOATS;
    fungusCpu[o] = f.p[0]; fungusCpu[o + 1] = f.p[1]; fungusCpu[o + 2] = f.p[2];
    fungusCpu[o + 3] = f.n[0]; fungusCpu[o + 4] = f.n[1]; fungusCpu[o + 5] = f.n[2];
    fungusCpu[o + 6] = f.size; fungusCpu[o + 7] = f.seed; fungusCpu[o + 8] = f.bright || 1;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, fungusBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, fungusCpu, 0, fungi.length * FUNGUS_FLOATS);
}

// ---------------------------------------------------------------------
//  鏡頭：平移跟著生物，角度固定（只有拖曳滑鼠才會旋轉）
// ---------------------------------------------------------------------
// 射線碰撞：從 o 往 dir 方向射一條線，看最近在多遠的地方會碰到牆、柱子、煙囪、冷卻塔或地面。
// 回傳最多可以伸多遠（不會超過 want）。鏡頭（D04）和翅膀收合（D06）都用這個。
const CAM_MARGIN = 0.3;     // 鏡頭和牆之間至少留這麼多空間
const CAM_MIN = 0.15;       // 鏡頭最近可以靠到多近（碰撞優先：不能為了保持距離把鏡頭推進牆裡）
// forCamera = true：給鏡頭用的，忽略看得穿或很細的東西（見上面 D15）
function rayClearance(o, dir, want, forCamera = false) {
  let best = want;
  if (COL) {
    const ex = o[0] + dir[0] * best, ez = o[2] + dir[2] * best, m = CAM_MARGIN + 0.5;
    const near = boxesNear(Math.min(o[0], ex) - m, Math.max(o[0], ex) + m, Math.min(o[2], ez) - m, Math.max(o[2], ez) + m);
    for (const b of near) {
      if (forCamera && b.cameraIgnores) continue;
      // 先粗略排除：方塊離這條線太遠就不用細算
      const cx = b.c[0] - o[0], cy = b.c[1] - o[1], cz = b.c[2] - o[2];
      const tc = Math.max(0, Math.min(best, cx * dir[0] + cy * dir[1] + cz * dir[2]));
      const qx = cx - dir[0] * tc, qy = cy - dir[1] * tc, qz = cz - dir[2] * tc;
      const lim = b.r + CAM_MARGIN;
      if (qx * qx + qy * qy + qz * qz > lim * lim) continue;
      // 細算：把線轉到方塊自己的座標裡，三個方向各算一次「進入、離開」的距離（slab 法）
      let tIn = -Infinity, tOut = Infinity;
      for (let k = 0; k < 3 && tIn <= tOut; k++) {
        const a = b.ax[k], h = b.h[k] + CAM_MARGIN;
        const ok = -(cx * a[0] + cy * a[1] + cz * a[2]);       // 起點在方塊座標裡的位置
        const dk = dir[0] * a[0] + dir[1] * a[1] + dir[2] * a[2];
        if (Math.abs(dk) < 1e-6) { if (Math.abs(ok) > h) tIn = Infinity; continue; }
        let t1 = (-h - ok) / dk, t2 = (h - ok) / dk;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tIn = Math.max(tIn, t1); tOut = Math.min(tOut, t2);
      }
      if (tIn <= tOut && tIn >= 0 && tIn < best) best = tIn;
    }
  }
  // 圓柱（煙囪、冷卻塔）和地面：沿著線一小段一小段檢查
  for (let s = 0.4; s < best; s += 0.25) {
    const p = [o[0] + dir[0] * s, o[1] + dir[1] * s, o[2] + dir[2] * s];
    let hit = p[1] < groundHeightAt(p[0], p[2], p[1]) + CAM_MARGIN;
    if (!hit && COL) {
      for (const c of COL.cyls) {
        const y = p[1] - c.base[1];
        if (y < -CAM_MARGIN || y > c.height + CAM_MARGIN) continue;
        const t = Math.max(0, Math.min(1, y / c.height)) * (c.radii.length - 1);
        const i0 = Math.min(Math.floor(t), c.radii.length - 2);
        const R = lerp(c.radii[i0], c.radii[i0 + 1], t - i0);
        const rho = Math.hypot(p[0] - c.base[0], p[2] - c.base[2]);
        if (c.shell ? Math.abs(rho - R) < SHELL_HALF + CAM_MARGIN : rho < R + CAM_MARGIN) { hit = true; break; }
      }
    }
    if (hit) { best = s - 0.25; break; }
  }
  return Math.max(CAM_MIN, best);
}

// FIXED(D04): 鏡頭會被牆擋住時自動拉近到牆前面，障礙物離開後再慢慢退回原本的距離
function updateCamera(t, dt) {
  const k = ease(4, dt);
  if (tour.eye) { cam.target = tour.look.slice(); return tour.eye.slice(); }   // 導覽的場景巡禮：鏡頭沿著一條平順的路線飛
  // FIXED(D43): 死去時鏡頭跟著畫面上的身體往下（飛行的位置會停在離地 1.2 公尺，身體畫在更低的地方）
  const follow = tour.camTarget || (life.stage !== 'alive' ? [flight.pos[0], flight.pos[1] - deadDrop, flight.pos[2]] : flight.pos);
  for (let a = 0; a < 3; a++) cam.target[a] += (follow[a] - cam.target[a]) * k;
  const dir = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)];
  const allowed = rayClearance(cam.target, dir, cam.distance, true);
  // 被擋住時立刻拉近（才不會看到牆裡面），沒被擋住時慢慢退回去（畫面才不會一直跳）
  cam.actual = allowed < cam.actual ? allowed : cam.actual + (allowed - cam.actual) * ease(2.5, dt);
  return [
    cam.target[0] + dir[0] * cam.actual,
    cam.target[1] + dir[1] * cam.actual,
    cam.target[2] + dir[2] * cam.actual,
  ];
}

// ---------------------------------------------------------------------
//  繪製
// ---------------------------------------------------------------------
const colors = DATA.colors;
// 身體輪廓參數（給收翅包身體用，和 Rust 的公式一致）
const BODY = (() => {
  const P = DATA.params;
  let maxRaw = 0;
  for (let i = 0; i <= 1000; i++) {
    const th = Math.PI * i / 1000;
    maxRaw = Math.max(maxRaw, Math.sin(th) * Math.pow(Math.sin(th / 2), P.body_taper));
  }
  return { half: P.body_length / 2, radius: P.body_radius, taper: P.body_taper, maxRaw, flatten: P.body_flatten, tailLift: P.tail_lift };
})();
const halfSpan = DATA.params.wing_span * 0.5;

function drawPart(part, pose, cull) {
  const u = progMain.u;
  gl.uniformMatrix4fv(u.u_model, false, pose.world[part.bone]);
  gl.uniform1i(u.u_mat, part.mat);
  gl.uniform1f(u.u_alpha, part.alpha);
  gl.bindVertexArray(part.vao);
  if (cull) {
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);   // 先畫背面
    gl.cullFace(gl.BACK);  gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);   // 再畫正面
  } else {
    gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
  }
}

// 畫一隻生物（成體或幼體）：先畫不透明的核心，再由遠到近畫半透明的身體和翅膀
function drawCreature(pose, corePos, view, proj, eye, t) {
  gl.useProgram(progMain.program);
  const u = progMain.u;
  gl.uniformMatrix4fv(u.u_view, false, view);
  gl.uniformMatrix4fv(u.u_proj, false, proj);
  gl.uniform3fv(u.u_camPos, eye);
  gl.uniform3fv(u.u_corePos, corePos);
  gl.uniform3fv(u.u_lightDir, norm(CONFIG.lightDir));
  gl.uniform3fv(u.u_bodyColor, colors.body);
  gl.uniform3fv(u.u_coreColor, colors.core);
  gl.uniform3fv(u.u_wingColor, colors.wing);
  gl.uniform1f(u.u_coreI, pose.coreI);
  gl.uniform1f(u.u_sway, pose.sway);
  gl.uniform1f(u.u_lift, pose.lift);
  gl.uniform1f(u.u_breath, pose.breath);
  gl.uniform1f(u.u_bend, pose.bend);
  gl.uniform1f(u.u_phase, pose.phase);
  gl.uniform1f(u.u_time, t);
  gl.uniform1f(u.u_fly, pose.fly);
  gl.uniform1f(u.u_pulseBase, pose.pulseBase);
  gl.uniform1f(u.u_pulseAmp, pose.pulseAmp);
  gl.uniform1f(u.u_pulseFreq, pose.pulseFreq);
  gl.uniform1f(u.u_pulsePhase, pose.pulsePhase);
  gl.uniform1f(u.u_pulseSharp, CONFIG.pulseSharpness);
  gl.uniform1f(u.u_breatheSpeed, pose.breatheSpeed);
  gl.uniform1f(u.u_breathePhase, pose.breathePhase);
  gl.uniform1f(u.u_glowScale, pose.glowScale);
  gl.uniformMatrix4fv(u.u_rootModel, false, pose.world[0]);
  gl.uniform1f(u.u_fold, Math.max(pose.sleep, pose.wrap || 0));          // 睡覺或躲雨：翅膀包住身體
  const rainShare = (pose.wrap || 0) > pose.sleep ? 1 : 0;                  // 躲雨的包法（見 CONFIG.wingFold.rainWrap…）
  gl.uniform4f(u.u_body, BODY.half, BODY.radius, BODY.taper, BODY.maxRaw);
  gl.uniform1f(u.u_bodyFlat, BODY.flatten);
  gl.uniform1f(u.u_tailLift, BODY.tailLift);
  gl.uniform1f(u.u_wrapFrom, lerp(CONFIG.sleep.wrapFrom, CONFIG.wingFold.rainWrapFrom, rainShare));
  gl.uniform1f(u.u_wrapTo, lerp(CONFIG.sleep.wrapTo, CONFIG.wingFold.rainWrapTo, rainShare));
  gl.uniform1f(u.u_wingSpan, DATA.params.wing_span);
  gl.uniform1f(u.u_wrapGap, lerp(CONFIG.sleep.wrapGap, CONFIG.wingFold.rainWrapGap, rainShare));
  gl.uniform1f(u.u_wrapAngle, lerp(CONFIG.sleep.wrapAngle, CONFIG.wingFold.rainWrapAngle, rainShare));
  gl.uniform1f(u.u_foldOpacity, lerp(1, CONFIG.sleep.foldedOpacity, Math.max(pose.sleep, pose.wrap || 0)));
  gl.uniform1f(u.u_flySpeed, CONFIG.energy.flySpeed);
  gl.uniform1f(u.u_hoverSpeed, CONFIG.energy.hoverSpeed);
  gl.uniform1f(u.u_fade, CONFIG.energy.fade);
  gl.uniform1f(u.u_strandBright, CONFIG.wingSpots.strandBrightness);
  gl.uniform1f(u.u_spotRoot, CONFIG.wingSpots.rootDistance);
  gl.uniform1f(u.u_rootBlend, CONFIG.wingRootBlend);
  gl.uniform4fv(u.u_tendril, pose.tendril);
  gl.uniform3fv(u.u_reach, pose.reach || [0, 0, 0]);
  gl.uniform4fv(u.u_curl, pose.curl || [0, 0, 1, 0]);   // 第 4 個是伸長倍數，0 = 不捲
  gl.uniform3fv(u.u_curlRoot, TAIL_ROOT);
  gl.uniform2fv(u.u_share, pose.share || [0, 0]);
  gl.uniform1f(u.u_tendrilBright, CONFIG.tendrils.brightness);
  gl.uniform1f(u.u_eyeGlow, pose.eyeGlow);

  //   核心是不透明的，先畫並寫入深度
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  drawPart(parts.core, pose, true);

  //   半透明的部分：不寫深度，依離鏡頭遠近由遠到近畫
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  const dist = (p) => { const d = sub(p, eye); return dot(d, d); };
  const groups = [
    { d: dist(Mat.apply(pose.world[0], [0, 0, 0])), draw: () => {
      drawPart(parts.inner_body, pose, true);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);                 // 菌絲用加法混合，看起來在發光
      drawPart(parts.hyphae, pose, false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      drawPart(parts.tendrils, pose, true);               // 觸手和身體一樣是半透明的，先畫，埋在身體裡的那段會被外殼蓋住
      drawPart(parts.body, pose, true);
      drawPart(parts.eye_spots, pose, false);              // 感光點貼在身體表面
    } },
    { d: dist(Mat.apply(pose.world[parts.wing_r.bone], [halfSpan, 0, 0])), draw: () => drawWing(parts.wing_r, parts.wing_glow_r, pose, 1) },
    { d: dist(Mat.apply(pose.world[parts.wing_l.bone], [-halfSpan, 0, 0])), draw: () => drawWing(parts.wing_l, parts.wing_glow_l, pose, -1) },
  ];
  groups.sort((a, b) => b.d - a.d).forEach((g) => g.draw());

}

// 翅膀膜，再把光點與小菌絲用加法混合疊在上面
function drawWing(wing, glow, pose, side) {
  gl.uniform1f(progMain.u.u_side, side);
  drawPart(wing, pose, false);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  drawPart(glow, pose, false);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}

let last = performance.now();
const startTime = last;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = (now - startTime) / 1000;
  resize();
  gl.viewport(0, 0, canvas.width, canvas.height);

  updateTour(dt);
  updateBrain(dt);
  updateFlight(t, dt);
  updateStamina(dt);
  updateDayNight(dt);
  updateWeather(dt);
  const radHere = updateRadiation(dt);
  updateLife(dt);
  updateFungi(dt);
  updateBreeding(dt);
  const sky = skyState(dayClock.phase);
  const eye = updateCamera(t, dt);
  const aspect = canvas.width / canvas.height;
  const view = Mat.lookAt(eye, cam.target, [0, 1, 0]);
  const proj = Mat.perspective(deg(CONFIG.camera.fov), aspect, 0.1, 600);
  const rawPose = animate(t, dt);
  updateShare(dt, rawPose);                              // 分光：尾巴碰尾巴、光流過去
  rawPose.reach = shareFx.reach; rawPose.curl = shareFx.curl; rawPose.share = shareFx.band;
  const pose = lifePose(rawPose, t);                     // 成體這一幀的樣子：年紀、光的能量、臨終、長大中（幼體用 rawPose）
  updateRemains(dt);
  const corePos = Mat.apply(pose.world[boneIndex.core], [0, 0, 0]);
  updateSpores(t, dt, pose);
  corePosNow = corePos;
  updateSound(dt, pose, corePos, eye, cam.target);

  let statusText = mode === 'sleep' ? (pose.sleep > 0.95 ? (exhausted ? '累倒了，睡覺恢復中' : '睡覺中') : (exhausted ? '累倒了…' : '準備入睡…'))
    : pose.sleep > 0.05 ? '醒來中…'
    : flight.moving ? '飛行中 · 移動' : (pose.fly > 0.5 ? '飛行中' : '漂浮中');
  if (mode === 'sleep' && daySleep && pose.sleep > 0.95 && !exhausted) statusText = brain.state === 'hidden' ? '白天 · 躲起來睡覺（天黑會醒來）' : '白天 · 睡覺中（天黑會醒來）';
  const bs = brainStatus();
  if (bs && mode !== 'sleep') statusText = bs;
  if (mode !== 'sleep' && !split && !breedBlocker()) statusText = '在冷卻池邊 · 按 R 分裂';
  if (split) statusText = '正在分裂…';
  if (breedClock < breedMsg.until) statusText = breedMsg.text;
  const oc = `卵 ${eggs.length} · 幼體 ${young.length}`;
  if (offspringEl.textContent !== oc) offspringEl.textContent = oc;
  if (mode !== 'sleep' && isDaytime()) statusText += ' · 白天很耗體力';
  if (mode !== 'sleep' && stamina < CONFIG.stamina.tiredBelow) statusText += ' · 累了';
  const ct = clockText();
  if (clockEl.textContent !== ct) clockEl.textContent = ct;
  const lt = lifeText();
  if (lifeEl && lifeEl.textContent !== lt) lifeEl.textContent = lt;
  const rt = radiationText(radHere);
  if (radEl && radEl.textContent !== rt) radEl.textContent = rt;
  if (life.stage === 'dying') statusText = life.t < LF.fallAt ? '臨終 · 光閃了幾下…' : '臨終 · 掉到地上，光慢慢熄滅…';
  if (life.stage === 'passing') statusText = '光熄了 · 地上慢慢長出真菌';
  if (weather.rain > 0.15 && mode !== 'sleep' && life.stage === 'alive' && brain.state !== 'rain' && brain.state !== 'rainHide') statusText += ' · 下雨中';
  const fc = fungi.length + ' 片';
  if (fungusEl.textContent !== fc) fungusEl.textContent = fc;
  if (now / 1000 - wakeBlockedAt < 1.5) statusText = '太累了，叫不醒…';
  if (tour.active || tour.done) statusText = `導覽 ${tour.i + 1}/${TOUR.length} · ${TOUR[tour.i].name}${tour.done ? '（按 V 重看）' : ''}`;
  if (statusEl.textContent !== statusText) statusEl.textContent = statusText;
  const pct = Math.round(stamina * 100);
  if (staminaText.textContent !== pct + '%') {
    staminaText.textContent = pct + '%';
    staminaBar.style.width = pct + '%';
    staminaBar.classList.toggle('low', stamina < CONFIG.stamina.tiredBelow);
  }

  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // 1. 背景
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.useProgram(progBg.program);
  {
    const bu = progBg.u;
    const f = norm(sub(cam.target, eye)), r = norm(cross(f, [0, 1, 0])), uu = cross(r, f);
    gl.uniform3fv(bu.u_camF, f); gl.uniform3fv(bu.u_camR, r); gl.uniform3fv(bu.u_camU, uu);
    gl.uniform1f(bu.u_tanH, Math.tan(deg(CONFIG.camera.fov) / 2));
    gl.uniform1f(bu.u_aspect, aspect);
    gl.uniform1f(bu.u_time, t);
    gl.uniform3fv(bu.u_top, sky.top); gl.uniform3fv(bu.u_horizon, sky.horizon);
    gl.uniform3fv(bu.u_sunDir, sky.sunDir); gl.uniform3fv(bu.u_moonDir, sky.moonDir);
    gl.uniform3fv(bu.u_twiColor, DN.duskHorizon);
    gl.uniform1f(bu.u_day, sky.day); gl.uniform1f(bu.u_twi, sky.twi); gl.uniform1f(bu.u_stars, DN.stars * (1 - weather.rain));
  }
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 2. 環境（不透明的先畫，鐵絲網半透明最後畫）
  if (ENV) {
    const E = CONFIG.environment;
    const eu = progEnv.u;
    gl.useProgram(progEnv.program);
    gl.uniformMatrix4fv(eu.u_view, false, view);
    gl.uniformMatrix4fv(eu.u_proj, false, proj);
    gl.uniform1f(eu.u_time, t);
    gl.uniform1f(eu.u_wind, E.wind);
    gl.uniform3fv(eu.u_camPos, eye);
    gl.uniform3fv(eu.u_moonDir, sky.lightDir);          // 主要的光（白天太陽、夜裡月亮）
    gl.uniform3fv(eu.u_moonColor, sky.lightColor);
    gl.uniform3fv(eu.u_skyAmb, sky.skyAmb);
    gl.uniform3fv(eu.u_groundAmb, sky.groundAmb);
    gl.uniform3fv(eu.u_fogColor, sky.fogColor);
    if (POOL) {
      gl.uniform4f(eu.u_room, ...POOL.room);
      gl.uniform4f(eu.u_hole, ...POOL.hole);
      gl.uniform1f(eu.u_ceilY, POOL.ceiling_y);
      gl.uniform3f(eu.u_poolLightPos, (POOL.pool[0] + POOL.pool[1]) / 2, POOL.water_y + 1.5, (POOL.pool[2] + POOL.pool[3]) / 2);
      const breathe = 0.9 + 0.1 * Math.sin(t * 0.6);
      gl.uniform3fv(eu.u_poolLight, CONFIG.coolingPool.light.map((x) => x * breathe));
      const CP = CONFIG.coolingPool;
      gl.uniform4f(eu.u_pool, ...POOL.pool);
      gl.uniform1f(eu.u_waterY, POOL.water_y);
      gl.uniform1f(eu.u_basinY, POOL.basin_y);
      gl.uniform1f(eu.u_absorb, CP.absorb);
      gl.uniform3fv(eu.u_deep, CP.deep);
      gl.uniform3fv(eu.u_bottomGlow, CP.bottomGlow.map((x) => x * breathe));
      gl.uniform3fv(eu.u_lamps, CP.lamps);
      gl.uniform1f(eu.u_caveFog, CP.fog);
      gl.uniform3fv(eu.u_caveFogColor, CP.fogColor);
      gl.uniform3fv(eu.u_caveAmb, CP.ambient);
    } else {
      gl.uniform4f(eu.u_room, 1, 0, 1, 0);
      gl.uniform4f(eu.u_pool, 1, 0, 1, 0);
      gl.uniform3f(eu.u_caveAmb, 0, 0, 0);
    }
    gl.uniform1f(eu.u_fogDensity, E.fogDensity * (1 + (WE.fogMul - 1) * weather.rain));
    gl.uniform1f(eu.u_wet, weather.wet);
    gl.uniform3fv(eu.u_corePos, corePos);
    gl.uniform3fv(eu.u_coreColor, colors.core);
    gl.uniform1f(eu.u_coreI, pose.coreI);
    gl.uniform1f(eu.u_coreLight, E.coreLight);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    for (const part of envParts) {
      if (part.mat === 1) continue;
      gl.uniform1i(eu.u_mat, part.mat);
      gl.bindVertexArray(part.vao);
      gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const part of envParts) {
      if (part.mat !== 1) continue;
      gl.uniform1i(eu.u_mat, part.mat);
      gl.bindVertexArray(part.vao);
      gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
    }
  }

  // 冷卻池的水
  if (POOL) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(progWater.program);
    const wu = progWater.u;
    gl.uniformMatrix4fv(wu.u_view, false, view);
    gl.uniformMatrix4fv(wu.u_proj, false, proj);
    gl.uniform4f(wu.u_rect, ...POOL.pool);
    gl.uniform1f(wu.u_y, POOL.water_y);
    gl.uniform3fv(wu.u_camPos, eye);
    gl.uniform3fv(wu.u_glow, CONFIG.coolingPool.glow);
    gl.uniform1f(wu.u_clear, CONFIG.coolingPool.clear);
    gl.uniform1f(wu.u_fogD, CONFIG.coolingPool.fog);
    gl.uniform3fv(wu.u_fogC, CONFIG.coolingPool.fogColor);
    gl.uniform3fv(wu.u_corePos, corePos);
    gl.uniform3fv(wu.u_coreColor, colors.core);
    gl.uniform1f(wu.u_coreI, pose.coreI);
    gl.uniform1f(wu.u_time, t);
    gl.bindVertexArray(fungusVao);                       // 借用真菌的四邊形（只用到角落座標）
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // 真菌（加法混合；貼在表面上，會被前面的東西擋住）
  if (fungi.length) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(progFungus.program);
    const fu = progFungus.u;
    gl.uniformMatrix4fv(fu.u_view, false, view);
    gl.uniformMatrix4fv(fu.u_proj, false, proj);
    gl.uniform3fv(fu.u_color, colors.core);
    gl.uniform3fv(fu.u_corePos, corePos);
    gl.uniform1f(fu.u_coreI, pose.coreI);
    gl.uniform1f(fu.u_time, t);
    gl.uniform1f(fu.u_glow, lerp(FG.glow, FG.dayGlow, sky.day) * (1 + WE.fungusBoost * weather.rain));   // 下雨時更亮
    gl.bindVertexArray(fungusVao);
    // 貼在表面上的薄片容易和地面搶「誰在前面」而出現雜點，讓它的深度往鏡頭拉近一點
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-4, -16);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, fungi.length);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  // 微光粒子（加法混合；有環境時會被建築擋住）
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.depthMask(false);
  if (ENV) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
  if (!ENV) {
  gl.useProgram(progFloor.program);
  gl.uniformMatrix4fv(progFloor.u.u_view, false, view);
  gl.uniformMatrix4fv(progFloor.u.u_proj, false, proj);
  gl.uniform3fv(progFloor.u.u_center, cam.target);
  gl.uniform1f(progFloor.u.u_floorY, FL.floorY);
  gl.uniform3fv(progFloor.u.u_corePos, corePos);
  gl.uniform3fv(progFloor.u.u_coreColor, colors.core);
  gl.uniform1f(progFloor.u.u_coreI, pose.coreI);
  gl.bindVertexArray(quadVao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  gl.useProgram(progMote.program);
  gl.uniformMatrix4fv(progMote.u.u_view, false, view);
  gl.uniformMatrix4fv(progMote.u.u_proj, false, proj);
  gl.uniform1f(progMote.u.u_time, t);
  gl.uniform1f(progMote.u.u_scale, 22 * canvas.height / 900);
  gl.uniform1f(progMote.u.u_night, 1 - sky.day);
  gl.uniform3fv(progMote.u.u_center, cam.target);
  gl.bindVertexArray(moteVao);
  gl.drawArrays(gl.POINTS, 0, CONFIG.moteCount);

  // 3. 生物本體，還有跟著牠的幼體
  drawCreature(pose, corePos, view, proj, eye, t);
  lastAdultPose = pose; lastAdultCore = corePos;
  for (const r of remains) drawCreature(remainsPose(r), [r.core[0], r.core[1] - r.sink, r.core[2]], view, proj, eye, t);   // 上一代的遺體
  for (const y of young) {
    const yp = youngPose(rawPose, y);
    drawCreature(yp, Mat.apply(yp.world[boneIndex.core], [0, 0, 0]), view, proj, eye, t);
  }

  // 卵、正在分出去的光球（池壁上，半透明）
  const eggCount = fillEggs(corePos);
  if (eggCount) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(progEgg.program);
    const gu = progEgg.u;
    gl.uniformMatrix4fv(gu.u_view, false, view);
    gl.uniformMatrix4fv(gu.u_proj, false, proj);
    gl.uniform3fv(gu.u_camPos, eye);
    gl.uniform3fv(gu.u_shell, colors.body);
    gl.uniform3fv(gu.u_core, colors.core);
    gl.uniform1f(gu.u_time, t);
    gl.bindVertexArray(eggVao);
    gl.drawElementsInstanced(gl.TRIANGLES, eggIndexCount, gl.UNSIGNED_SHORT, 0, eggCount);
  }

  // 4. 孢子（加法混合，會被核心擋住）
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.useProgram(progSpore.program);
  gl.uniformMatrix4fv(progSpore.u.u_view, false, view);
  gl.uniformMatrix4fv(progSpore.u.u_proj, false, proj);
  gl.uniform1f(progSpore.u.u_time, t);
  gl.uniform1f(progSpore.u.u_pxScale, proj[5] * canvas.height * 0.5);
  gl.uniform1f(progSpore.u.u_size, SP.size);
  gl.uniform3fv(progSpore.u.u_color, colors.core);
  gl.bindVertexArray(sporeVao);
  gl.drawArrays(gl.POINTS, 0, spores.length);

  // 4b. 雨絲（在地底的話看不到）
  if (weather.rain > 0.01 && !(POOL && inChamber(eye))) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(progRain.program);
    const ru = progRain.u;
    gl.uniformMatrix4fv(ru.u_view, false, view);
    gl.uniformMatrix4fv(ru.u_proj, false, proj);
    gl.uniform3fv(ru.u_cam, eye);
    gl.uniform1f(ru.u_time, t % 1000);
    gl.uniform1f(ru.u_box, WE.box);
    gl.uniform1f(ru.u_rain, weather.rain);
    gl.uniform3fv(ru.u_color, sky.horizon.map((x) => Math.min(1, x * 1.25 + 0.12)));
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.LINES, 0, WE.drops * 2);
    gl.blendFunc(gl.ONE, gl.ONE);                        // 改回加法混合（後面的光暈要用）
  }

  // 5. 核心光暈（會被前面的建築擋住）
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(false);
  gl.disable(gl.CULL_FACE);
  gl.useProgram(progGlow.program);
  gl.uniformMatrix4fv(progGlow.u.u_view, false, view);
  gl.uniformMatrix4fv(progGlow.u.u_proj, false, proj);
  gl.uniform3fv(progGlow.u.u_center, corePos);
  gl.uniform1f(progGlow.u.u_size, DATA.params.core_radius * 6 * Math.max(0.05, pose.tendril[3] / rawPose.tendril[3]));
  gl.uniform3fv(progGlow.u.u_color, colors.core);
  gl.uniform1f(progGlow.u.u_int, 0.3 + 0.8 * pose.coreI);
  gl.bindVertexArray(quadVao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  for (const y of young) {                              // 幼體的光暈（小、比較暗）
    const yp = youngPose(rawPose, y);
    gl.uniform3fv(progGlow.u.u_center, Mat.apply(yp.world[boneIndex.core], [0, 0, 0]));
    gl.uniform1f(progGlow.u.u_size, DATA.params.core_radius * 6 * y.scale);
    gl.uniform1f(progGlow.u.u_int, (0.3 + 0.8 * yp.coreI) * BR.youngGlow);   // 用幼體自己的亮度（成體睡著時幼體還是醒著的亮度）
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  gl.depthMask(true);
  requestAnimationFrame(frame);
}
// 一打開網頁就有幼體：放在成體旁邊（已經長到幼體的大小），之後跟孵出來的一樣自己到處飛
function spawnStartYoung() {
  for (let k = 0; k < BR.startYoung && eggs.length + young.length < BR.maxOffspring; k++) {
    const a = flight.heading + Math.PI * 0.6 + k * 1.3;          // 在成體的側前方，每多一隻換個方向
    const p = [flight.pos[0] + Math.sin(a) * 2.5, flight.pos[1] + 0.4, flight.pos[2] + Math.cos(a) * 2.5];
    p[1] = Math.max(p[1], groundHeightAt(p[0], p[2], p[1]) + 1.2);
    resolveCollisions(p, 0.6);                                     // 不要卡在東西裡
    young.push({ pos: p, heading: flight.heading, age: BR.growTime, scale: BR.youngScale, born: p.slice(), goal: null });
  }
}
spawnStartYoung();
requestAnimationFrame(frame);
