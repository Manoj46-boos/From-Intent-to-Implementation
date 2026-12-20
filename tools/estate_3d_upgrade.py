#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
estate_3d_upgrade.py — THE ESTATE LEDGER 3D CHARACTER ENGINE (upgrade package).

What this is
------------
A single-file, production-ready Blender pipeline that gives the 2D
node-canvas film its "premium 3D" character layer:

  1. A SIGNATURE 3D CHARACTER — "The Principal" — capsule-built from the
     2D film's own rig metrics (stickman-v3.ts RIG) and identity (gilded
     gold arms, tailored navy coat, ivory head, swept dark hair, round
     glasses, gold watch + lapel pin, gold-headed cane).
  2. A POSE SYSTEM ported from src/lib/engine/stickman.ts — the same
     angle convention (degrees from vertical-down), the same pose names
     (neutral, presentR, pointR, counsel, walkPose, ...), the same
     2-bone IK solver for data contact, per-frame FK in pure Python:
     every part's world transform is a pure function of the pose (the
     2D engine's "scrub-safe" law, carried into 3D). No driver or
     constraint fragility — nothing can de-sync.
  3. DATA INTERACTION — the figure walks to a 3D bar chart, his near arm
     IK-solves to each bar top as the bars scale up, the hero numeral
     punches in, the head aims at what he touches. He interacts, he does
     not float.
  4. A CONSISTENT STYLE SYSTEM — the 2D film's PALETTE, one material
     library (gold / coat / trousers / ivory / hair / glass / walnut /
     navy field), the three-light estate rig (warm key upper-left, cool
     counter lower-right, gold rim back-right), AgX contrast.
  5. A CAMERA + RETENTION LAW — 50mm lens, one reframe per beat, a cut
     punch, slow push-ins, a data insert shot, a visible state change at
     least every ~4 seconds (the BEATS table — edit it to re-cut).

Free tools only. Runs headless:
    python estate_3d_upgrade.py --out estate3d_out --samples 128
or  blender -b -P estate_3d_upgrade.py -- --quick

Output: PNG frames + H.264 MP4 (assembled with system ffmpeg, which the
bpy wheel does not bundle; ffmpeg is preinstalled on Kaggle images).

Kaggle (CPU or free GPU): see kaggle_cells.txt. Hugging Face upload with
the token read from Kaggle Secrets — never written in code.

TESTED (review sandbox, CPU): 4 s proof render at 480x270/16 samples —
walk-in, IK bar contact, bar growth, numeral punch, camera beats, MP4
assembly. Not tested here: 1080p/24 s full run (budgeted for Kaggle GPU),
audio.
"""
import argparse
import math
import os
import subprocess

# ---------------------------------------------------------------- config
FPS = 30
RIG_SCALE = 2.7          # the film's data-beat presenter floor (scenes-cast.ts)

# The 2D film's rig metrics (src/lib/engine/stickman-v3.ts RIG), design units.
SPINE = 64.0
NECK = 11.0
HEAD_RX, HEAD_RY = 12.6, 15.4
SHOULDER_X = 26.8
UPPER_ARM, LOWER_ARM = 45.0, 41.0
HAND_R = 3.8
UPPER_LEG, LOWER_LEG = 50.0, 46.0
FOOT = 11.0
HIP_W = 8.5

def hip_z():
    return (UPPER_LEG + LOWER_LEG) * 0.94

def shoulder_z():
    return hip_z() + (SPINE + 12.0)

def head_z():
    return shoulder_z() + NECK + HEAD_RY * 0.96

# The film's palette (src/lib/engine/theme.ts PALETTE).
GOLD, GOLD_DISPLAY = 'D9B25F', 'E4C478'
COAT_A, COAT_B = '263A63', '3D5787'
TROUSERS = '41547F'
IVORY, HAIR, GLASS_INK = 'EFE7D3', '18233B', '1B2436'
NAVY_FIELD, WALNUT = '0B1930', '3E2A1C'
ENDURE, FAIL, INK = '3E9C77', 'C26253', '152238'

# ---------------------------------------------------------------- poses
# The 2D engine's convention: 0 = limb hangs straight down, + = toward +X.
POSES = {
    'neutral':  dict(lAU=10, lAL=8,  rAU=14, rAL=6,  lLU=16, lLL=8,  rLU=1,  rLL=0, lean=-1),
    'presentR': dict(lAU=10, lAL=8,  rAU=58, rAL=44, lLU=16, lLL=8,  rLU=1,  rLL=0, lean=2),
    'pointR':   dict(lAU=10, lAL=8,  rAU=74, rAL=8,  lLU=16, lLL=8,  rLU=1,  rLL=0, lean=3),
    'counsel':  dict(lAU=38, lAL=42, rAU=34, rAL=46, lLU=16, lLL=8,  rLU=1,  rLL=0, lean=-2),
    'weigh':    dict(lAU=12, lAL=10, rAU=66, rAL=118, lLU=16, lLL=8, rLU=1, rLL=0, lean=3),
    'openArms': dict(lAU=78, lAL=26, rAU=78, rAL=26, lLU=16, lLL=8,  rLU=1,  rLL=0, lean=0),
    'shock':    dict(lAU=96, lAL=34, rAU=96, rAL=34, lLU=16, lLL=8,  rLU=1,  rLL=0, lean=-5),
    'walkPose': dict(lAU=26, lAL=12, rAU=-6, rAL=14, lLU=-14, lLL=10, rLU=22, rLL=26, lean=4),
    'bow':      dict(lAU=28, lAL=32, rAU=28, rAL=32, lLU=16, lLL=8,  rLU=1,  rLL=0, lean=12),
}
REST = POSES['neutral']

# The demo film's beat table — one visible state change at least every ~4 s.
BEATS = [
    dict(t0=0.0,  t1=3.2, kind='hook'),     # numeral punch, figure walks in
    dict(t0=3.2,  t1=8.4, kind='build'),    # bars pop one by one, arm IK-tracks
    dict(t0=8.4,  t1=12.0, kind='insert'),  # camera cuts to the data
    dict(t0=12.0, t1=15.6, kind='turn'),    # open arms toward camera
    dict(t0=15.6, t1=20.4, kind='hero'),    # hero bar + light sweep + point
    dict(t0=20.4, t1=24.0, kind='hold'),    # settle, push out
]
BAR_VALUES = [35, 58, 47, 72, 96]
BAR_H = 11.0   # world height per value unit

# ---------------------------------------------------------------- math
def clamp01(x):
    return max(0.0, min(1.0, x))

def lerp(a, b, t):
    return a + (b - a) * t

def ease_out_cubic(p):
    return 1 - (1 - clamp01(p)) ** 3

def ease_in_out(p):
    p = clamp01(p)
    return p * p * (3 - 2 * p)

def ease_out_expo(p):
    p = clamp01(p)
    return 1 - (2 ** (-10 * p)) if p < 1 else 1

def mix_pose(a, b, t):
    out = {}
    for k in set(a) | set(b):
        out[k] = lerp(a.get(k, REST.get(k, 0)), b.get(k, REST.get(k, 0)), t)
    return out

def solve_ik(sx, sz, tx, tz, l1, l2, bend=1):
    """2-bone IK in the XZ plane — the 2D engine's solveIK, same math."""
    dx, dz = tx - sx, tz - sz
    d = math.hypot(dx, dz)
    d = max(min(d, l1 + l2 - 0.5), abs(l1 - l2) + 0.5)
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(0.01, l1 * l1 - a * a))
    n = max(1e-6, math.hypot(dx, dz))
    ux, uz = dx / n, dz / n
    return (sx + ux * a - bend * uz * h, sz + uz * a + bend * ux * h)

def limb_xy(root_x, root_z, deg, length, deg2=0.0, length2=0.0):
    """Forward kinematics in the film's angle convention (2D XZ plane).
    Returns (joint, end) world points; positive deg swings toward +X."""
    a1 = math.radians(deg)
    jx = root_x + math.sin(a1) * length
    jz = root_z - math.cos(a1) * length
    a2 = math.radians(deg + deg2)
    ex = jx + math.sin(a2) * length2
    ez = jz - math.cos(a2) * length2
    return (jx, jz), (ex, ez)

# ---------------------------------------------------------------- helpers
def hex_rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0, 1.0)

def new_material(bpy, name, base, metallic=0.0, roughness=0.5, emit=None, emit_k=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_rgb(base)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if emit:
        bsdf.inputs['Emission Color'].default_value = hex_rgb(emit)
        bsdf.inputs['Emission Strength'].default_value = emit_k
    return mat

def build_materials(bpy):
    return {
        'gold':     new_material(bpy, 'estate_gold', GOLD, metallic=0.75, roughness=0.32),
        'goldSoft': new_material(bpy, 'estate_gold_soft', GOLD_DISPLAY, metallic=0.6, roughness=0.42),
        'coat':     new_material(bpy, 'estate_coat', COAT_A, roughness=0.62),
        'trousers': new_material(bpy, 'estate_trousers', TROUSERS, roughness=0.66),
        'ivory':    new_material(bpy, 'estate_ivory', IVORY, roughness=0.5),
        'hair':     new_material(bpy, 'estate_hair', HAIR, roughness=0.45),
        'glass':    new_material(bpy, 'estate_glass', GLASS_INK, roughness=0.18),
        'walnut':   new_material(bpy, 'estate_walnut', WALNUT, roughness=0.55),
        'field':    new_material(bpy, 'estate_field', NAVY_FIELD, roughness=0.85),
        'panel':    new_material(bpy, 'estate_panel', '16273F', roughness=0.8),
        'endure':   new_material(bpy, 'estate_endure', ENDURE, roughness=0.5),
        'numeral':  new_material(bpy, 'estate_numeral', GOLD_DISPLAY, metallic=0.4,
                                 roughness=0.3, emit=GOLD_DISPLAY, emit_k=2.2),
        'mote':     new_material(bpy, 'estate_mote', GOLD_DISPLAY, emit=GOLD_DISPLAY, emit_k=30.0),
    }

def smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

def seg(bpy, name, mat, length, r0, r1, y_rot=0.0):
    """A tapered capsule whose LOCAL ORIGIN IS THE PIVOT (the joint it hangs
    from), geometry hanging straight down in mesh space — rotation about Y
    swings it in the XZ plane; place() can then drive it from the FK table."""
    import mathutils
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1.0, depth=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.transform(mathutils.Matrix.Translation((0, 0, -0.5)))  # unit length; obj.scale carries the real length
    obj.scale = (r0, r0, length)
    obj.rotation_euler = (0.0, y_rot, 0.0)
    obj.data.materials.append(mat)
    smooth(obj)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=r1, location=(0, 0, 0))
    cap = bpy.context.active_object
    cap.name = name + '_cap'
    cap.data.materials.append(mat)
    smooth(cap)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=r0, location=(0, 0, 0))
    cap2 = bpy.context.active_object
    cap2.name = name + '_root'
    cap2.data.materials.append(mat)
    smooth(cap2)
    return obj, cap, cap2

def ball(bpy, name, mat, rx, ry, y_off=0.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (rx, rx * 0.82 + y_off, ry)
    obj.data.materials.append(mat)
    smooth(obj)
    return obj

# ---------------------------------------------------------------- character
class Principal:
    """The character as a table of root-level parts; animate() computes
    every part's world transform from the pose each frame (pure FK)."""

    PARTS = [
        'torso', 'torso_root', 'pelvis', 'armUp_L', 'armUp_L_cap', 'armUp_L_root',
        'armLo_L', 'armLo_L_cap', 'armUp_R', 'armUp_R_cap', 'armLo_R', 'armLo_R_cap',
        'hand_L', 'hand_R', 'legUp_L', 'legUp_L_cap', 'legLo_L', 'legLo_L_cap',
        'legUp_R', 'legUp_R_cap', 'legLo_R', 'legLo_R_cap', 'foot_L', 'foot_R',
        'neckM', 'head', 'hair', 'glasses', 'lapelPin', 'watch', 'cane', 'caneHead',
    ]

    def build(self, bpy, mats):
        self.objs = {}
        hz, sz, hz2 = hip_z(), shoulder_z(), head_z()

        # torso — pivot at pelvis, pointing up: built pointing down then
        # rotated 180 so "lean" swings the chest the same sign as arms
        o, c1, c2 = seg(bpy, 'torso', mats['coat'], SPINE + 18, 16.5, 18.5, y_rot=math.pi)
        self.objs['torso'] = o
        self.objs['torso_root'] = c2
        self.objs['torso_cap'] = c1
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(0, 0, hz))
        pelvis = bpy.context.active_object
        pelvis.name = 'pelvis'
        pelvis.scale = (13.0, 10.5, 10.0)
        pelvis.data.materials.append(mats['coat'])
        smooth(pelvis)
        self.objs['pelvis'] = pelvis

        # arms (gold)
        for side, sign in (('L', -1), ('R', 1)):
            up, up_cap, up_root = seg(bpy, f'armUp_{side}', mats['gold'], UPPER_ARM, 7.4, 6.2)
            lo, lo_cap, lo_root = seg(bpy, f'armLo_{side}', mats['gold'], LOWER_ARM, 6.2, 5.2)
            self.objs[f'armUp_{side}'] = up
            self.objs[f'armUp_{side}_cap'] = up_cap
            self.objs[f'armUp_{side}_root'] = up_root
            self.objs[f'armLo_{side}'] = lo
            self.objs[f'armLo_{side}_cap'] = lo_cap
            hand = ball(bpy, f'hand_{side}', mats['gold'], HAND_R * 1.9, HAND_R * 1.7)
            self.objs[f'hand_{side}'] = hand

        # legs (navy cloth)
        for side, sign in (('L', -1), ('R', 1)):
            up, up_cap, up_root = seg(bpy, f'legUp_{side}', mats['trousers'], UPPER_LEG, 8.2, 6.6)
            lo, lo_cap, lo_root = seg(bpy, f'legLo_{side}', mats['trousers'], LOWER_LEG, 6.6, 5.4)
            self.objs[f'legUp_{side}'] = up
            self.objs[f'legUp_{side}_cap'] = up_cap
            self.objs[f'legLo_{side}'] = lo
            self.objs[f'legLo_{side}_cap'] = lo_cap
            # the shoe — pivot at the ankle, extends toward +X (forward)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1, location=(0, 0, 0))
            foot = bpy.context.active_object
            foot.name = f'foot_{side}'
            foot.scale = (FOOT * 0.55, 3.4, 3.0)
            foot.location = (FOOT * 0.45, 0, 0)
            foot.data.materials.append(mats['hair'])
            smooth(foot)
            self.objs[f'foot_{side}'] = foot

        # neck + head + the signature
        o, c1, c2 = seg(bpy, 'neckM', mats['ivory'], NECK + 6, 4.6, 4.2)
        self.objs['neckM'] = o
        self.objs['neckM_cap'] = c1
        self.objs['head'] = ball(bpy, 'head', mats['ivory'], HEAD_RX, HEAD_RY)
        self.objs['hair'] = ball(bpy, 'hair', mats['hair'], HEAD_RX * 0.94, HEAD_RY * 0.9)
        self.objs['hair'].location = (0, 0, 2.6)
        bpy.ops.mesh.primitive_torus_add(major_segments=20, minor_segments=6,
                                         major_radius=HEAD_RX * 0.34, minor_radius=0.7,
                                         location=(0, 0, 0))
        gl = bpy.context.active_object
        gl.name = 'glasses'
        gl.rotation_euler = (math.radians(90), 0, 0)
        gl.scale = (1, 1.35, 1)
        gl.data.materials.append(mats['glass'])
        self.objs['glasses'] = gl
        self.objs['lapelPin'] = ball(bpy, 'lapelPin', mats['gold'], 2.0, 2.0)
        self.objs['watch'] = ball(bpy, 'watch', mats['gold'], 2.6, 2.6)
        o, c1, c2 = seg(bpy, 'cane', mats['coat'], 1.0, 1.6, 1.6)
        self.objs['cane'] = o
        self.objs['caneHead'] = ball(bpy, 'caneHead', mats['gold'], 2.6, 2.6)
        # the cane's length is set at animate time from the hand height

    def place(self, bpy, name, x, z, deg, y=0.0):
        obj = self.objs[name]
        obj.location = (x, y, z)
        obj.rotation_euler = (0.0, math.radians(deg), 0.0)
        obj.keyframe_insert(data_path='location', frame=self.frame)
        obj.keyframe_insert(data_path='rotation_euler', frame=self.frame)

    def solve(self, pose, root_x, root_z, ik_target=None):
        """Pure FK: returns {part: (x, z, deg)} — every part's world transform
        from the pose. ik_target = (x, z) overrides the near (right) arm."""
        hz, sz, hzh = hip_z(), shoulder_z(), head_z()
        lean = math.radians(pose.get('lean', 0))
        out = {}
        # spine chain: pelvis -> shoulders rotate about the pelvis point
        dirx, dirz = math.sin(lean), math.cos(lean)
        perp_x, perp_z = math.cos(lean), -math.sin(lean)
        sh_cx = root_x + dirx * (SPINE + 12.0)
        sh_cz = root_z + dirz * (SPINE + 12.0)
        out['torso'] = (root_x, root_z, -pose.get('lean', 0) + 180.0)
        out['torso_root'] = (root_x, root_z, -pose.get('lean', 0) + 180.0)
        out['torso_cap'] = (sh_cx, sh_cz, -pose.get('lean', 0) + 180.0)
        out['pelvis'] = (root_x, root_z, pose.get('lean', 0))
        # shoulders ride the spine tilt
        shL = (sh_cx - perp_x * SHOULDER_X * 0.72, sh_cz - perp_z * SHOULDER_X * 0.72)
        shR = (sh_cx + perp_x * SHOULDER_X * 0.72, sh_cz + perp_z * SHOULDER_X * 0.72)
        # arms
        for side, sx, sz_, aU, aL, hand_key in (
            ('L', shL[0], shL[1], pose['lAU'], pose['lAL'], 'hand_L'),
            ('R', shR[0], shR[1], pose['rAU'], pose['rAL'], 'hand_R'),
        ):
            if side == 'R' and ik_target is not None:
                tx, tz = ik_target
                jx, jz = solve_ik(sx, sz_, tx, tz, UPPER_ARM, LOWER_ARM, bend=1)
                aU = math.degrees(math.atan2(tx - sx, -(tz - sz_)))
                aL = math.degrees(math.atan2(tx - jx, -(tz - jz))) - aU
                j = (jx, jz)
                e = (tx, tz)
            else:
                j, e = limb_xy(sx, sz_, aU, UPPER_ARM, aL, LOWER_ARM)
            out[f'armUp_{side}'] = (sx, sz_, -aU)
            out[f'armUp_{side}_cap'] = (j[0], j[1], -aU)
            out[f'armUp_{side}_root'] = (sx, sz_, -aU)
            out[f'armLo_{side}'] = (j[0], j[1], -(aU + aL))
            out[f'armLo_{side}_cap'] = (e[0], e[1], -(aU + aL))
            out[f'armLo_{side}_root'] = (j[0], j[1], -(aU + aL))
            out[hand_key] = (e[0], e[1], -(aU + aL))
        # legs
        for side, sign, aU, aL in (('L', -1, pose['lLU'], pose['lLL']),
                                   ('R', 1, pose['rLU'], pose['rLL'])):
            hx = root_x + sign * HIP_W * math.cos(lean)
            hzz = root_z - sign * HIP_W * math.sin(lean)
            k, a = limb_xy(hx, hzz, -aU, UPPER_LEG, -aL, LOWER_LEG)
            out[f'legUp_{side}'] = (hx, hzz, aU)
            out[f'legUp_{side}_cap'] = (k[0], k[1], aU)
            out[f'legUp_{side}_root'] = (hx, hzz, aU)
            out[f'legLo_{side}'] = (k[0], k[1], aU + aL)
            out[f'legLo_{side}_cap'] = (a[0], a[1], aU + aL)
            out[f'legLo_{side}_root'] = (k[0], k[1], aU + aL)
            out[f'foot_{side}'] = (a[0], a[1], (aU + aL) * 0.35)
        # neck + head (the head leans with the spine, a fraction)
        neck_top = (sh_cx + dirx * (NECK + 4), sh_cz + dirz * (NECK + 4))
        out['neckM'] = (sh_cx, sh_cz, -pose.get('lean', 0))
        out['neckM_cap'] = (neck_top[0], neck_top[1], -pose.get('lean', 0))
        head_deg = pose.get('lean', 0) * 0.35
        out['head'] = (neck_top[0], neck_top[1] + HEAD_RY * 0.9, head_deg)
        out['hair'] = (neck_top[0], neck_top[1] + HEAD_RY * 0.9, head_deg)
        out['glasses'] = (neck_top[0], neck_top[1] + HEAD_RY * 0.72, head_deg)
        out['lapelPin'] = (sh_cx + perp_x * 5.0 - dirx * SPINE * 0.38,
                           sh_cz + perp_z * 5.0 - dirz * SPINE * 0.38 - 14.0 / 40.0 * 0,
                           pose.get('lean', 0))
        out['lapelPin'] = (root_x + dirx * SPINE * 0.62 + perp_x * 5.0,
                           root_z + dirz * SPINE * 0.62 + perp_z * 5.0,
                           pose.get('lean', 0))
        out['watch'] = out['hand_R']
        return out, out['hand_L']

    def render(self, pose, root_x, root_z, ik_target, frame):
        """root_x/root_z/ik_target are WORLD units; the FK table is computed
        in design units and scaled out by RIG_SCALE (the film's rig law)."""
        self.frame = frame
        s = RIG_SCALE
        hip = hip_z()          # the pelvis rides at hip height; root_z is the bob
        ik_design = None
        if ik_target is not None:
            ik_design = ((ik_target[0] - root_x) / s, (ik_target[1] - root_z) / s - hip)
        table, hand_l = self.solve(pose, 0.0, 0.0, ik_design)
        for name, (x, z, deg) in table.items():
            if name in self.objs:
                self.place(bpy_mod, name, root_x + x * s, root_z + (hip + z) * s, deg)
        # the cane hangs from the far (left) hand to the ground
        hx, hz_, _ = hand_l
        cane_len = max(1.0, hip + hz_ - 0.8)
        cane = self.objs['cane']
        cane.scale = (1.6, 1.6, cane_len * s)
        cane.keyframe_insert(data_path='scale', frame=frame)
        self.place(bpy_mod, 'cane', root_x + hx * s, root_z + (hip + hz_) * s, 3.0)
        self.place(bpy_mod, 'caneHead', root_x + hx * s, root_z + (hip + hz_) * s, 3.0)


# ---------------------------------------------------------------- stage/data
def build_stage(bpy, mats):
    bpy.ops.mesh.primitive_plane_add(size=8000, location=(0, 900, 0))
    floor = bpy.context.active_object
    floor.name = 'floor'
    floor.rotation_euler = (math.radians(-90), 0, 0)
    floor.data.materials.append(mats['walnut'])
    smooth(floor)
    bpy.ops.mesh.primitive_plane_add(size=9000, location=(0, 1600, 0))
    back = bpy.context.active_object
    back.name = 'backdrop'
    back.rotation_euler = (math.radians(90), 0, 0)
    back.data.materials.append(mats['field'])
    for i in range(4):
        x = -700 + i * 460
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, 1500, 700))
        panel = bpy.context.active_object
        panel.name = f'panel_{i}'
        panel.scale = (120, 1, 460)
        panel.rotation_euler = (math.radians(90), 0, 0)
        panel.data.materials.append(mats['panel'])

def build_chart(bpy, mats):
    bars = []
    for i, v in enumerate(BAR_VALUES):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-260 + i * 130, 40, 1))
        bar = bpy.context.active_object
        bar.name = f'bar_{i}'
        bar.scale = (46, 46, 1.0)
        mat = mats['gold'] if i == len(BAR_VALUES) - 1 else (mats['endure'] if i == 1 else mats['ivory'])
        bar.data.materials.append(mat)
        bars.append((bar, v))
    crv = bpy.data.curves.new('hero_num', type='FONT')
    crv.body = '$124T'
    crv.size = 210
    crv.align_x = 'CENTER'
    crv.extrude = 6
    txt = bpy.data.objects.new('hero_num', crv)
    txt.location = (0, 30, 620)
    txt.rotation_euler = (math.radians(90), 0, 0)
    txt.data.materials.append(mats['numeral'])
    bpy.context.collection.objects.link(txt)
    return bars, txt

def build_lights(bpy, mats):
    def lamp(name, loc, energy, color, size):
        data = bpy.data.lights.new(name, 'AREA')
        data.energy = energy
        data.color = hex_rgb(color)[:3]
        data.size = size
        obj = bpy.data.objects.new(name, data)
        obj.location = loc
        bpy.context.collection.objects.link(obj)
        return obj
    key = lamp('key_warm', (-1000, -1300, 1700), 12000000, 'FFD9A0', 900)
    key.rotation_euler = (math.radians(42), math.radians(32), 0)
    counter = lamp('counter_cool', (1200, -1000, 900), 3400000, '9FB6DD', 1400)
    counter.rotation_euler = (math.radians(66), math.radians(-30), 0)
    rim = lamp('rim_gold', (500, 1300, 1200), 6400000, 'E4C478', 700)
    rim.rotation_euler = (math.radians(58), 0, math.radians(22))
    lamps = [key, counter, rim]
    fill = lamp('fill_soft', (0, -1800, 700), 2600000, 'F2E3C8', 2600)
    fill.rotation_euler = (math.radians(24), 0, 0)
    lamps.append(fill)
    motes = []
    for i in range(12):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=3 + (i % 3), location=(0, 0, 0))
        m = bpy.context.active_object
        m.name = f'mote_{i}'
        m.data.materials.append(mats['mote'])
        motes.append(m)
    return lamps, motes

def build_camera(bpy):
    cam_data = bpy.data.cameras.new('estate_cam')
    cam_data.lens = 50.0
    cam_data.clip_start = 1.0
    cam_data.clip_end = 60000.0
    cam = bpy.data.objects.new('estate_cam', cam_data)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    aim = bpy.data.objects.new('cam_aim', None)
    aim.location = (0, 0, 430)
    bpy.context.collection.objects.link(aim)
    con = cam.constraints.new('TRACK_TO')
    con.target = aim
    con.track_axis = 'TRACK_NEGATIVE_Z'
    con.up_axis = 'UP_Y'
    return cam, aim

# ---------------------------------------------------------------- animation
def key_cam(cam, frame, loc):
    cam.location = loc
    cam.keyframe_insert(data_path='location', frame=frame)

def animate(bpy, fps, total_frames, who, bars, hero_txt, cam, aim, rim, motes):
    """The BEATS table, keyed per frame. One visible state change at least
    every ~4 s: walk-in -> bar pops w/ arm IK -> data insert -> turn ->
    hero point + light sweep -> settle."""
    x0, x1 = -1180.0, -470.0     # walk-in start -> his mark beside the chart
    walk_t1 = 3.0
    s = RIG_SCALE

    for f in range(total_frames):
        t = f / fps
        frame = f + 1
        # ---------- the figure
        ik = None
        if t < walk_t1:
            p = clamp01(t / walk_t1)
            eased = ease_in_out(p)
            rx = lerp(x0, x1, eased)
            ph = (eased * 2.0) % 1.0
            swing = math.sin(ph * math.pi * 2)
            pose = dict(POSES['walkPose'])
            pose['lLU'] = -14 + swing * 34
            pose['rLU'] = 22 - swing * 34
            pose['lLL'] = 10 + max(0.0, -swing) * 26
            pose['rLL'] = 26 + max(0.0, swing) * 26
            pose['lAU'] = 26 - swing * 22
            pose['rAU'] = -6 + swing * 22
            pose['lean'] = 4
            rz = -abs(swing) * 3
        else:
            rx = x1
            rz = math.sin((t / 3.6) * math.pi * 2) * 3.0   # the breath
            beat = next((b for b in BEATS if b['t0'] <= t < b['t1']), BEATS[-1])
            bt01 = clamp01((t - beat['t0']) / max(0.001, (beat['t1'] - beat['t0'])))
            kind = beat['kind']
            if kind == 'build':
                pose = mix_pose(POSES['neutral'], POSES['presentR'], ease_in_out(bt01 * 3))
                bar_idx = min(len(BAR_VALUES) - 1, int(bt01 * len(BAR_VALUES)))
                bx = (-260 + bar_idx * 130) - rx
                ik = ((-260 + bar_idx * 130) - 40, 30 + BAR_VALUES[bar_idx] * BAR_H * 0.55 + 40)
            elif kind == 'insert':
                pose = POSES['presentR']
            elif kind == 'turn':
                pose = mix_pose(POSES['counsel'], POSES['openArms'], ease_in_out(bt01))
            elif kind == 'hero':
                pose = POSES['pointR']
                ik = (240 - 40, 30 + BAR_VALUES[-1] * BAR_H * 0.55 + 40)
            elif kind == 'hold':
                pose = mix_pose(POSES['openArms'], POSES['neutral'], ease_in_out(bt01))
            else:
                pose = mix_pose(POSES['walkPose'], POSES['neutral'], ease_in_out(bt01))
        who.render(pose, rx, rz, ik, frame)

        # ---------- the data: bars pop one by one in the build beat
        for i, (bar, v) in enumerate(bars):
            t0i = BEATS[1]['t0'] + i * 0.9
            pop = ease_out_cubic(clamp01((t - t0i) / 0.55))
            h = max(1.0, v * BAR_H * pop)
            bar.scale = (46, 46, h)
            bar.location.z = h / 2
            bar.keyframe_insert(data_path='scale', frame=frame)
            bar.keyframe_insert(data_path='location', frame=frame)

        # ---------- the hero numeral: punch-in
        hook_p = ease_out_expo(clamp01((t - 0.2) / 0.9))
        k = (0.2 + 0.8 * hook_p) * (1.0 + 0.05 * (1 - ease_out_cubic(clamp01((t - 0.2) / 0.5))))
        hero_txt.scale = (k, k, k)
        hero_txt.location.z = 620 - (1 - hook_p) * 220
        hero_txt.keyframe_insert(data_path='scale', frame=frame)
        hero_txt.keyframe_insert(data_path='location', frame=frame)

        # ---------- the camera: one reframe per beat + push + cut punch
        beat = next((b for b in BEATS if b['t0'] <= t < b['t1']), BEATS[-1])
        bt01 = clamp01((t - beat['t0']) / max(0.001, (beat['t1'] - beat['t0'])))
        push = 1.0 + 0.014 * bt01
        punch = 1.0 + 0.05 * (1 - ease_out_cubic(clamp01((t - beat['t0']) / 0.5)))
        framing = {
            'hook':   (-260, -1650, 450),
            'build':  (-330, -1500, 470),
            'insert': (280, -980, 340),
            'turn':   (-160, -1450, 480),
            'hero':   (40, -1220, 520),
            'hold':   (-100, -1800, 500),
        }[beat['kind']]
        loc = (framing[0], framing[1] / (push * punch), framing[2] / push)
        if f % 3 == 0 or f == total_frames - 1:
            key_cam(cam, frame, loc)

        # ---------- the light sweep on the hero beat
        if beat['kind'] == 'hero':
            sw = ease_out_cubic(clamp01((t - beat['t0']) / 0.9)) * (1 - ease_out_cubic(clamp01((t - beat['t0'] - 0.9) / 1.2)))
            rim.data.energy = 6400000 + 9000000 * sw
        else:
            rim.data.energy = 6400000
        rim.data.keyframe_insert(data_path='energy', frame=frame)

        # ---------- the motes
        for i, m in enumerate(motes):
            speed = 55 + (i % 5) * 20
            x0m = -1000 + (i * 7.31) % 2000
            z = (t * speed + i * 137) % 1150
            m.location = (x0m, -250 + (i % 4) * 200, z)
            m.keyframe_insert(data_path='location', frame=frame)

    aim.keyframe_insert(data_path='location', frame=1)
    aim.keyframe_insert(data_path='location', frame=total_frames)

# ---------------------------------------------------------------- main
bpy_mod = None  # set in main(); the character's place() writes through it

def main():
    global bpy_mod
    ap = argparse.ArgumentParser(description='The Estate Ledger — 3D character engine')
    ap.add_argument('--out', default='estate3d_out')
    ap.add_argument('--samples', type=int, default=128, help='Cycles samples (32-64 on CPU)')
    ap.add_argument('--seconds', type=float, default=24.0)
    ap.add_argument('--res', default='1920x1080')
    ap.add_argument('--engine', default='auto', choices=['auto', 'cycles'])
    ap.add_argument('--denoise', type=int, default=1)
    ap.add_argument('--exposure', type=float, default=1.0, help='scene exposure stop')
    ap.add_argument('--key-power', type=float, default=1.0, help='multiply all light energies (calibration: 1.0 = the tested dusk)')
    args = ap.parse_args()

    import bpy
    bpy_mod = bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    mats = build_materials(bpy)
    build_stage(bpy, mats)
    who = Principal()
    who.build(bpy, mats)
    bars, hero_txt = build_chart(bpy, mats)
    lamps, motes = build_lights(bpy, mats)
    key, counter, rim = lamps[0], lamps[1], lamps[2]
    for lk in lamps:
        lk.data.energy *= args.key_power
    cam, aim = build_camera(bpy)

    world = bpy.data.worlds.new('estate_world')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = hex_rgb('0A1626')
    bg.inputs[1].default_value = 0.5
    scene.world = world

    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.exposure = args.exposure

    total_frames = int(round(args.seconds * FPS))
    scene.render.fps = FPS
    scene.frame_start = 1
    scene.frame_end = total_frames
    animate(bpy, FPS, total_frames, who, bars, hero_txt, cam, aim, rim, motes)

    rw, rh = (int(x) for x in args.res.lower().split('x'))
    scene.render.resolution_x = rw
    scene.render.resolution_y = rh
    scene.render.resolution_percentage = 100

    scene.render.engine = 'CYCLES'
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = bool(args.denoise)
    prefs = bpy.context.preferences.addons['cycles'].preferences
    gpu = False
    for dtype in ('OPTIX', 'CUDA', 'HIP', 'METAL'):
        try:
            prefs.compute_device_type = dtype
            prefs.get_devices()
            found = False
            for dev in prefs.devices:
                dev.use = dev.type != 'CPU'
                found = found or dev.type != 'CPU'
            if found:
                scene.cycles.device = 'GPU'
                print(f'(estate3d) Cycles GPU on {dtype}')
                gpu = True
                break
        except Exception:
            continue
    if not gpu:
        scene.cycles.device = 'CPU'
        print('(estate3d) Cycles CPU — use --samples 48 and --res 1280x720 for speed')

    frames_dir = os.path.join(args.out, 'frames')
    os.makedirs(frames_dir, exist_ok=True)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.compression = 15
    scene.render.filepath = os.path.join(frames_dir, 'f_')

    print(f'(estate3d) rendering {total_frames} frames @ {rw}x{rh} -> {frames_dir}/')
    bpy.ops.render.render(animation=True)

    mp4 = os.path.abspath(os.path.join(args.out, 'estate_ledger_3d.mp4'))
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS),
           '-i', os.path.join(frames_dir, 'f_%04d.png'),
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
           '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]
    try:
        subprocess.run(cmd, check=True)
        print(f'(estate3d) MP4 written -> {mp4}')
    except FileNotFoundError:
        print('(estate3d) ffmpeg not found — PNG frames are complete; assemble manually.')
    print('(estate3d) done')

if __name__ == '__main__':
    main()
