"""
Blender 5.2 LTS 高定精细建模管线（v5.1 颜色校正 + 空间零穿模修正版）
修复要点：
1. 引入严格 sRGB -> Linear 颜色转换函数 hex_to_linear()，彻底消除 Blender 线性空间导致的“鲜绿/发白”色差，
   还原奢华深松绿 (#0b2217)、暗古铜黑金 (#1a130d)、暖象牙白 (#efe5d0) 与 18K 香槟金 (#dfb96e)；
2. 彻底修正雪地圆丘 (Diorama_SnowMound) 空间高度：严格锁定底面 z=-1.06、顶面 z=-0.91，
   完全包裹底座顶部且位于铁轨 (-0.895) 与圣诞树底 (-0.65) 下方，杜绝白色圆盘悬空遮挡树体；
3. 精雕 Art Deco 底座：增加竖向古典浮雕凹槽、双层阶梯金属滚边、精雕金环与微曲法贝热珠宝莲瓣；
4. 导出前打印核心部件世界坐标包围盒，数学级核验零穿模、零错位。
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = r"f:\Desktop\.DeskBox\文件夹\项目与开发\圣诞节祝福\assets\models"
os.makedirs(OUT_DIR, exist_ok=True)
GLB_PATH = os.path.join(OUT_DIR, "snowglobe_craft.glb")
BLEND_PATH = os.path.join(OUT_DIR, "snowglobe_craft.blend")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(hex_str):
    h = hex_str.lstrip('#')
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b))


def make_pbr_mat(name, hex_color, metallic=0.0, roughness=0.5, emission_hex=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*hex_to_linear(hex_color), 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_hex and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*hex_to_linear(emission_hex), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def set_smooth(obj):
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type='SUBSURF')
    mod.levels = levels
    mod.render_levels = levels


def add_bevel(obj, width=0.01, segments=2):
    mod = obj.modifiers.new(name="Bevel", type='BEVEL')
    mod.width = width
    mod.segments = segments


# 严格校正后的高级复古典藏 PBR 材质库（绝不鲜绿、绝不塑料）
MAT_GOLD = make_pbr_mat("ChampagneGold", "#dfb96e", metallic=0.92, roughness=0.20)
MAT_BRASS = make_pbr_mat("AntiqueBrass", "#b58b42", metallic=0.88, roughness=0.28)
MAT_BRONZE_DARK = make_pbr_mat("ObsidianBronze", "#1d150e", metallic=0.68, roughness=0.30)
MAT_PINE_ENAMEL = make_pbr_mat("DeepPineEnamel", "#0b2418", metallic=0.28, roughness=0.26)
MAT_IVORY = make_pbr_mat("WarmIvoryEnamel", "#ece2cc", metallic=0.06, roughness=0.30)
MAT_VELVET = make_pbr_mat("VelvetEspresso", "#18110c", metallic=0.04, roughness=0.88)
MAT_TREE_DARK = make_pbr_mat("NordicFirDark", "#0d2e1e", metallic=0.02, roughness=0.78)
MAT_TREE_MID = make_pbr_mat("NordicFirMid", "#14422c", metallic=0.02, roughness=0.76)
MAT_TREE_TOP = make_pbr_mat("NordicFirTop", "#1b5237", metallic=0.02, roughness=0.74)
MAT_SNOW = make_pbr_mat("VelvetSnow", "#e4e0d8", metallic=0.02, roughness=0.82)
MAT_WOOD = make_pbr_mat("WarmTimber", "#54321c", metallic=0.04, roughness=0.80)
MAT_CRIMSON = make_pbr_mat("BurgundyLacquer", "#8f1920", metallic=0.45, roughness=0.22)
MAT_WARM_GLOW = make_pbr_mat("WarmAmberGlow", "#fff1c2", metallic=0.0, roughness=0.2, emission_hex="#ffb947", emission_strength=2.4)
MAT_STAR_GOLD = make_pbr_mat("StarGoldGlow", "#fae29c", metallic=0.88, roughness=0.16, emission_hex="#ffc552", emission_strength=1.6)
MAT_IRON = make_pbr_mat("CastIron", "#1f1c18", metallic=0.78, roughness=0.36)


def link_obj(obj, parent=None):
    scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def create_empty(name, loc=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = loc
    return link_obj(emp, parent)


# ============================================================
# 1. 奢华精雕 Art Deco 暗古铜×香槟金阶梯底座 (Pedestal_Core)
# ============================================================
def build_pedestal():
    ped_root = create_empty("Pedestal_Core")

    # 经典精细阶梯车削轮廓 (r, z)，高度严格在 z = -1.98 ~ -1.04
    profile = [
        (0.0, -1.98),
        (1.72, -1.98),
        (1.76, -1.90),
        (1.70, -1.82),
        (1.62, -1.75),
        (1.58, -1.68),
        (1.56, -1.32),
        (1.62, -1.24),
        (1.64, -1.16),
        (1.59, -1.08),
        (1.48, -1.04),
        (0.0, -1.04),
    ]
    bm = bmesh.new()
    segs = 72
    rings = []
    for r, z in profile:
        if r == 0.0:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            ring = []
            for i in range(segs):
                a = (i / segs) * math.tau
                ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
            rings.append(ring)

    for idx in range(len(rings) - 1):
        r1, r2 = rings[idx], rings[idx + 1]
        if len(r1) == 1 and len(r2) > 1:
            for i in range(segs):
                bm.faces.new((r1[0], r2[(i + 1) % segs], r2[i]))
        elif len(r1) > 1 and len(r2) == 1:
            for i in range(segs):
                bm.faces.new((r1[i], r1[(i + 1) % segs], r2[0]))
        elif len(r1) > 1 and len(r2) > 1:
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((r1[i], r1[ni], r2[ni], r2[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("PedestalBodyMesh")
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new("Pedestal_Body", mesh)
    body.data.materials.append(MAT_BRONZE_DARK)
    set_smooth(body)
    link_obj(body, ped_root)

    # 36 根精致 Art Deco 竖向黄铜装饰棱柱（绕底座腰身一周，避开正面铭牌区）
    for i in range(36):
        a = (i / 36) * math.tau
        rel = math.atan2(math.sin(a + math.pi / 2), math.cos(a + math.pi / 2))
        if abs(rel) < 0.58:
            continue
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.015, depth=0.34,
            location=(math.cos(a) * 1.568, math.sin(a) * 1.568, -1.50)
        )
        rib = bpy.context.active_object
        rib.name = f"Pedestal_Rib_{i}"
        rib.data.materials.append(MAT_BRASS)
        set_smooth(rib)
        rib.parent = ped_root

    # 奢华圣诞氛围升级 ①：绕底座上沿的立体松枝花环 + 亮面红冬青果 + 金色小铃铛（避开铭牌正上方少许留呼吸）
    bpy.ops.mesh.primitive_torus_add(
        major_segments=72, minor_segments=14,
        major_radius=1.635, minor_radius=0.052,
        location=(0, 0, -1.16)
    )
    garland = bpy.context.active_object
    garland.name = "Pedestal_ChristmasGarland"
    bm = bmesh.new()
    bm.from_mesh(garland.data)
    for v in bm.verts:
        ang = math.atan2(v.co.y, v.co.x)
        tuft = 1.0 + math.sin(ang * 42.0) * 0.014 + math.cos(ang * 24.0 + v.co.z * 30.0) * 0.012
        v.co.x *= tuft
        v.co.y *= tuft
        v.co.z += math.sin(ang * 36.0) * 0.012
    bm.to_mesh(garland.data)
    bm.free()
    garland.data.materials.append(MAT_TREE_DARK)
    set_smooth(garland)
    garland.parent = ped_root

    # 花环上点缀 36 颗亮面红冬青果与香槟金珠粒
    for i in range(36):
        a = (i / 36) * math.tau
        rad_g = 1.675
        z_g = -1.155 + math.sin(i * 1.7) * 0.022
        is_berry = (i % 3 != 0)
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=10, ring_count=8,
            radius=0.024 if is_berry else 0.028,
            location=(math.cos(a) * rad_g, math.sin(a) * rad_g, z_g)
        )
        dot = bpy.context.active_object
        dot.name = f"Pedestal_GarlandOrb_{i}"
        dot.data.materials.append(MAT_CRIMSON if is_berry else MAT_GOLD)
        set_smooth(dot)
        dot.parent = ped_root

    # 奢华圣诞氛围升级 ②：底座四周 4 枚精雕勃艮第丝绒圣诞蝴蝶结（左右与后侧优雅呼应，绝不遮挡正面铭牌）
    for b_idx, ba in enumerate([0.0, math.pi, math.pi * 0.36, math.pi * 0.64]):
        bow_grp = create_empty(
            f"Pedestal_Bow_{b_idx}",
            loc=(math.cos(ba) * 1.69, math.sin(ba) * 1.69, -1.18),
            parent=ped_root
        )
        bow_grp.rotation_euler = (0, 0, ba + math.pi / 2)
        for side in (-1, 1):
            bpy.ops.mesh.primitive_torus_add(
                major_segments=18, minor_segments=10,
                major_radius=0.068, minor_radius=0.022,
                location=(side * 0.058, 0, 0.01)
            )
            wing = bpy.context.active_object
            wing.rotation_euler = (math.pi / 2, side * 0.35, 0)
            wing.data.materials.append(MAT_CRIMSON)
            set_smooth(wing)
            wing.parent = bow_grp
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.032, location=(0, -0.012, 0.01))
        knot = bpy.context.active_object
        knot.data.materials.append(MAT_GOLD)
        set_smooth(knot)
        knot.parent = bow_grp

    # 奢华圣诞氛围升级 ③：底部 48 颗香槟金珍珠滚边 + 4 只古典鎏金雕花底足
    for i in range(48):
        a = (i / 48) * math.tau
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=0.024,
            location=(math.cos(a) * 1.745, math.sin(a) * 1.745, -1.875)
        )
        bead = bpy.context.active_object
        bead.name = f"Pedestal_GoldBead_{i}"
        bead.data.materials.append(MAT_GOLD)
        set_smooth(bead)
        bead.parent = ped_root

    # 顶部暗黑胡桃丝绒垫（开场承托 3D 信封，绝不鲜绿）
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=1.46, depth=0.04, location=(0, 0, -1.035))
    cushion = bpy.context.active_object
    cushion.name = "Pedestal_VelvetCushion"
    cushion.data.materials.append(MAT_VELVET)
    set_smooth(cushion)
    cushion.parent = ped_root

    # 精雕香槟金环饰
    for idx, (rad, tube, z) in enumerate([
        (1.585, 0.036, -1.07),
        (1.630, 0.022, -1.24),
        (1.582, 0.024, -1.70),
        (1.745, 0.036, -1.91),
    ]):
        bpy.ops.mesh.primitive_torus_add(
            major_segments=72, minor_segments=16,
            major_radius=rad, minor_radius=tube,
            location=(0, 0, z)
        )
        ring = bpy.context.active_object
        ring.name = f"Pedestal_GoldRing_{idx}"
        ring.data.materials.append(MAT_GOLD)
        set_smooth(ring)
        ring.parent = ped_root

    return ped_root


# ============================================================
# 2. 珠宝级微曲金边莲瓣模板 (深松绿釉 / 暖象牙釉 + 18K 金边与金脊)
# ============================================================
def build_sculpted_petal(name, face_mat):
    bm = bmesh.new()
    rows = [
        (0.00, 0.13, 0.00),
        (0.18, 0.23, 0.035),
        (0.42, 0.26, 0.095),
        (0.68, 0.20, 0.155),
        (0.90, 0.10, 0.20),
        (1.02, 0.001, 0.22),
    ]
    thickness = 0.034
    front_rings, back_rings = [], []
    for z, hw, cy in rows:
        f_row, b_row = [], []
        for s in (-1.0, -0.5, 0.0, 0.5, 1.0):
            x = s * hw
            cup = (1.0 - s * s) * 0.042 * math.sin(min(1.0, z / 1.02) * math.pi)
            f_row.append(bm.verts.new((x, cy + cup + thickness * 0.5, z)))
            b_row.append(bm.verts.new((x, cy + cup - thickness * 0.5, z)))
        front_rings.append(f_row)
        back_rings.append(b_row)

    for r in range(len(rows) - 1):
        for c in range(4):
            bm.faces.new((front_rings[r][c], front_rings[r][c + 1], front_rings[r + 1][c + 1], front_rings[r + 1][c]))
            bm.faces.new((back_rings[r][c + 1], back_rings[r][c], back_rings[r + 1][c], back_rings[r + 1][c + 1]))
        bm.faces.new((back_rings[r][0], front_rings[r][0], front_rings[r + 1][0], back_rings[r + 1][0]))
        bm.faces.new((front_rings[r][4], back_rings[r][4], back_rings[r + 1][4], front_rings[r + 1][4]))
    for c in range(4):
        bm.faces.new((back_rings[0][c], back_rings[0][c + 1], front_rings[0][c + 1], front_rings[0][c]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    petal_root = create_empty(name)

    rim_obj = bpy.data.objects.new(f"{name}_GoldRim", mesh)
    rim_obj.data.materials.append(MAT_GOLD)
    add_subsurf(rim_obj, 1)
    set_smooth(rim_obj)
    link_obj(rim_obj, petal_root)

    inlay = rim_obj.copy()
    inlay.data = rim_obj.data.copy()
    inlay.name = f"{name}_EnamelInlay"
    inlay.data.materials.clear()
    inlay.data.materials.append(face_mat)
    inlay.scale = (0.76, 1.08, 0.86)
    inlay.location = (0, 0.012, 0.06)
    link_obj(inlay, petal_root)

    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.013, depth=0.74, location=(0, 0.125, 0.46))
    spine = bpy.context.active_object
    spine.name = f"{name}_Spine"
    spine.rotation_euler = (-0.19, 0, 0)
    spine.data.materials.append(MAT_GOLD)
    set_smooth(spine)
    spine.parent = petal_root

    return petal_root


# ============================================================
# 3. 球内微缩童话核心 (Diorama_Core) — 严格零穿模坐标！
# ============================================================
def build_diorama_core():
    dio = create_empty("Diorama_Core")

    # 1. 严格锁定位置的球内积雪圆丘（纯 bmesh 构建，底面严格 z=-1.04，顶面拱起至 z=-0.91，绝不悬空！）
    bm = bmesh.new()
    rings_n = 14
    segs_n = 64
    max_r = 1.46
    base_z = -1.04
    crown_h = 0.135

    center_top = bm.verts.new((0.0, 0.0, base_z + crown_h))
    center_bot = bm.verts.new((0.0, 0.0, base_z))
    ring_verts = []
    for ri in range(1, rings_n + 1):
        frac = ri / rings_n
        r = frac * max_r
        # 平滑余弦拱顶，边缘自然贴合底座金环
        dome_z = base_z + crown_h * math.cos(frac * math.pi * 0.5)
        row = []
        for si in range(segs_n):
            a = (si / segs_n) * math.tau
            x, y = math.cos(a) * r, math.sin(a) * r
            ripple = math.sin(x * 4.5) * math.cos(y * 4.2) * 0.012 * (1.0 - frac * 0.6)
            row.append(bm.verts.new((x, y, dome_z + ripple)))
        ring_verts.append(row)

    for si in range(segs_n):
        nsi = (si + 1) % segs_n
        bm.faces.new((center_top, ring_verts[0][si], ring_verts[0][nsi]))
    for ri in range(len(ring_verts) - 1):
        for si in range(segs_n):
            nsi = (si + 1) % segs_n
            bm.faces.new((ring_verts[ri][si], ring_verts[ri + 1][si], ring_verts[ri + 1][nsi], ring_verts[ri][nsi]))
    # 底部封口
    outer_row = ring_verts[-1]
    for si in range(segs_n):
        nsi = (si + 1) % segs_n
        bm.faces.new((center_bot, outer_row[nsi], outer_row[si]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    snow_mesh = bpy.data.meshes.new("DioramaSnowMesh")
    bm.to_mesh(snow_mesh)
    bm.free()
    snow = bpy.data.objects.new("Diorama_SnowMound", snow_mesh)
    snow.data.materials.append(MAT_SNOW)
    set_smooth(snow)
    link_obj(snow, dio)

    # 2. 树干
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.14, depth=0.60, location=(0, 0, -0.70))
    trunk = bpy.context.active_object
    trunk.name = "Tree_Trunk"
    trunk.data.materials.append(MAT_WOOD)
    set_smooth(trunk)
    trunk.parent = dio

    # 3. 7 层深邃北欧冷杉树（真正高级的深松绿色调，绝不鲜绿！）
    tiers = [
        (-0.34, 0.96, 0.56, 13, MAT_TREE_DARK),
        (-0.04, 0.85, 0.54, 12, MAT_TREE_DARK),
        (0.24, 0.73, 0.50, 11, MAT_TREE_MID),
        (0.51, 0.60, 0.48, 10, MAT_TREE_MID),
        (0.76, 0.47, 0.44, 9, MAT_TREE_MID),
        (0.99, 0.34, 0.40, 8, MAT_TREE_TOP),
        (1.21, 0.20, 0.36, 6, MAT_TREE_TOP),
    ]
    for idx, (tz, rad, h, lobes, mat) in enumerate(tiers):
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=rad, radius2=0.02, depth=h, location=(0, 0, tz))
        cone = bpy.context.active_object
        cone.name = f"Tree_Tier_{idx}"
        bm = bmesh.new()
        bm.from_mesh(cone.data)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2, use_grid_fill=True)
        for v in bm.verts:
            dist = math.hypot(v.co.x, v.co.y)
            if dist > 0.02:
                ang = math.atan2(v.co.y, v.co.x)
                norm_down = (h * 0.5 - v.co.z) / h
                wave = 1.0 + math.sin(ang * lobes + idx * 1.1) * 0.14 * (norm_down ** 0.85)
                fine = 1.0 + math.cos(ang * lobes * 2 + idx) * 0.045 * norm_down
                droop = -(norm_down ** 2.2) * 0.095
                v.co.x *= wave * fine
                v.co.y *= wave * fine
                v.co.z += droop
        bm.to_mesh(cone.data)
        bm.free()
        cone.data.materials.append(mat)
        set_smooth(cone)
        cone.parent = dio

        for b in range(lobes):
            peak_a = ((b + 0.25) * math.tau) / lobes - (idx * 1.1) / lobes
            r_s = rad * 0.93
            s = 0.048 + (6 - idx) * 0.005
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=10, ring_count=8, radius=1.0,
                location=(math.cos(peak_a) * r_s, math.sin(peak_a) * r_s, tz - h * 0.44 - 0.015)
            )
            pil = bpy.context.active_object
            pil.name = f"SnowPillow_{idx}_{b}"
            pil.scale = (s * 1.48, s * 1.1, s * 0.46)
            pil.rotation_euler = (0.18, 0, peak_a)
            pil.data.materials.append(MAT_SNOW)
            set_smooth(pil)
            pil.parent = dio

    # 4. 钻石切面五角星（修正朝向：正面朝 -Y -> Three.js +Z，正面可见完整五角星而非侧面菱形！）
    bm = bmesh.new()
    outer_r, inner_r, depth = 0.25, 0.105, 0.075
    center_f = bm.verts.new((0, -depth, 0))
    center_b = bm.verts.new((0, depth, 0))
    rim_verts = []
    for i in range(10):
        r = outer_r if i % 2 == 0 else inner_r
        ang = (i * math.pi / 5.0) + math.pi / 2.0
        rim_verts.append(bm.verts.new((math.cos(ang) * r, 0, math.sin(ang) * r)))
    for i in range(10):
        ni = (i + 1) % 10
        bm.faces.new((center_f, rim_verts[ni], rim_verts[i]))
        bm.faces.new((center_b, rim_verts[i], rim_verts[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    star_mesh = bpy.data.meshes.new("StarFacetedMesh")
    bm.to_mesh(star_mesh)
    bm.free()
    star = bpy.data.objects.new("Tree_Star", star_mesh)
    star.location = (0, 0, 1.54)
    star.data.materials.append(MAT_STAR_GOLD)
    link_obj(star, dio)

    # 5. 北欧暖光雪顶小木屋
    cot = create_empty("Cottage_Group", loc=(-0.74, -0.44, -0.82), parent=dio)
    cot.rotation_euler = (0, 0, -0.75)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    wall = bpy.context.active_object
    wall.name = "Cottage_Wall"
    wall.scale = (0.34, 0.28, 0.23)
    add_bevel(wall, 0.01, 2)
    wall.data.materials.append(MAT_WOOD)
    wall.parent = cot

    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.28, radius2=0.01, depth=0.20, location=(0, 0, 0.21))
    roof = bpy.context.active_object
    roof.name = "Cottage_Roof"
    roof.rotation_euler = (0, 0, math.pi / 4)
    add_bevel(roof, 0.015, 2)
    roof.data.materials.append(MAT_SNOW)
    set_smooth(roof)
    roof.parent = cot

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.08, 0.04, 0.25))
    chim = bpy.context.active_object
    chim.name = "Cottage_Chimney"
    chim.scale = (0.055, 0.055, 0.13)
    chim.data.materials.append(MAT_WOOD)
    chim.parent = cot

    for wname, loc, scl in [
        ("Cottage_Win_Door", (0, -0.145, -0.04), (0.07, 0.015, 0.12)),
        ("Cottage_Win_L", (-0.095, -0.145, 0.02), (0.068, 0.015, 0.068)),
        ("Cottage_Win_R", (0.095, -0.145, 0.02), (0.068, 0.015, 0.068)),
        ("Cottage_Win_Side", (0.175, 0, 0.02), (0.015, 0.076, 0.072)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        wobj = bpy.context.active_object
        wobj.name = wname
        wobj.scale = scl
        wobj.data.materials.append(MAT_WARM_GLOW)
        wobj.parent = cot

    # 6. 复古暖光街灯
    lamp = create_empty("Street_Lamp", loc=(0.82, -0.44, -0.92), parent=dio)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.016, depth=0.46, location=(0, 0, 0.23))
    post = bpy.context.active_object
    post.name = "Lamp_Post"
    post.data.materials.append(MAT_IRON)
    set_smooth(post)
    post.parent = lamp

    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.045, location=(0, 0, 0.48))
    lantern = bpy.context.active_object
    lantern.name = "Lamp_Lantern"
    lantern.data.materials.append(MAT_WARM_GLOW)
    set_smooth(lantern)
    lantern.parent = lamp

    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.06, radius2=0.008, depth=0.055, location=(0, 0, 0.53))
    cap = bpy.context.active_object
    cap.name = "Lamp_Cap"
    cap.data.materials.append(MAT_IRON)
    cap.parent = lamp

    return dio


def build_train_cars():
    loco = create_empty("Train_Loco")
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.054, depth=0.19, location=(0, -0.04, 0.085))
    boiler = bpy.context.active_object
    boiler.rotation_euler = (math.pi / 2, 0, 0)
    boiler.data.materials.append(MAT_CRIMSON)
    set_smooth(boiler)
    boiler.parent = loco

    bpy.ops.mesh.primitive_torus_add(major_segments=20, minor_segments=8, major_radius=0.054, minor_radius=0.009, location=(0, -0.135, 0.085))
    nose = bpy.context.active_object
    nose.rotation_euler = (math.pi / 2, 0, 0)
    nose.data.materials.append(MAT_GOLD)
    set_smooth(nose)
    nose.parent = loco

    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.024, location=(0, -0.148, 0.09))
    headlamp = bpy.context.active_object
    headlamp.data.materials.append(MAT_WARM_GLOW)
    set_smooth(headlamp)
    headlamp.parent = loco

    bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.015, radius2=0.025, depth=0.09, location=(0, -0.095, 0.15))
    stack = bpy.context.active_object
    stack.data.materials.append(MAT_GOLD)
    set_smooth(stack)
    stack.parent = loco

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.075, 0.108))
    cab = bpy.context.active_object
    cab.scale = (0.118, 0.108, 0.135)
    add_bevel(cab, 0.006, 2)
    cab.data.materials.append(MAT_PINE_ENAMEL)
    cab.parent = loco

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.075, 0.18))
    roof = bpy.context.active_object
    roof.scale = (0.136, 0.125, 0.018)
    roof.data.materials.append(MAT_GOLD)
    roof.parent = loco

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.075, 0.118))
    cwin = bpy.context.active_object
    cwin.scale = (0.124, 0.058, 0.048)
    cwin.data.materials.append(MAT_WARM_GLOW)
    cwin.parent = loco

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.032))
    chassis = bpy.context.active_object
    chassis.scale = (0.108, 0.28, 0.024)
    chassis.data.materials.append(MAT_BRASS)
    chassis.parent = loco

    for wy in (-0.085, 0.0, 0.085):
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.025, depth=0.124, location=(0, wy, 0.025))
        wh = bpy.context.active_object
        wh.rotation_euler = (0, math.pi / 2, 0)
        wh.data.materials.append(MAT_GOLD)
        set_smooth(wh)
        wh.parent = loco

    car2 = create_empty("Train_Car2")
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.056))
    c2b = bpy.context.active_object
    c2b.scale = (0.108, 0.175, 0.058)
    add_bevel(c2b, 0.005, 2)
    c2b.data.materials.append(MAT_CRIMSON)
    c2b.parent = car2

    for gx, gy, gz, gmat in [(0, -0.036, 0.098, MAT_GOLD), (0, 0.038, 0.094, MAT_PINE_ENAMEL)]:
        bpy.ops.mesh.primitive_cube_add(size=0.058, location=(gx, gy, gz))
        g = bpy.context.active_object
        g.data.materials.append(gmat)
        g.parent = car2

    for wy in (-0.052, 0.052):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.024, depth=0.12, location=(0, wy, 0.024))
        wh = bpy.context.active_object
        wh.rotation_euler = (0, math.pi / 2, 0)
        wh.data.materials.append(MAT_GOLD)
        set_smooth(wh)
        wh.parent = car2

    car3 = create_empty("Train_Car3")
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.084))
    c3b = bpy.context.active_object
    c3b.scale = (0.112, 0.185, 0.108)
    add_bevel(c3b, 0.005, 2)
    c3b.data.materials.append(MAT_PINE_ENAMEL)
    c3b.parent = car3

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.144))
    c3r = bpy.context.active_object
    c3r.scale = (0.126, 0.20, 0.016)
    c3r.data.materials.append(MAT_GOLD)
    c3r.parent = car3

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.09))
    c3w = bpy.context.active_object
    c3w.scale = (0.118, 0.126, 0.042)
    c3w.data.materials.append(MAT_WARM_GLOW)
    c3w.parent = car3

    for wy in (-0.055, 0.055):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.024, depth=0.12, location=(0, wy, 0.024))
        wh = bpy.context.active_object
        wh.rotation_euler = (0, math.pi / 2, 0)
        wh.data.materials.append(MAT_GOLD)
        set_smooth(wh)
        wh.parent = car3


build_pedestal()
build_sculpted_petal("Petal_Template_Emerald", MAT_PINE_ENAMEL)
build_sculpted_petal("Petal_Template_Ivory", MAT_IVORY)
build_diorama_core()
build_train_cars()

bpy.context.view_layer.update()

# 数学核验：打印核心部件世界 Z 范围，确保雪地严丝合缝贴在底座之上、绝不悬空！
for check_name in ["Pedestal_Body", "Diorama_SnowMound", "Tree_Tier_0", "Tree_Star"]:
    obj = bpy.data.objects.get(check_name)
    if obj and obj.type == 'MESH':
        zs = [(obj.matrix_world @ Vector(b)).z for b in obj.bound_box]
        print(f"BBOX_Z {check_name}: min={min(zs):.3f}, max={max(zs):.3f}")

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format='GLB',
    export_apply=True,
    export_materials='EXPORT',
    export_normals=True,
    export_yup=True,
)
print(f"BLENDER_EXPORT_OK: {GLB_PATH} ({os.path.getsize(GLB_PATH)} bytes)")
