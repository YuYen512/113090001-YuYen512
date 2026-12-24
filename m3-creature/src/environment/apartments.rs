//! 蘇聯式公寓社區（參考普里皮亞季）：一排排預鑄板的公寓大樓，窗戶一格一格，前面有陽台。
//!
//! 人類離開幾十年之後：
//!   - 窗戶的玻璃全破了，只剩少數幾個爛掉的木頭窗框
//!   - 一端的頂樓塌了幾層，露出裡面的房間
//!   - 室內的油漆一塊塊剝落，地上有瓦礫、倒下的衣櫃、生鏽的床架、桌椅
//!   - 屋頂和陽台上長出了小樹，一樓的房間裡也冒出樹苗

use super::overgrowth::build_tree_on;
use super::{add_beam, add_obox, axes_yaw_tilt, ground_height, scale3};
use super::{BoxCollider, EnvironmentConfig, Landmark, Solid, Surface, KIND_CONCRETE, KIND_METAL, KIND_PAINT};
use crate::hyphae::Rng;
use crate::math::Vec3;
use crate::mesh::Mesh;

const UP: Vec3 = Vec3 { x: 0.0, y: 1.0, z: 0.0 };
/// 一格窗戶（一個開間）的寬度、一層樓的高度、大樓的深度（公尺）
const BAY: f32 = 3.2;
const FLOOR_H: f32 = 2.8;

/// 一棟公寓
pub struct Block {
    pub x: f32,
    pub z: f32,
    /// 長邊的朝向（度）
    pub yaw_deg: f32,
    /// 長邊有幾格窗戶
    pub bays: usize,
    pub floors: usize,
    /// 屋頂上有沒有大型標語的鐵架（像普里皮亞季的波利西亞飯店）
    pub sign: bool,
}

/// 這棟樓在地圖上大概占多大（給種樹的時候避開用）：(x, z, 半徑)
pub fn footprint(b: &Block) -> (f32, f32, f32) {
    let len = b.bays as f32 * BAY;
    (b.x, b.z, (len * len + 14.0 * 14.0).sqrt() * 0.5 + 4.0)
}

pub fn build(cfg: &EnvironmentConfig, solid: &mut Solid, plants: &mut Mesh) {
    // 公寓用自己的亂數，不會讓其他東西（樹、圍欄、冷卻池）跟著改變
    let mut rng = Rng(cfg.seed.wrapping_mul(7919).max(1));
    for b in &cfg.apartments {
        build_block(cfg, b, &mut rng, solid, plants);
    }
}

fn build_block(cfg: &EnvironmentConfig, b: &Block, rng: &mut Rng, solid: &mut Solid, plants: &mut Mesh) {
    let len = b.bays as f32 * BAY;
    let dep = if b.sign { 15.0 } else { 12.0 };
    let ax = axes_yaw_tilt(b.yaw_deg.to_radians(), 0.0, 0.0);
    // 地面高低不平：用四個角裡最低的地方當地基，地基埋進土裡一點
    let mut base_y = f32::MAX;
    for (sx, sz) in [(-0.5f32, -0.5f32), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (0.0, 0.0)] {
        let p = Vec3::new(b.x, 0.0, b.z) + ax[0] * (sx * len) + ax[2] * (sz * dep);
        base_y = base_y.min(ground_height(cfg, p.x, p.z));
    }
    base_y -= 0.3;
    let at = |lx: f32, ly: f32, lz: f32| Vec3::new(b.x, base_y, b.z) + ax[0] * lx + UP * ly + ax[2] * lz;
    let boxy = |m: &mut Mesh, lx: f32, ly: f32, lz: f32, half: [f32; 3], s: &Surface| add_obox(m, at(lx, ly, lz), ax, half, s);

    // 顏色：灰白的預鑄板，每棟有點不一樣；室內的油漆是褪色的淡藍、淡綠、米色、淡粉
    let tint = rng.range(0.85, 1.05);
    let panel = Surface { color: scale3([0.5, 0.49, 0.46], tint), moss: 0.35, kind: KIND_CONCRETE };
    let slab_s = Surface { color: scale3([0.42, 0.41, 0.39], tint), moss: 0.45, kind: KIND_CONCRETE };
    let paints = [[0.42, 0.52, 0.55], [0.45, 0.53, 0.43], [0.6, 0.54, 0.42], [0.58, 0.46, 0.43], [0.5, 0.5, 0.52]];
    // 室內比外面暗（光只從窗戶進來），所以顏色先壓暗
    let paint = |rng: &mut Rng| Surface { color: scale3(paints[(rng.next_f32() * 5.0) as usize % 5], rng.range(0.5, 0.65)), moss: 0.15, kind: KIND_PAINT };

    // 塌掉的那一端：最外面幾格的上面幾層不見了
    let cut_end = if rng.next_f32() < 0.5 { -1.0 } else { 1.0 };
    let cut_bays = if b.floors >= 5 { 2 + (rng.next_f32() * 3.0) as usize } else { 1 };
    let cut_floors = ((b.floors as f32) * rng.range(0.25, 0.5)).round() as usize;
    // 第 i 格（0 ~ bays-1）還剩幾層
    let floors_at = |i: usize| -> usize {
        let from_end = if cut_end > 0.0 { b.bays - 1 - i } else { i };
        if from_end < cut_bays { b.floors - cut_floors + (from_end * 7 % 2).min(cut_floors) } else { b.floors }
    };
    let bay_x = |i: usize| -len * 0.5 + (i as f32 + 0.5) * BAY;

    // 1. 樓板：每一層一片（照每一格剩幾層，連續的一段一起蓋）
    for f in 0..=b.floors {
        let mut i = 0;
        while i < b.bays {
            if floors_at(i) < f {
                i += 1;
                continue;
            }
            let start = i;
            while i < b.bays && floors_at(i) >= f {
                i += 1;
            }
            let (x0, x1) = (-len * 0.5 + start as f32 * BAY, -len * 0.5 + i as f32 * BAY);
            boxy(&mut solid.mesh, (x0 + x1) * 0.5, f as f32 * FLOOR_H + 0.12, 0.0, [(x1 - x0) * 0.5, 0.12, dep * 0.5], &slab_s);
        }
    }

    // 2. 長邊的外牆：窗戶之間的柱子（直的）+ 窗戶上下的牆（橫的），中間空出來的就是窗戶
    for side in [-1.0f32, 1.0] {
        let lz = side * (dep * 0.5 - 0.15);
        for i in 0..=b.bays {
            let fl = floors_at(i.min(b.bays - 1)).min(floors_at(i.saturating_sub(1)));
            let h = fl as f32 * FLOOR_H + 0.6;
            let x = -len * 0.5 + i as f32 * BAY;
            boxy(&mut solid.mesh, x, h * 0.5, lz, [0.45, h * 0.5, 0.15], &panel);
        }
        for f in 0..=b.floors {
            // 每一層窗戶下面那一條牆（含上一層窗戶上方），一格一格蓋，偶爾少一塊（掉下來了）
            let (y0, y1) = if f == 0 { (0.0, 1.0) } else { (f as f32 * FLOOR_H - 0.5, f as f32 * FLOOR_H + if f == b.floors { 0.6 } else { 1.0 }) };
            for i in 0..b.bays {
                let fl = floors_at(i);
                if fl < f || (f > 0 && f < fl && rng.next_f32() < 0.08) {
                    continue;
                }
                let top = if f == fl { f as f32 * FLOOR_H + 0.6 } else { y1 };
                boxy(&mut solid.mesh, bay_x(i), (y0 + top) * 0.5, lz, [BAY * 0.5, (top - y0) * 0.5, 0.14], &panel);
            }
        }
    }
    // 2b. 牆腳的瓦礫（掉下來的牆板碎塊、陽台碎片）和幾塊歪掉快掉下來的牆板
    let rubble = Surface { color: scale3([0.42, 0.41, 0.39], tint), moss: 0.45, kind: KIND_CONCRETE };
    for side in [-1.0f32, 1.0] {
        for _ in 0..b.bays {
            let p = at(rng.range(-len * 0.5, len * 0.5), rng.range(0.1, 0.5), side * (dep * 0.5 + rng.range(0.5, 4.0)));
            let a = axes_yaw_tilt(rng.range(0.0, std::f32::consts::TAU), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
            let k = rng.range(0.2, 0.8);
            add_obox(&mut solid.mesh, p, a, [k * 1.5, k * 0.35, k], &rubble);
        }
        for _ in 0..(b.bays / 5).max(1) {
            let i = (rng.next_f32() * b.bays as f32) as usize % b.bays;
            let f = 1 + (rng.next_f32() * (floors_at(i).max(2) - 1) as f32) as usize;
            let t = axes_yaw_tilt(b.yaw_deg.to_radians(), side * rng.range(0.2, 0.5), rng.range(-0.2, 0.2));
            let p = at(bay_x(i), f as f32 * FLOOR_H + 0.2, side * (dep * 0.5 + 0.45));
            add_obox(&mut solid.mesh, p, t, [BAY * 0.45, 0.6, 0.12], &panel);
        }
    }
    // 3. 兩端的山牆（實心）
    for (end, i) in [(-1.0f32, 0usize), (1.0, b.bays - 1)] {
        let h = floors_at(i) as f32 * FLOOR_H + 0.6;
        boxy(&mut solid.mesh, end * (len * 0.5 - 0.15), h * 0.5, 0.0, [0.15, h * 0.5, dep * 0.5], &panel);
    }
    // 4. 室內的牆（油漆剝落）：中間一道長牆，每三格一道隔間牆
    for i in 0..b.bays {
        let h = floors_at(i) as f32 * FLOOR_H;
        let s = paint(rng);
        boxy(&mut solid.mesh, bay_x(i), h * 0.5, 0.0, [BAY * 0.5, h * 0.5, 0.1], &s);
        if i % 3 == 0 && i > 0 {
            let x = -len * 0.5 + i as f32 * BAY;
            let h2 = floors_at(i).min(floors_at(i - 1)) as f32 * FLOOR_H;
            boxy(&mut solid.mesh, x, h2 * 0.5, 0.0, [0.1, h2 * 0.5, dep * 0.5 - 0.3], &s);
        }
    }

    // 5. 陽台（正面）：每隔幾格一整排，從二樓到頂樓；有些已經掉了
    let rust = Surface { color: [0.3, 0.17, 0.09], moss: 0.2, kind: KIND_METAL };
    let mut balcony_cols = Vec::new();
    for i in (1..b.bays).step_by(3) {
        balcony_cols.push(i);
        let x = bay_x(i);
        for f in 1..floors_at(i) {
            if rng.next_f32() < 0.1 {
                continue; // 這一層的陽台掉下去了
            }
            let y = f as f32 * FLOOR_H;
            let lz = dep * 0.5 + 0.6;
            boxy(&mut solid.mesh, x, y + 0.08, lz, [BAY * 0.48, 0.08, 0.6], &slab_s);
            // 欄杆：預鑄板或生鏽的鐵欄杆
            if f % 2 == 0 {
                boxy(&mut solid.mesh, x, y + 0.6, lz + 0.55, [BAY * 0.48, 0.45, 0.05], &panel);
            } else {
                add_beam(&mut solid.mesh, at(x - BAY * 0.48, y + 1.0, lz + 0.55), at(x + BAY * 0.48, y + 1.0, lz + 0.55), 0.06, &rust);
                for k in 0..6 {
                    let px = x - BAY * 0.45 + k as f32 * BAY * 0.18;
                    add_beam(&mut solid.mesh, at(px, y + 0.15, lz + 0.55), at(px, y + 1.0, lz + 0.55), 0.04, &rust);
                }
            }
            // 陽台上長出的小樹
            if rng.next_f32() < 0.06 {
                let p = at(x + rng.range(-1.0, 1.0), y + 0.16, lz);
                let h = rng.range(1.6, 2.6);
                build_tree_on(cfg, rng, solid, plants, p.x, p.y, p.z, h, 0.7, 0.4);
            }
        }
        // 碰撞：這一整排陽台
        let top = floors_at(i) as f32 * FLOOR_H;
        solid.boxes.push(BoxCollider { center: at(x, top * 0.5 + FLOOR_H * 0.5, dep * 0.5 + 0.6), axes: ax, half: [BAY * 0.5, top * 0.5 - FLOOR_H * 0.5 + 0.6, 0.65] });
    }
    // 6. 背面的入口雨遮
    for i in (1..b.bays).step_by(6) {
        boxy(&mut solid.mesh, bay_x(i), 2.6, -dep * 0.5 - 1.0, [1.6, 0.1, 1.0], &slab_s);
    }

    // 7. 還剩下的爛木頭窗框（低樓層、少數幾個）
    let wood = Surface { color: [0.2, 0.15, 0.1], moss: 0.3, kind: KIND_CONCRETE };
    for side in [-1.0f32, 1.0] {
        for f in 0..3.min(b.floors) {
            for i in 0..b.bays {
                if floors_at(i) <= f || rng.next_f32() > 0.15 {
                    continue;
                }
                let (x, y0, y1) = (bay_x(i), f as f32 * FLOOR_H + 1.0, f as f32 * FLOOR_H + 2.3);
                let lz = side * (dep * 0.5 - 0.15);
                add_beam(&mut solid.mesh, at(x, y0, lz), at(x, y1, lz), 0.07, &wood);
                add_beam(&mut solid.mesh, at(x - 1.1, y0 + 0.9, lz), at(x + 1.1, y0 + 0.9 + rng.range(-0.15, 0.15), lz), 0.06, &wood);
            }
        }
    }

    // 8. 室內的廢墟：一樓和二樓的一些房間（從破窗看得到）
    for f in 0..2.min(b.floors) {
        for room in 0..b.bays / 3 {
            if rng.next_f32() < 0.35 {
                continue;
            }
            let cx = -len * 0.5 + (room as f32 * 3.0 + 1.5) * BAY;
            let side = if rng.next_f32() < 0.5 { -1.0 } else { 1.0 };
            let cz = side * dep * 0.25;
            let y = f as f32 * FLOOR_H + 0.24;
            furnish(&mut solid.mesh, rng, &at, ax, cx, y, cz, side);
            // 一樓偶爾有一棵從地板裂縫長出來的樹苗
            if f == 0 && rng.next_f32() < 0.3 {
                let p = at(cx + rng.range(-2.5, 2.5), y, cz + side * 1.2);
                let h = rng.range(1.4, 2.2);
                build_tree_on(cfg, rng, solid, plants, p.x, p.y, p.z, h, 0.8, 0.3);
            }
        }
    }

    // 9. 屋頂：小樹、（飯店）標語鐵架
    let roof = b.floors as f32 * FLOOR_H + 0.24;
    for _ in 0..(1 + (rng.next_f32() * 3.0) as usize) {
        let i = (rng.next_f32() * b.bays as f32) as usize % b.bays;
        if floors_at(i) < b.floors {
            continue;
        }
        let p = at(bay_x(i), roof, rng.range(-dep * 0.3, dep * 0.3));
        let h = rng.range(2.0, 3.5);
                build_tree_on(cfg, rng, solid, plants, p.x, p.y, p.z, h, 0.6, 0.5);
    }
    if b.sign {
        // 一排大字的鐵架（字已經掉光，只剩框架）
        let (w, h) = (len * 0.7, 4.0);
        let lz = dep * 0.2;
        let y0 = roof;
        add_beam(&mut solid.mesh, at(-w * 0.5, y0 + h, lz), at(w * 0.5, y0 + h, lz), 0.18, &rust);
        add_beam(&mut solid.mesh, at(-w * 0.5, y0 + 0.5, lz), at(w * 0.5, y0 + 0.5, lz), 0.18, &rust);
        let n = 14;
        for k in 0..=n {
            let x = -w * 0.5 + w * k as f32 / n as f32;
            add_beam(&mut solid.mesh, at(x, y0, lz), at(x, y0 + h, lz), 0.14, &rust);
            if k < n {
                let x2 = -w * 0.5 + w * (k + 1) as f32 / n as f32;
                add_beam(&mut solid.mesh, at(x, y0 + 0.5, lz), at(x2, y0 + h, lz), 0.08, &rust);
            }
            // 斜撐
            add_beam(&mut solid.mesh, at(x, y0 + h * 0.7, lz), at(x, y0, lz - 2.2), 0.1, &rust);
        }
        solid.boxes.push(BoxCollider { center: at(0.0, y0 + h * 0.5, lz - 0.6), axes: ax, half: [w * 0.5, h * 0.5, 1.4] });
    }

    // 碰撞：大樓本體（完整的部分 + 塌掉那一端比較矮的部分）
    let cut_len = cut_bays as f32 * BAY;
    let full_len = len - cut_len;
    let full_c = -cut_end * cut_len * 0.5;
    let hf = b.floors as f32 * FLOOR_H + 0.6;
    solid.boxes.push(BoxCollider { center: at(full_c, hf * 0.5, 0.0), axes: ax, half: [full_len * 0.5, hf * 0.5, dep * 0.5] });
    let hc = (b.floors - cut_floors + 1) as f32 * FLOOR_H + 0.6;
    solid.boxes.push(BoxCollider { center: at(cut_end * (len * 0.5 - cut_len * 0.5), hc * 0.5, 0.0), axes: ax, half: [cut_len * 0.5, hc * 0.5, dep * 0.5] });

    // 探索點：屋頂上、正面陽台前面（生物會飛來停一下）
    let mid = (balcony_cols.len() / 2).min(balcony_cols.len().saturating_sub(1));
    solid.marks.push(Landmark { at: at(full_c * 0.5, roof + 2.0, 0.0), look: at(full_c * 0.5 + 10.0, roof, dep), kind: 3 });
    if let Some(&i) = balcony_cols.get(mid) {
        let y = 2.0 * FLOOR_H + 1.0;
        solid.marks.push(Landmark { at: at(bay_x(i), y, dep * 0.5 + 4.5), look: at(bay_x(i), y, 0.0), kind: 3 });
    }
}

/// 一間廢棄房間裡的東西：瓦礫、生鏽的床架、倒下的衣櫃、桌椅、窗下的暖氣片、掉下來的天花板
#[allow(clippy::too_many_arguments)]
fn furnish(m: &mut Mesh, rng: &mut Rng, at: &dyn Fn(f32, f32, f32) -> Vec3, ax: [Vec3; 3], cx: f32, y: f32, cz: f32, side: f32) {
    // 室內的東西都比較暗（光只從窗戶進來）
    let wood = Surface { color: scale3([0.27, 0.19, 0.12], rng.range(0.55, 0.75)), moss: 0.25, kind: KIND_CONCRETE };
    let metal = Surface { color: [0.2, 0.12, 0.07], moss: 0.15, kind: KIND_METAL };
    let rubble = Surface { color: [0.28, 0.27, 0.25], moss: 0.3, kind: KIND_CONCRETE };
    let cloth = Surface { color: scale3([0.3, 0.26, 0.2], rng.range(0.55, 0.75)), moss: 0.4, kind: KIND_CONCRETE };
    let tilted = |rng: &mut Rng, yaw: f32| {
        let t = axes_yaw_tilt(yaw, rng.range(-0.25, 0.25), rng.range(-0.25, 0.25));
        // 換到這棟樓的方向
        [rot(ax, t[0]), rot(ax, t[1]), rot(ax, t[2])]
    };
    // 地上的瓦礫、剝落的灰泥
    for _ in 0..(4 + (rng.next_f32() * 4.0) as usize) {
        let p = at(cx + rng.range(-4.0, 4.0), y + 0.05, cz + rng.range(-2.0, 2.0));
        let yaw = rng.range(0.0, std::f32::consts::TAU);
        let a = tilted(rng, yaw);
        let s = rng.range(0.1, 0.35);
        add_obox(m, p, a, [s * 1.5, s * 0.5, s], &rubble);
    }
    // 窗下的暖氣片
    let wz = cz + side * 2.6;
    let rx = cx + rng.range(-3.0, 3.0);
    add_obox(m, at(rx, y + 0.45, wz), ax, [0.5, 0.3, 0.06], &metal);
    match (rng.next_f32() * 4.0) as usize {
        0 => {
            // 生鏽的鐵床架，床墊爛掉塌下來
            let bx = cx + rng.range(-2.5, 2.5);
            for (dx, dz) in [(-0.95f32, -0.45f32), (0.95, -0.45), (0.95, 0.45), (-0.95, 0.45)] {
                add_beam(m, at(bx + dx, y, cz + dz), at(bx + dx, y + 0.5, cz + dz), 0.05, &metal);
            }
            add_obox(m, at(bx, y + 0.42, cz), tilted(rng, 0.0), [1.0, 0.08, 0.48], &cloth);
        }
        1 => {
            // 倒下的衣櫃
            let a = axes_yaw_tilt(0.0, 0.0, 1.45);
            add_obox(m, at(cx + rng.range(-2.0, 2.0), y + 0.32, cz), [rot(ax, a[0]), rot(ax, a[1]), rot(ax, a[2])], [1.0, 0.3, 0.55], &wood);
        }
        2 => {
            // 桌子和翻倒的椅子
            let tx = cx + rng.range(-2.0, 2.0);
            add_obox(m, at(tx, y + 0.72, cz), ax, [0.6, 0.03, 0.4], &wood);
            for (dx, dz) in [(-0.55f32, -0.35f32), (0.55, -0.35), (0.55, 0.35), (-0.55, 0.35)] {
                add_beam(m, at(tx + dx, y, cz + dz), at(tx + dx, y + 0.72, cz + dz), 0.05, &wood);
            }
            add_obox(m, at(tx + 1.1, y + 0.2, cz + 0.4), tilted(rng, 0.8), [0.22, 0.03, 0.22], &wood);
        }
        _ => {
            // 掉下來的一大塊天花板，斜斜的靠在地上
            let a = axes_yaw_tilt(0.0, rng.range(-0.15, 0.15), rng.range(0.35, 0.6));
            add_obox(m, at(cx + rng.range(-1.5, 1.5), y + 0.7, cz), [rot(ax, a[0]), rot(ax, a[1]), rot(ax, a[2])], [1.4, 0.1, 1.1], &rubble);
        }
    }
}

/// 把「這棟樓自己的座標」裡的方向 v 換成世界座標
fn rot(ax: [Vec3; 3], v: Vec3) -> Vec3 {
    ax[0] * v.x + ax[1] * v.y + ax[2] * v.z
}
