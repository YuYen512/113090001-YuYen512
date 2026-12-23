//! 地底的廢棄冷卻池：地面塌陷出一個破洞，往下是一條豎井，穿過去就是一座很大的地下廠房，
//! 中間是當年核電廠存放用過的燃料、讓它降溫的冷卻池（參考使用者給的三張照片）：
//!   池子很大、很深（水深十幾公尺），水很清，看得到池底一格一格的燃料架，越深越藍、池底發出藍光；
//!   池邊有走道和欄杆，上面有綠色的大吊車橋架橫跨池子，天花板有鋼樑，牆邊有管線和設備。
//! 人類離開很久了：欄杆生鏽、有幾段斷掉，吊燈歪了，洞口下面堆著塌下來的碎石和泥土。
//!
//! 廠房大到看不到邊（遠處沒入黑霧，檢視器畫）。豎井的正下方就是池子西邊的走道，
//! 一下來就在池邊 —— 牠在這裡分裂，把卵黏在池壁上。
//!
//! 整個廠房放在比較深的地底（天花板在地面下 7 公尺），地面上的地形、樹、廢墟都不受影響；
//! 只有洞口那 2×2 格的地面不畫，往下是豎井。

use super::{add_beam, add_obox, add_vine, axes_yaw_tilt, scale3, solid_box};
use super::{EnvironmentConfig, Landmark, Shelter, Solid, Surface, GROUND_GRID, KIND_CONCRETE, KIND_METAL};
use super::overgrowth::add_tube;
use crate::hyphae::Rng;
use crate::math::Vec3;
use crate::mesh::Mesh;

/// 冷卻池整個場景的位置和尺寸（都由設定和地面網格算出來，Rust 和檢視器用同一份）
pub struct PoolLayout {
    /// 洞口：[x0, x1, z0, z1]，剛好是地面網格的 2×2 格
    pub hole: [f32; 4],
    /// 地底廠房的內部：[x0, x1, z0, z1]
    pub room: [f32; 4],
    /// 冷卻池（池壁內側）：[x0, x1, z0, z1]
    pub pool: [f32; 4],
    /// 洞口那幾格在地面網格裡的編號（第 i 格、第 j 格開始，各 2 格）
    pub cell: (usize, usize),
    pub surface_y: f32,
    /// 廠房天花板的底面（上面是 1 公尺厚的屋頂，再上去是泥土，洞口那裡是豎井）
    pub ceiling_y: f32,
    /// 走道（池邊地板）的高度
    pub floor_y: f32,
    /// 池邊矮牆的頂
    pub rim_y: f32,
    pub water_y: f32,
    /// 池底
    pub basin_y: f32,
}

pub fn layout(cfg: &EnvironmentConfig) -> PoolLayout {
    let n = GROUND_GRID as f32;
    let step = cfg.ground_size / n;
    let (sx, sz) = cfg.pool_site;
    // 對齊網格：洞口是包含 (sx, sz) 的那一格往左下各退一格，共 2×2 格
    let i0 = ((sx + cfg.ground_size * 0.5) / step).floor() as usize - 1;
    let j0 = ((sz + cfg.ground_size * 0.5) / step).floor() as usize - 1;
    let gx = |i: usize| -cfg.ground_size * 0.5 + i as f32 * step;
    let hole = [gx(i0), gx(i0 + 2), gx(j0), gx(j0 + 2)];
    let hcx = (hole[0] + hole[1]) * 0.5;
    let hcz = (hole[2] + hole[3]) * 0.5;
    // 池子的西邊就在洞口正下方偏東一點：從洞口飛下來，旁邊就是池壁
    let px0 = hcx + 1.5;
    // 廠房非常大（約 145 × 140 公尺），遠處會沒入黑霧，看不到邊
    let room = [hole[0] - 14.0, px0 + 130.0, hcz - 70.0, hcz + 70.0];
    let pool = [px0, room[1] - 8.0, hcz - 62.0, hcz + 62.0];
    let surface_y = cfg.ground_y;
    let ceiling_y = surface_y - 7.0;
    let floor_y = ceiling_y - 12.0;
    PoolLayout {
        hole, room, pool,
        cell: (i0, j0),
        surface_y,
        ceiling_y,
        floor_y,
        rim_y: floor_y + 0.25,
        water_y: floor_y - 1.0,
        basin_y: floor_y - 14.0,
    }
}

impl PoolLayout {
    /// (x, z) 離洞口多遠（在洞口裡 = 0）。地形只在洞口附近整平（廠房在很深的地底，不影響上面的地形）
    pub fn dist_to_hole(&self, x: f32, z: f32) -> f32 {
        let dx = (self.hole[0] - x).max(x - self.hole[1]).max(0.0);
        let dz = (self.hole[2] - z).max(z - self.hole[3]).max(0.0);
        (dx * dx + dz * dz).sqrt()
    }
    pub fn in_hole(&self, x: f32, z: f32, margin: f32) -> bool {
        x > self.hole[0] - margin && x < self.hole[1] + margin && z > self.hole[2] - margin && z < self.hole[3] + margin
    }
    pub fn to_json(&self) -> String {
        let a = |v: [f32; 4]| format!("[{},{},{},{}]", v[0], v[1], v[2], v[3]);
        format!(
            "{{\"hole\":{},\"room\":{},\"pool\":{},\"surface_y\":{},\"ceiling_y\":{},\"floor_y\":{},\"rim_y\":{},\"water_y\":{},\"basin_y\":{}}}",
            a(self.hole), a(self.room), a(self.pool), self.surface_y, self.ceiling_y, self.floor_y, self.rim_y, self.water_y, self.basin_y
        )
    }
}

/// 把洞口範圍裡、地面附近的三角形拿掉（草、碎石原本會蓋在洞口上，飄在半空中）
pub fn carve(m: &mut Mesh, l: &PoolLayout) {
    let mut kept = Vec::with_capacity(m.indices.len());
    for t in m.indices.chunks(3) {
        let c = (m.positions[t[0] as usize] + m.positions[t[1] as usize] + m.positions[t[2] as usize]) * (1.0 / 3.0);
        if l.in_hole(c.x, c.z, 0.3) && c.y > l.ceiling_y && c.y < l.surface_y + 4.0 {
            continue;
        }
        kept.extend_from_slice(t);
    }
    m.indices = kept;
}

const X: Vec3 = Vec3 { x: 1.0, y: 0.0, z: 0.0 };
const Y: Vec3 = Vec3 { x: 0.0, y: 1.0, z: 0.0 };
const Z: Vec3 = Vec3 { x: 0.0, y: 0.0, z: 1.0 };
const AXES: [Vec3; 3] = [X, Y, Z];

/// 一個對齊座標軸的方塊（有碰撞）：用 x、y、z 的範圍指定
fn block(solid: &mut Solid, x: (f32, f32), y: (f32, f32), z: (f32, f32), s: &Surface) {
    let c = Vec3::new((x.0 + x.1) * 0.5, (y.0 + y.1) * 0.5, (z.0 + z.1) * 0.5);
    solid_box(solid, c, AXES, [(x.1 - x.0) * 0.5, (y.1 - y.0) * 0.5, (z.1 - z.0) * 0.5], s);
}

pub fn build(cfg: &EnvironmentConfig, rng: &mut Rng, solid: &mut Solid, plants: &mut Mesh) {
    let l = layout(cfg);
    let concrete = Surface { color: [0.27, 0.265, 0.25], moss: 0.25, kind: KIND_CONCRETE };
    let old_concrete = Surface { color: [0.22, 0.215, 0.2], moss: 0.4, kind: KIND_CONCRETE };
    let earth = Surface { color: [0.17, 0.14, 0.11], moss: 0.5, kind: KIND_CONCRETE };
    let [hx0, hx1, hz0, hz1] = l.hole;
    let [rx0, rx1, rz0, rz1] = l.room;
    let [px0, px1, pz0, pz1] = l.pool;
    let hcx = (hx0 + hx1) * 0.5;
    let hcz = (hz0 + hz1) * 0.5;
    let wall = 1.0;
    let (sx0, sx1, sz0, sz1) = (rx0 - wall, rx1 + wall, rz0 - wall, rz1 + wall);

    // 1. 豎井：洞口往下 6 公尺，四面是泥土和斷掉的混凝土
    let roof_top = l.ceiling_y + 1.0;
    let t = 0.8;
    block(solid, (hx0 - t, hx0), (roof_top, l.surface_y - 0.05), (hz0 - t, hz1 + t), &earth);
    block(solid, (hx1, hx1 + t), (roof_top, l.surface_y - 0.05), (hz0 - t, hz1 + t), &earth);
    block(solid, (hx0, hx1), (roof_top, l.surface_y - 0.05), (hz0 - t, hz0), &earth);
    block(solid, (hx0, hx1), (roof_top, l.surface_y - 0.05), (hz1, hz1 + t), &earth);

    // 2. 廠房的屋頂（1 公尺厚，洞口那裡破了）
    block(solid, (sx0, hx0), (l.ceiling_y, roof_top), (sz0, sz1), &concrete);
    block(solid, (hx1, sx1), (l.ceiling_y, roof_top), (sz0, sz1), &concrete);
    block(solid, (hx0, hx1), (l.ceiling_y, roof_top), (sz0, hz0), &concrete);
    block(solid, (hx0, hx1), (l.ceiling_y, roof_top), (hz1, sz1), &concrete);

    // 3. 四面牆（很遠，大多看不到）
    block(solid, (sx0, rx0), (l.floor_y, l.ceiling_y), (sz0, sz1), &old_concrete);
    block(solid, (rx1, sx1), (l.floor_y, l.ceiling_y), (sz0, sz1), &old_concrete);
    block(solid, (rx0, rx1), (l.floor_y, l.ceiling_y), (sz0, rz0), &old_concrete);
    block(solid, (rx0, rx1), (l.floor_y, l.ceiling_y), (rz1, sz1), &old_concrete);

    // 4. 走道（池子四周的地板）＋ 池底
    let rim = 0.6;
    let (bx0, bx1, bz0, bz1) = (px0 - rim, px1 + rim, pz0 - rim, pz1 + rim);
    let deck = Surface { color: [0.3, 0.3, 0.28], moss: 0.15, kind: KIND_CONCRETE };
    let fl = (l.floor_y - 1.0, l.floor_y);
    block(solid, (sx0, bx0), fl, (sz0, sz1), &deck);
    block(solid, (bx1, sx1), fl, (sz0, sz1), &deck);
    block(solid, (bx0, bx1), fl, (sz0, bz0), &deck);
    block(solid, (bx0, bx1), fl, (bz1, sz1), &deck);
    let basin = Surface { color: [0.34, 0.36, 0.36], moss: 0.0, kind: KIND_CONCRETE };
    block(solid, (px0, px1), (l.basin_y - 1.0, l.basin_y), (pz0, pz1), &basin);

    // 5. 池壁：從池底一直到走道邊的矮牆（卵就黏在池壁內側、水面上方）
    let pool_wall = Surface { color: [0.36, 0.38, 0.38], moss: 0.05, kind: KIND_CONCRETE };
    block(solid, (bx0, px0), (l.basin_y, l.rim_y), (bz0, bz1), &pool_wall);
    block(solid, (px1, bx1), (l.basin_y, l.rim_y), (bz0, bz1), &pool_wall);
    block(solid, (px0, px1), (l.basin_y, l.rim_y), (bz0, pz0), &pool_wall);
    block(solid, (px0, px1), (l.basin_y, l.rim_y), (pz1, bz1), &pool_wall);

    // 6. 池底的燃料架：一區一區的方格（每區 6×6 格，每格 1.6 公尺，區和區之間留一點空隙）
    let rack = Surface { color: [0.42, 0.46, 0.47], moss: 0.0, kind: KIND_METAL };
    let (cell, cells, gap, rack_h) = (1.6f32, 6usize, 1.4f32, 4.5f32);
    let module = cell * cells as f32;
    // 只鋪在洞口附近大約 60 公尺的範圍：再遠的地方會沒入黑暗，反正看不到（網頁的資料檔才不會太大）
    let mut mx = px0 + 2.0;
    while mx + module < (px1 - 1.5).min(px0 + 62.0) {
        let mut mz = (pz0 + 2.0).max(hcz - 50.0);
        while mz + module < (pz1 - 1.5).min(hcz + 50.0) {
            for k in 0..=cells {
                let o = k as f32 * cell;
                let y = (l.basin_y, l.basin_y + rack_h);
                add_obox(&mut solid.mesh, Vec3::new(mx + o, (y.0 + y.1) * 0.5, mz + module * 0.5), AXES, [0.05, rack_h * 0.5, module * 0.5], &rack);
                add_obox(&mut solid.mesh, Vec3::new(mx + module * 0.5, (y.0 + y.1) * 0.5, mz + o), AXES, [module * 0.5, rack_h * 0.5, 0.05], &rack);
            }
            mz += module + gap;
        }
        mx += module + gap;
    }

    // 7. 池邊的欄杆（以前是白色和黃色的，現在鏽了，有幾段斷掉、歪掉）
    let white = Surface { color: [0.5, 0.5, 0.47], moss: 0.05, kind: KIND_METAL };
    let yellow = Surface { color: [0.55, 0.45, 0.14], moss: 0.05, kind: KIND_METAL };
    let rust = Surface { color: [0.32, 0.2, 0.12], moss: 0.1, kind: KIND_METAL };
    let corners = [(bx0, bz0), (bx0, bz1), (bx1, bz1), (bx1, bz0)];
    for k in 0..4 {
        let (a, b) = (corners[k], corners[(k + 1) % 4]);
        let len = ((b.0 - a.0).powi(2) + (b.1 - a.1).powi(2)).sqrt();
        let posts = (len / 2.0).ceil() as usize;
        let paint = if k == 0 { &white } else { &yellow };
        for p in 0..=posts {
            let t = p as f32 / posts as f32;
            let (x, z) = (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t);
            // 洞口正下方那一段被塌下來的東西壓斷了；太遠的（沒入黑暗、看不到）就不做
            if (k == 0 && (z - hcz).abs() < 3.0) || x > px0 + 65.0 || (z - hcz).abs() > 55.0 {
                continue;
            }
            let bent = rng.next_f32() < 0.08;
            let lean = if bent { Vec3::new(rng.range(-0.6, 0.6), 1.0, rng.range(-0.6, 0.6)) } else { Vec3::new(rng.range(-0.04, 0.04), 1.0, rng.range(-0.04, 0.04)) }.normalize_or(Y);
            let base = Vec3::new(x, l.rim_y, z);
            let s = if rng.next_f32() < 0.3 { &rust } else { paint };
            add_beam(&mut solid.mesh, base, base + lean * 1.1, 0.07, s);
            if p < posts && rng.next_f32() > 0.12 && !(k == 0 && ((z - hcz).abs() < 5.0)) {
                let t2 = (p + 1) as f32 / posts as f32;
                let (x2, z2) = (a.0 + (b.0 - a.0) * t2, a.1 + (b.1 - a.1) * t2);
                for &h in &[1.05f32, 0.55] {
                    add_beam(&mut solid.mesh, base + lean * h, Vec3::new(x2, l.rim_y + h, z2), 0.05, s);
                }
            }
        }
    }

    // 8. 綠色的吊車橋架：橫跨整個池子（往兩邊延伸進黑暗裡），兩條軌道在池子南北兩側的走道上
    let green = Surface { color: [0.17, 0.33, 0.18], moss: 0.05, kind: KIND_METAL };
    let green_rust = Surface { color: [0.22, 0.24, 0.13], moss: 0.05, kind: KIND_METAL };
    for (bi, &bxc) in [px0 + 16.0, px0 + 74.0].iter().enumerate() {
        let (lo, hi) = (l.floor_y + 1.6, l.floor_y + 4.2);
        let (z0, z1) = (bz0 - 1.5, bz1 + 1.5);
        for &side in &[-1.2f32, 1.2] {
            let x = bxc + side;
            // 上下兩條大樑（有碰撞）
            block(solid, (x - 0.25, x + 0.25), (hi - 0.5, hi), (z0, z1), if bi == 0 { &green } else { &green_rust });
            block(solid, (x - 0.25, x + 0.25), (lo, lo + 0.45), (z0, z1), if bi == 0 { &green } else { &green_rust });
            // 直的和斜的撐桿
            let mut z = z0;
            let mut up = true;
            while z < z1 - 0.1 {
                let zn = (z + 4.0).min(z1);
                add_beam(&mut solid.mesh, Vec3::new(x, lo + 0.4, z), Vec3::new(x, hi - 0.4, z), 0.16, &green);
                let (a, b) = if up { (lo + 0.4, hi - 0.4) } else { (hi - 0.4, lo + 0.4) };
                add_beam(&mut solid.mesh, Vec3::new(x, a, z), Vec3::new(x, b, zn), 0.12, &green);
                up = !up;
                z = zn;
            }
        }
        // 底下的走道板、兩端的輪子座（落在軌道上）
        add_obox(&mut solid.mesh, Vec3::new(bxc, lo + 0.05, (z0 + z1) * 0.5), AXES, [1.3, 0.05, (z1 - z0) * 0.5], &green_rust);
        for &z in &[z0, z1] {
            block(solid, (bxc - 1.8, bxc + 1.8), (l.floor_y, lo + 0.4), (z - 0.8, z + 0.8), &green);
        }
        // 吊車：靠近洞口那一座的小車停在池子上方，垂下一根伸進水裡的長桿
        let tz = if bi == 0 { hcz + 7.0 } else { hcz - 20.0 };
        block(solid, (bxc - 1.6, bxc + 1.6), (hi, hi + 1.6), (tz - 1.4, tz + 1.4), &yellow);
        add_beam(&mut solid.mesh, Vec3::new(bxc, lo, tz), Vec3::new(bxc + 0.4, l.water_y - 7.0, tz + 0.3), 0.35, &rack);
        add_beam(&mut solid.mesh, Vec3::new(bxc, hi + 1.6, tz), Vec3::new(bxc, l.ceiling_y - 0.6, tz), 0.06, &rust);
    }
    // 南北兩條軌道
    let rail_s = Surface { color: [0.24, 0.2, 0.17], moss: 0.0, kind: KIND_METAL };
    for &z in &[bz0 - 1.5, bz1 + 1.5] {
        add_obox(&mut solid.mesh, Vec3::new((px0 + px1) * 0.5, l.floor_y + 0.08, z), AXES, [(px1 - px0) * 0.5 + 2.0, 0.08, 0.2], &rail_s);
    }

    // 9. 天花板的鋼樑（每 8 公尺一根）和吊燈（燈早就不亮了，有幾盞歪掉、掉下來掛著）
    let steel = Surface { color: [0.23, 0.22, 0.21], moss: 0.0, kind: KIND_METAL };
    let mut x = rx0 + 4.0;
    while x < rx1 - 2.0 {
        add_obox(&mut solid.mesh, Vec3::new(x, l.ceiling_y - 0.6, (rz0 + rz1) * 0.5), AXES, [0.3, 0.6, (rz1 - rz0) * 0.5], &steel);
        let mut z = rz0 + 6.0 + rng.range(0.0, 4.0);
        while z < rz1 - 4.0 {
            if !(x > hx0 - 1.0 && x < hx1 + 1.0) && x < px0 + 70.0 && (z - hcz).abs() < 50.0 {
                let drop = rng.range(1.2, 2.5);
                let swing = if rng.next_f32() < 0.15 { rng.range(-1.5, 1.5) } else { 0.0 };
                let top = Vec3::new(x, l.ceiling_y - 1.2, z);
                let lamp = Vec3::new(x + swing, l.ceiling_y - 1.2 - drop, z + swing * 0.5);
                add_beam(&mut solid.mesh, top, lamp, 0.04, &steel);
                add_obox(&mut solid.mesh, lamp, axes_yaw_tilt(0.0, swing * 0.2, 0.0), [0.45, 0.12, 0.3], &white);
            }
            z += rng.range(9.0, 14.0);
        }
        x += 8.0;
    }

    // 10. 西邊的牆（洞口後面）：大管線、設備箱、梯子、黃色的警告牌；靠牆的高處有一條維修走道
    let pipe = Surface { color: [0.26, 0.22, 0.18], moss: 0.15, kind: KIND_METAL };
    for (k, &y) in [l.floor_y + 3.0, l.floor_y + 4.4, l.floor_y + 8.5].iter().enumerate() {
        let r = [0.5f32, 0.35, 0.45][k];
        let xw = rx0 + 0.8 + k as f32 * 0.2;
        add_tube(&mut solid.mesh, &[Vec3::new(xw, y, rz0 + 1.0), Vec3::new(xw, y, rz1 - 1.0)], &[r, r], 10, &pipe);
    }
    let mut z = rz0 + 5.0;
    while z < rz1 - 5.0 {
        add_tube(&mut solid.mesh, &[Vec3::new(rx0 + 0.6, l.floor_y, z), Vec3::new(rx0 + 0.6, l.ceiling_y, z)], &[0.22, 0.22], 8, &pipe);
        z += rng.range(10.0, 16.0);
    }
    let cabinet = Surface { color: [0.3, 0.32, 0.3], moss: 0.1, kind: KIND_METAL };
    let mut z = hcz - 30.0;
    while z < hcz + 30.0 {
        if (z - hcz).abs() > 5.0 {
            let w = rng.range(1.2, 2.6);
            let h = rng.range(1.6, 2.4);
            block(solid, (rx0, rx0 + 0.9), (l.floor_y, l.floor_y + h), (z, z + w), &cabinet);
        }
        z += rng.range(3.0, 6.0);
    }
    let sign = Surface { color: [0.75, 0.62, 0.12], moss: 0.0, kind: KIND_METAL };
    add_obox(&mut solid.mesh, Vec3::new(rx0 + 0.08, l.floor_y + 2.2, hcz - 6.5), AXES, [0.05, 0.55, 0.8], &sign);
    add_obox(&mut solid.mesh, Vec3::new(bx0 - 0.4, l.rim_y + 0.7, hcz + 9.0), AXES, [0.04, 0.35, 0.55], &sign);
    // 維修走道（高處）
    let walk_y = l.floor_y + 6.0;
    block(solid, (rx0, rx0 + 2.2), (walk_y - 0.12, walk_y), (hcz - 40.0, hcz + 40.0), &steel);
    let mut z = hcz - 40.0;
    while z <= hcz + 40.0 {
        add_beam(&mut solid.mesh, Vec3::new(rx0 + 2.2, walk_y, z), Vec3::new(rx0 + 2.2, walk_y + 1.05, z), 0.06, &white);
        if z + 2.0 <= hcz + 40.0 {
            add_beam(&mut solid.mesh, Vec3::new(rx0 + 2.2, walk_y + 1.05, z), Vec3::new(rx0 + 2.2, walk_y + 1.05, z + 2.0), 0.05, &white);
        }
        if ((z - hcz) / 2.0).round() as i32 % 6 == 0 {
            add_beam(&mut solid.mesh, Vec3::new(rx0 + 1.9, l.floor_y, z), Vec3::new(rx0 + 1.9, walk_y, z), 0.14, &steel);
        }
        z += 2.0;
    }
    // 梯子
    for &zz in &[hcz - 10.0, hcz + 14.0] {
        for &dz in &[-0.3f32, 0.3] {
            add_beam(&mut solid.mesh, Vec3::new(rx0 + 2.3, l.floor_y, zz + dz), Vec3::new(rx0 + 2.3, walk_y, zz + dz), 0.05, &steel);
        }
        let mut y = l.floor_y + 0.3;
        while y < walk_y {
            add_beam(&mut solid.mesh, Vec3::new(rx0 + 2.3, y, zz - 0.3), Vec3::new(rx0 + 2.3, y, zz + 0.3), 0.04, &steel);
            y += 0.35;
        }
    }

    // 11. 塌下來的東西：洞口正下方（走道上）的一堆碎石和泥土，有幾塊滾到池邊
    for _ in 0..30 {
        let r = rng.range(0.0, 4.0);
        let a = rng.range(0.0, std::f32::consts::TAU);
        let (x, z) = ((hcx - 1.0 + a.cos() * r).min(px0 - 0.9), hcz + a.sin() * r);
        let size = rng.range(0.3, 1.2) * (1.2 - r / 5.0);
        let ax = axes_yaw_tilt(rng.range(0.0, std::f32::consts::TAU), rng.range(-0.6, 0.6), rng.range(-0.6, 0.6));
        let dirt = rng.next_f32() < 0.4;
        let s = if dirt {
            Surface { color: scale3([0.2, 0.17, 0.13], rng.range(0.8, 1.1)), moss: 0.2, kind: KIND_CONCRETE }
        } else {
            Surface { color: scale3([0.27, 0.26, 0.24], rng.range(0.8, 1.1)), moss: 0.3, kind: KIND_CONCRETE }
        };
        let half = [size, size * rng.range(0.35, 0.7), size * rng.range(0.6, 1.0)];
        add_obox(&mut solid.mesh, Vec3::new(x, l.floor_y + half[1] * 0.5, z), ax, half, &s);
    }
    // 洞口邊緣斷掉、往下垂的屋頂碎塊
    for k in 0..6 {
        let side = k % 4;
        let t = rng.range(0.15, 0.85);
        let (x, z, out) = match side {
            0 => (hx0 + (hx1 - hx0) * t, hz0, -Z),
            1 => (hx1, hz0 + (hz1 - hz0) * t, X),
            2 => (hx0 + (hx1 - hx0) * t, hz1, Z),
            _ => (hx0, hz0 + (hz1 - hz0) * t, -X),
        };
        let ax = axes_yaw_tilt(rng.range(-0.4, 0.4), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
        add_obox(&mut solid.mesh, Vec3::new(x, l.ceiling_y - 0.2, z) - out * 0.3, ax, [rng.range(0.4, 0.9), 0.25, rng.range(0.3, 0.6)], &concrete);
    }

    // 12. 從洞口垂下來的根和藤（地面的洞口邊、豎井裡、屋頂破口）
    for k in 0..24 {
        let side = k % 4;
        let t = rng.range(0.05, 0.95);
        let (x, z, inward, along) = match side {
            0 => (hx0 + (hx1 - hx0) * t, hz0, Z, X),
            1 => (hx1, hz0 + (hz1 - hz0) * t, -X, Z),
            2 => (hx0 + (hx1 - hx0) * t, hz1, -Z, X),
            _ => (hx0, hz0 + (hz1 - hz0) * t, X, Z),
        };
        let (y, length) = match k / 8 {
            0 => (l.surface_y, rng.range(1.5, 3.0)),
            1 => (l.surface_y - rng.range(2.0, 4.5), rng.range(1.5, 3.5)),
            _ => (l.ceiling_y, rng.range(3.0, 8.0)),
        };
        add_vine(plants, rng, Vec3::new(x, y, z) + inward * 0.06, inward, along, length);
    }

    // 13. 探索點：冷卻池邊（牠會自己來這裡繁殖，就在洞口下來的旁邊）；躲藏點：西邊的走道
    let ez = hcz + 4.0;
    solid.marks.push(Landmark {
        at: Vec3::new(px0 + 1.7, l.rim_y + 0.6, ez),
        look: Vec3::new(px0, l.water_y + 0.6, ez),
        kind: 5,
    });
    for &dz in &[-14.0f32, 12.0, 24.0] {
        solid.shelters.push(Shelter { at: Vec3::new(rx0 + 6.0, l.floor_y + 3.0, hcz + dz), kind: 2 });
    }
}
