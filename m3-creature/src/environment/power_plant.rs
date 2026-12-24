//! 核電廠（參考車諾比核電廠的照片）：在世界的南邊，離北邊的住宅區大約 400 公尺。
//!
//!   - 長長的汽輪機廠房：白色預鑄板，牆上一條條橫的窗帶
//!   - 四座反應爐大樓排在廠房北側；1、2 號之間、3、4 號之間各有一支紅白相間的通風煙囪，
//!     3、4 號那支外面包著方形的鐵架
//!   - 4 號反應爐被巨大的銀色拱頂（新安全圍阻體）罩住，表面有一道道肋條
//!   - 行政大樓（用公寓的做法蓋，在 apartments 的清單裡）和架高的空中走廊
//!   - 高壓電塔和電線、紅白色的塔式起重機

use super::overgrowth::add_tube;
use super::{add_beam, add_obox, axes_yaw_tilt, ground_height};
use crate::hyphae::Rng;
use crate::mesh::Mesh;
use super::{BoxCollider, EnvironmentConfig, Landmark, Solid, Surface, KIND_CONCRETE, KIND_METAL};
use crate::math::Vec3;
use std::f32::consts::{PI, TAU};

const UP: Vec3 = Vec3 { x: 0.0, y: 1.0, z: 0.0 };
const AXES: [Vec3; 3] = [Vec3 { x: 1.0, y: 0.0, z: 0.0 }, UP, Vec3 { x: 0.0, y: 0.0, z: 1.0 }];

/// 核電廠各部分的位置（給種樹的時候避開用）：(x, z, 半徑)
pub fn keep_out(cfg: &EnvironmentConfig) -> Vec<(f32, f32, f32)> {
    let (px, pz) = cfg.plant;
    let mut v: Vec<(f32, f32, f32)> = (0..9).map(|i| (px - 120.0 + i as f32 * 30.0, pz - 25.0, 34.0)).collect();
    v.push((px + 95.0, pz, 60.0)); // 拱頂
    v.push((px + 40.0, pz + 35.0, 12.0)); // 起重機
    for k in 0..5 {
        v.push((px + 160.0 + k as f32 * 35.0, pz - 35.0 + k as f32 * 12.0, 8.0)); // 電塔
    }
    v
}

/// 輻射源（給檢視器算「這裡的輻射有多強」，真菌靠輻射發光）：(位置, 強度, 範圍半徑)
/// 使用者的設定：牠會發光，是因為和牠共生的真菌會發光；真菌的能量來源是輻射。
///   4 號反應爐（拱頂下面）最強，1～3 號反應爐次之，汽輪機廠房一點點
pub fn radiation_sources(cfg: &EnvironmentConfig) -> Vec<(Vec3, f32, f32)> {
    let (px, pz) = cfg.plant;
    let g = |x: f32, z: f32| ground_height(cfg, x, z);
    let mut v = vec![(Vec3::new(px + 95.0, g(px + 95.0, pz) + 10.0, pz), 1.0, 85.0)];
    for &x in &[px - 100.0, px - 45.0, px + 15.0] {
        v.push((Vec3::new(x, g(x, pz) + 20.0, pz), 0.45, 50.0));
    }
    v.push((Vec3::new(px - 10.0, g(px - 10.0, pz - 42.0) + 10.0, pz - 42.0), 0.25, 70.0));
    v
}

/// 一塊範圍裡最低的地面高度（大建築的地基要埋到這裡，才不會有一角浮在空中）
fn low_ground(cfg: &EnvironmentConfig, x: f32, z: f32, hx: f32, hz: f32) -> f32 {
    let mut g = f32::MAX;
    for i in 0..=4 {
        for j in 0..=4 {
            let (sx, sz) = (x - hx + 2.0 * hx * i as f32 / 4.0, z - hz + 2.0 * hz * j as f32 / 4.0);
            g = g.min(ground_height(cfg, sx, sz));
        }
    }
    g - 0.5
}

pub fn build(cfg: &EnvironmentConfig, solid: &mut Solid) {
    let (px, pz) = cfg.plant;
    let white = Surface { color: [0.62, 0.62, 0.6], moss: 0.12, kind: KIND_CONCRETE };
    let grey = Surface { color: [0.5, 0.5, 0.49], moss: 0.15, kind: KIND_CONCRETE };
    let band = Surface { color: [0.17, 0.2, 0.22], moss: 0.0, kind: KIND_CONCRETE };
    let roof = Surface { color: [0.33, 0.32, 0.31], moss: 0.3, kind: KIND_CONCRETE };

    // 一棟方盒子建築：本體 + 每一面的橫窗帶 + 屋頂
    let building = |solid: &mut Solid, cx: f32, cz: f32, hx: f32, h: f32, hz: f32, bands: &[f32], s: &Surface| {
        let g = low_ground(cfg, cx, cz, hx, hz);
        add_obox(&mut solid.mesh, Vec3::new(cx, g + h * 0.5, cz), AXES, [hx, h * 0.5, hz], s);
        add_obox(&mut solid.mesh, Vec3::new(cx, g + h + 0.15, cz), AXES, [hx - 0.4, 0.15, hz - 0.4], &roof);
        for &t in bands {
            let y = g + h * t;
            add_obox(&mut solid.mesh, Vec3::new(cx, y, cz + hz), AXES, [hx - 1.0, 0.9, 0.12], &band);
            add_obox(&mut solid.mesh, Vec3::new(cx, y, cz - hz), AXES, [hx - 1.0, 0.9, 0.12], &band);
            add_obox(&mut solid.mesh, Vec3::new(cx + hx, y, cz), AXES, [0.12, 0.9, hz - 1.0], &band);
            add_obox(&mut solid.mesh, Vec3::new(cx - hx, y, cz), AXES, [0.12, 0.9, hz - 1.0], &band);
        }
        solid.boxes.push(BoxCollider { center: Vec3::new(cx, g + h * 0.5, cz), axes: AXES, half: [hx, h * 0.5, hz] });
        g
    };
    let mut rng = Rng(cfg.seed.wrapping_mul(104_729).max(1));
    let mut ruined = |solid: &mut Solid, cx: f32, cz: f32, hx: f32, h: f32, hz: f32, s: &Surface| {
        let g = low_ground(cfg, cx, cz, hx, hz);
        damage(&mut solid.mesh, &mut rng, Vec3::new(cx, g, cz), hx, h, hz, s);
    };

    // 1. 汽輪機廠房：240 公尺長，在反應爐南邊
    let hall_z = pz - 42.0;
    let g = building(solid, px - 10.0, hall_z, 120.0, 30.0, 22.0, &[0.35, 0.62, 0.86], &white);
    ruined(solid, px - 10.0, hall_z, 120.0, 30.0, 22.0, &white);
    // 牆上的直條（預鑄板的接縫柱）
    for i in 0..=20 {
        let x = px - 130.0 + i as f32 * 12.0;
        for side in [-1.0f32, 1.0] {
            add_obox(&mut solid.mesh, Vec3::new(x, g + 15.0, hall_z + side * 22.2), AXES, [0.4, 15.0, 0.2], &grey);
        }
    }
    solid.marks.push(Landmark { at: Vec3::new(px - 10.0, g + 33.0, hall_z), look: Vec3::new(px - 10.0, g, pz + 100.0), kind: 3 });

    // 2. 反應爐大樓 1～3 號（4 號在拱頂下面）：方方高高的，上面還有一層比較小的
    for &x in &[px - 100.0, px - 45.0, px + 15.0] {
        let g = building(solid, x, pz, 22.0, 42.0, 20.0, &[0.3, 0.55, 0.8], &white);
        ruined(solid, x, pz, 22.0, 42.0, 20.0, &white);
        add_obox(&mut solid.mesh, Vec3::new(x + 3.0, g + 47.0, pz - 2.0), AXES, [14.0, 5.0, 13.0], &grey);
        // 側面一座比較低的附屬建築
        building(solid, x, pz + 26.0, 16.0, 14.0, 6.0, &[0.6], &grey);
        ruined(solid, x, pz + 26.0, 16.0, 14.0, 6.0, &grey);
    }

    // 3. 紅白相間的通風煙囪：1、2 號之間（細的），3、4 號之間（粗的，外面包著方形鐵架）
    let red = Surface { color: [0.52, 0.14, 0.11], moss: 0.0, kind: KIND_CONCRETE };
    let stripe_white = Surface { color: [0.72, 0.71, 0.69], moss: 0.0, kind: KIND_CONCRETE };
    let steel = Surface { color: [0.4, 0.4, 0.4], moss: 0.0, kind: KIND_METAL };
    for (k, &(x, h, r)) in [(px - 72.0, 100.0f32, 2.2f32), (px + 45.0, 110.0, 3.2)].iter().enumerate() {
        let z = pz - 2.0;
        let g = ground_height(cfg, x, z) - 0.5;
        let n = 10;
        for i in 0..n {
            let (y0, y1) = (g + h * i as f32 / n as f32, g + h * (i + 1) as f32 / n as f32);
            let rr = |y: f32| r * (1.15 - 0.3 * (y - g) / h);
            // 一段紅、一段白
            let s = if i % 2 == 1 { &red } else { &stripe_white };
            add_tube(&mut solid.mesh, &[Vec3::new(x, y0, z), Vec3::new(x, y1, z)], &[rr(y0), rr(y1)], 12, s);
        }
        solid.boxes.push(BoxCollider { center: Vec3::new(x, g + h * 0.5, z), axes: AXES, half: [r + 1.0, h * 0.5, r + 1.0] });
        if k == 1 {
            // 方形鐵架：四根角柱往上收窄，每一層有橫桿和交叉的斜撐
            let levels = 11;
            let half_at = |t: f32| 8.0 - 3.5 * t;
            let corner = |t: f32, cx: f32, cz: f32| Vec3::new(x + cx * half_at(t), g + h * 0.92 * t, z + cz * half_at(t));
            let corners = [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)];
            for l in 0..levels {
                let (t0, t1) = (l as f32 / levels as f32, (l + 1) as f32 / levels as f32);
                for c in 0..4 {
                    let (a, b) = (corners[c], corners[(c + 1) % 4]);
                    add_beam(&mut solid.mesh, corner(t0, a.0, a.1), corner(t1, a.0, a.1), 0.45, &steel);
                    add_beam(&mut solid.mesh, corner(t1, a.0, a.1), corner(t1, b.0, b.1), 0.3, &steel);
                    add_beam(&mut solid.mesh, corner(t0, a.0, a.1), corner(t1, b.0, b.1), 0.18, &steel);
                    add_beam(&mut solid.mesh, corner(t0, b.0, b.1), corner(t1, a.0, a.1), 0.18, &steel);
                }
            }
            solid.boxes.push(BoxCollider { center: Vec3::new(x, g + h * 0.46, z), axes: AXES, half: [8.2, h * 0.46, 8.2] });
        }
    }

    // 4. 新安全圍阻體：罩住 4 號反應爐的巨大拱頂（拱的方向是南北向）
    let (ax, az) = (px + 95.0, pz);
    let (span, height, length) = (96.0f32, 62.0f32, 64.0f32);
    let g = low_ground(cfg, ax, az, span * 0.5, length * 0.5);
    let silver = Surface { color: [0.66, 0.68, 0.7], moss: 0.0, kind: KIND_CONCRETE };
    let rib = Surface { color: [0.48, 0.5, 0.52], moss: 0.0, kind: KIND_METAL };
    let end_wall = Surface { color: [0.55, 0.56, 0.57], moss: 0.0, kind: KIND_CONCRETE };
    // 拱的剖面：比半圓再尖一點（上面比較高）
    let segs = 28;
    let prof = |i: usize| -> (f32, f32) {
        let th = PI * i as f32 / segs as f32;
        (ax - th.cos() * span * 0.5, g + th.sin().powf(0.85) * height)
    };
    {
        let m = &mut solid.mesh;
        let base = m.positions.len() as u32;
        for i in 0..=segs {
            let (x, y) = prof(i);
            let th = PI * i as f32 / segs as f32;
            let n = Vec3::new(-th.cos(), th.sin(), 0.0).normalize_or(UP);
            for zz in [az - length * 0.5, az + length * 0.5] {
                m.add_vertex_full(Vec3::new(x, y, zz), n, [0.0, KIND_CONCRETE], 0.0, silver.color);
            }
        }
        for i in 0..segs as u32 {
            let a = base + i * 2;
            m.add_tri(a, a + 2, a + 3);
            m.add_tri(a, a + 3, a + 1);
        }
        // 兩端的牆（扇形）
        for (k, zz) in [az - length * 0.5, az + length * 0.5].into_iter().enumerate() {
            let n = Vec3::new(0.0, 0.0, if k == 0 { -1.0 } else { 1.0 });
            let c = m.add_vertex_full(Vec3::new(ax, g, zz), n, [0.0, KIND_CONCRETE], 0.0, end_wall.color);
            let first = m.positions.len() as u32;
            for i in 0..=segs {
                let (x, y) = prof(i);
                m.add_vertex_full(Vec3::new(x, y - 0.5, zz + n.z * 0.3), n, [0.0, KIND_CONCRETE], 0.0, end_wall.color);
            }
            for i in 0..segs as u32 {
                m.add_tri(c, first + i, first + i + 1);
            }
        }
    }
    // 肋條：沿著拱一道一道，表面再加幾條縱向的
    for r in 0..=8 {
        let zz = az - length * 0.5 + length * r as f32 / 8.0;
        for i in 0..segs {
            let ((x0, y0), (x1, y1)) = (prof(i), prof(i + 1));
            let out = |x: f32, y: f32| {
                let d = Vec3::new(x - ax, (y - g) * 0.6, 0.0).normalize_or(UP);
                Vec3::new(x, y, zz) + d * 0.6
            };
            add_beam(&mut solid.mesh, out(x0, y0), out(x1, y1), 0.7, &rib);
        }
    }
    for i in (2..segs).step_by(4) {
        let (x, y) = prof(i);
        add_beam(&mut solid.mesh, Vec3::new(x, y + 0.5, az - length * 0.5), Vec3::new(x, y + 0.5, az + length * 0.5), 0.5, &rib);
    }
    // 碰撞：用三個疊起來、越上面越窄的方塊包住拱頂
    for (k, w) in [(0usize, 0.5f32), (1, 0.4), (2, 0.25)] {
        let (y0, y1) = (g + height * k as f32 / 3.0, g + height * (k + 1) as f32 / 3.0);
        solid.boxes.push(BoxCollider { center: Vec3::new(ax, (y0 + y1) * 0.5, az), axes: AXES, half: [span * w, (y1 - y0) * 0.5, length * 0.5] });
    }

    // 5. 架高的空中走廊：從行政大樓（西邊）連到 1 號反應爐
    let (x0, x1, cz) = (px - 160.0, px - 122.0, pz + 8.0);
    let y = ground_height(cfg, (x0 + x1) * 0.5, cz) + 9.0;
    add_obox(&mut solid.mesh, Vec3::new((x0 + x1) * 0.5, y, cz), AXES, [(x1 - x0) * 0.5, 1.6, 2.0], &white);
    add_obox(&mut solid.mesh, Vec3::new((x0 + x1) * 0.5, y + 0.3, cz), AXES, [(x1 - x0) * 0.5 - 0.5, 0.6, 2.1], &band);
    for k in 0..4 {
        let x = x0 + 4.0 + k as f32 * 10.0;
        let gg = ground_height(cfg, x, cz) - 0.3;
        add_obox(&mut solid.mesh, Vec3::new(x, (gg + y) * 0.5, cz), AXES, [0.6, (y - gg) * 0.5, 0.6], &grey);
    }
    solid.boxes.push(BoxCollider { center: Vec3::new((x0 + x1) * 0.5, y, cz), axes: AXES, half: [(x1 - x0) * 0.5, 1.6, 2.0] });

    // 6. 紅白色的塔式起重機（在拱頂旁邊）
    let (kx, kz) = (px + 40.0, pz + 35.0);
    let g = ground_height(cfg, kx, kz) - 0.3;
    let crane_red = Surface { color: [0.55, 0.17, 0.12], moss: 0.0, kind: KIND_METAL };
    let crane_white = Surface { color: [0.7, 0.7, 0.68], moss: 0.0, kind: KIND_METAL };
    let tower_h = 58.0;
    let levels = 14;
    let corners = [(-1.4f32, -1.4f32), (1.4, -1.4), (1.4, 1.4), (-1.4, 1.4)];
    for l in 0..levels {
        let (y0, y1) = (g + tower_h * l as f32 / levels as f32, g + tower_h * (l + 1) as f32 / levels as f32);
        let s = if l % 2 == 0 { &crane_red } else { &crane_white };
        for c in 0..4 {
            let (a, b) = (corners[c], corners[(c + 1) % 4]);
            add_beam(&mut solid.mesh, Vec3::new(kx + a.0, y0, kz + a.1), Vec3::new(kx + a.0, y1, kz + a.1), 0.3, s);
            add_beam(&mut solid.mesh, Vec3::new(kx + a.0, y0, kz + a.1), Vec3::new(kx + b.0, y1, kz + b.1), 0.12, s);
        }
    }
    // 吊臂（往東伸向拱頂）和後面的平衡臂、駕駛室
    let top = g + tower_h;
    for (dz, dy) in [(-1.0f32, 0.0f32), (1.0, 0.0), (0.0, 2.2)] {
        add_beam(&mut solid.mesh, Vec3::new(kx - 14.0, top + dy, kz + dz), Vec3::new(kx + 45.0, top + dy, kz + dz), 0.3, &crane_red);
    }
    for k in 0..15 {
        let xa = kx - 14.0 + k as f32 * 4.0;
        add_beam(&mut solid.mesh, Vec3::new(xa, top, kz - 1.0), Vec3::new(xa + 2.0, top + 2.2, kz), 0.12, &crane_white);
        add_beam(&mut solid.mesh, Vec3::new(xa, top, kz + 1.0), Vec3::new(xa + 2.0, top + 2.2, kz), 0.12, &crane_white);
    }
    add_beam(&mut solid.mesh, Vec3::new(kx, top + 9.0, kz), Vec3::new(kx + 44.0, top + 2.2, kz), 0.12, &crane_white);
    add_beam(&mut solid.mesh, Vec3::new(kx, top + 9.0, kz), Vec3::new(kx - 14.0, top + 2.2, kz), 0.12, &crane_white);
    add_beam(&mut solid.mesh, Vec3::new(kx, top, kz), Vec3::new(kx, top + 9.0, kz), 0.4, &crane_red);
    add_obox(&mut solid.mesh, Vec3::new(kx - 11.0, top - 1.2, kz), AXES, [2.0, 1.2, 1.4], &grey);
    add_obox(&mut solid.mesh, Vec3::new(kx + 2.4, top - 1.0, kz + 2.0), AXES, [1.0, 1.0, 1.0], &crane_white);
    solid.boxes.push(BoxCollider { center: Vec3::new(kx, g + tower_h * 0.5, kz), axes: AXES, half: [1.6, tower_h * 0.5, 1.6] });
    solid.boxes.push(BoxCollider { center: Vec3::new(kx + 15.5, top + 1.5, kz), axes: AXES, half: [30.0, 2.0, 1.4] });

    // 7. 高壓電塔：一排往東南延伸，塔和塔之間有三條往下垂的電線
    let pylon_at = |k: usize| (px + 160.0 + k as f32 * 35.0, pz - 35.0 + k as f32 * 12.0);
    let ph = 30.0;
    let mut arms: Vec<[Vec3; 3]> = Vec::new();
    for k in 0..5 {
        let (x, z) = pylon_at(k);
        let g = ground_height(cfg, x, z) - 0.3;
        let leg = |t: f32, sx: f32, sz: f32| Vec3::new(x + sx * (3.5 - 2.7 * t), g + ph * t, z + sz * (3.5 - 2.7 * t));
        let cs = [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)];
        let lv = 6;
        for l in 0..lv {
            let (t0, t1) = (l as f32 / lv as f32, (l + 1) as f32 / lv as f32);
            for c in 0..4 {
                let (a, b) = (cs[c], cs[(c + 1) % 4]);
                add_beam(&mut solid.mesh, leg(t0, a.0, a.1), leg(t1, a.0, a.1), 0.25, &steel);
                add_beam(&mut solid.mesh, leg(t0, a.0, a.1), leg(t1, b.0, b.1), 0.1, &steel);
            }
        }
        // 兩層橫擔（電線掛在末端）
        let mut ends = [Vec3::new(0.0, 0.0, 0.0); 3];
        for (j, (y, w)) in [(0.72f32, 7.5f32), (0.92, 5.0)].iter().enumerate() {
            let yy = g + ph * y;
            add_beam(&mut solid.mesh, Vec3::new(x, yy, z - w), Vec3::new(x, yy, z + w), 0.35, &steel);
            if j == 0 {
                ends[0] = Vec3::new(x, yy - 1.5, z - w);
                ends[1] = Vec3::new(x, yy - 1.5, z + w);
            } else {
                ends[2] = Vec3::new(x, yy - 1.5, z);
            }
        }
        arms.push(ends);
        solid.boxes.push(BoxCollider { center: Vec3::new(x, g + ph * 0.5, z), axes: AXES, half: [3.5, ph * 0.5, 7.5] });
    }
    let wire = Surface { color: [0.12, 0.12, 0.12], moss: 0.0, kind: KIND_METAL };
    for pair in arms.windows(2) {
        for (&a, &b) in pair[0].iter().zip(pair[1].iter()) {
            let n = 8;
            for s in 0..n {
                let p = |t: f32| a + (b - a) * t - UP * (4.0 * t * (1.0 - t) * 3.0);
                add_beam(&mut solid.mesh, p(s as f32 / n as f32), p((s + 1) as f32 / n as f32), 0.08, &wire);
            }
        }
    }
}

/// 讓一棟方盒子建築看起來荒廢了幾十年：缺掉的牆板（露出黑黑的洞）、歪掉快掉下來的板子、
/// 牆腳的瓦礫堆、屋頂上的通風口和管線。g = 地基高度，(hx, h, hz) = 建築的半寬、高、半深。
fn damage(m: &mut Mesh, rng: &mut Rng, base: Vec3, hx: f32, h: f32, hz: f32, s: &Surface) {
    let hole = Surface { color: [0.05, 0.05, 0.05], moss: 0.0, kind: KIND_CONCRETE };
    let rubble = Surface { color: [0.42, 0.41, 0.39], moss: 0.4, kind: KIND_CONCRETE };
    let vent = Surface { color: [0.36, 0.34, 0.32], moss: 0.2, kind: KIND_METAL };
    // 四面牆：(牆面中心的偏移, 牆面朝外的方向, 沿著牆的方向, 牆的半長)
    let faces = [
        (Vec3::new(0.0, 0.0, hz), Vec3::new(0.0, 0.0, 1.0), Vec3::new(1.0, 0.0, 0.0), hx),
        (Vec3::new(0.0, 0.0, -hz), Vec3::new(0.0, 0.0, -1.0), Vec3::new(1.0, 0.0, 0.0), hx),
        (Vec3::new(hx, 0.0, 0.0), Vec3::new(1.0, 0.0, 0.0), Vec3::new(0.0, 0.0, 1.0), hz),
        (Vec3::new(-hx, 0.0, 0.0), Vec3::new(-1.0, 0.0, 0.0), Vec3::new(0.0, 0.0, 1.0), hz),
    ];
    for (off, out, along, half) in faces {
        let axes = [along, UP, out];
        let area = half * 2.0 * h;
        // 缺掉的牆板：黑黑的洞（貼在牆面外面一點點）
        for _ in 0..(area / 90.0) as usize + 1 {
            let (u, y) = (rng.range(-half + 3.0, half - 3.0), rng.range(2.0, h - 2.0));
            let (w, hh) = (rng.range(1.5, 3.0), rng.range(0.6, 1.4));
            add_obox(m, base + off + along * u + UP * y + out * 0.05, axes, [w, hh, 0.06], &hole);
        }
        // 歪掉、快掉下來的牆板（一端還掛著，另一端往外翻）
        for _ in 0..(area / 400.0) as usize + 1 {
            let (u, y) = (rng.range(-half + 3.0, half - 3.0), rng.range(3.0, h - 1.0));
            let t = axes_yaw_tilt(0.0, rng.range(0.15, 0.45), rng.range(-0.25, 0.25));
            let ax = [along * t[0].x + UP * t[0].y + out * t[0].z, along * t[1].x + UP * t[1].y + out * t[1].z, along * t[2].x + UP * t[2].y + out * t[2].z];
            add_obox(m, base + off + along * u + UP * y + out * 0.45, ax, [rng.range(1.2, 2.6), 0.6, 0.12], s);
            // 這塊板子原本的位置變成一個洞
            add_obox(m, base + off + along * u + UP * (y + 0.2) + out * 0.04, axes, [1.4, 0.65, 0.05], &hole);
        }
        // 牆腳掉下來的碎塊，堆成一小堆一小堆
        for _ in 0..(half / 5.0) as usize + 2 {
            let u = rng.range(-half, half);
            let n = 3 + (rng.next_f32() * 5.0) as usize;
            for _ in 0..n {
                let p = base + off + along * (u + rng.range(-2.0, 2.0)) + out * rng.range(0.4, 3.0) + UP * rng.range(0.3, 0.8);
                let a = axes_yaw_tilt(rng.range(0.0, TAU), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
                let k = rng.range(0.2, 0.9);
                add_obox(m, p, a, [k * 1.4, k * 0.4, k], &rubble);
            }
        }
    }
    // 屋頂上的通風口、機房小屋和管線
    let roof = base + UP * (h + 0.3);
    for _ in 0..(hx * hz / 120.0) as usize + 2 {
        let p = roof + Vec3::new(rng.range(-hx + 2.0, hx - 2.0), 0.0, rng.range(-hz + 2.0, hz - 2.0));
        let (a, b, c) = (rng.range(0.6, 2.5), rng.range(0.5, 1.8), rng.range(0.6, 2.5));
        add_obox(m, p + UP * b, AXES, [a, b, c], &vent);
    }
    for _ in 0..2 {
        let z = rng.range(-hz + 2.0, hz - 2.0);
        let y = rng.range(0.4, 1.0);
        add_beam(m, roof + Vec3::new(-hx + 1.0, y, z), roof + Vec3::new(hx - 1.0, y, z), 0.35, &vent);
    }
}
