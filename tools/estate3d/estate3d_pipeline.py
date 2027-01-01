#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
estate3d_pipeline.py — "The Principal" as a real rigged 3D character (Blender 4.2+, Python).

Built procedurally, free tools only, no external assets:
  1. SIGNATURE RIGGED CHARACTER — one connected body mesh (skin modifier on a skeleton)
     skinned to a 22-bone armature by proximity weights. Legs and arms have 2-bone IK
     targets (empties): feet PLANT on the floor, hands REACH data. Head, hair, eyes,
     brows, round glasses and mouth are separate parts bound to the head bone.
  2. DATA INTERACTION — the figure walks to a 3D bar chart with a real gait (stance /
     swing, hip bob, counter arm swing, no foot slide), turns at its mark, and the
     hand IK target rides each bar top as the bar grows; the head follows the hand.
  3. STYLE SYSTEM — one STYLE dict (palette, materials, three-light rig + set wash + lamp pool,
     AgX, lens). Edit the dict, re-render; nothing else to touch.
  4. RETENTION PACING — the SHOTS table: no shot longer than 4 s and each shot changes
     the frame (walk-in -> bars pop -> 85 mm insert -> turn -> light sweep -> pull out).
  5. RENDER — Cycles (GPU if present, else CPU) -> PNG frames -> H.264 MP4.
     Every animated value is keyed on every frame from pure functions of time
     (scrub-safe, the same law the 2D engine follows).

Run (any Blender 4.2+; also works with the bpy wheel on Kaggle):
    blender -b -P estate3d_pipeline.py -- --out out_dir --res 960x540 --samples 32
    python3 estate3d_pipeline.py --out out_dir --res 1920x1080 --samples 64
"""
import argparse
import math
import os
import subprocess
import sys

FPS = 30

# ----------------------------------------------------------------- STYLE SYSTEM (one place)
STYLE = {
    'palette': {
        'gold': (0.85, 0.70, 0.37), 'gold_hi': (0.96, 0.89, 0.68),
        'coat': (0.15, 0.23, 0.39), 'trousers': (0.26, 0.33, 0.50),
        'ivory': (0.94, 0.90, 0.80), 'hair': (0.09, 0.14, 0.23), 'ink': (0.06, 0.10, 0.19),
        'wall': (0.04, 0.10, 0.19), 'walnut': (0.24, 0.16, 0.11), 'panel': (0.09, 0.15, 0.25),
        'bar': (0.88, 0.84, 0.74), 'bar_hero': (0.85, 0.70, 0.37), 'accent': (0.24, 0.61, 0.47),
    },
    # name: (kind, location, size, energy_w, color)
    'lights': {
        'key':  ('AREA', (-3.2, -3.4, 3.6), 2.4, 260,  (1.00, 0.80, 0.58)),   # warm key, upper-left
        'fill': ('AREA', ( 3.8, -2.8, 2.2), 3.0, 70,  (0.62, 0.76, 1.00)),   # cool fill, lower-right
        # (F-LD1) lights. 'wash' is the ORIGINAL rim lamp, unchanged in place/energy: it was really a set light
        # (floor pool + panel wash) sitting almost straight behind on the KEY's side, so it never drew an edge.
        # It is kept for the set and light-linked OFF the figure. 'rim' is the new 3/4 BACK edge light: high,
        # behind the figure and OPPOSITE the key (key is front-left, so the rim sits back-right: 2.6 m behind,
        # 4.2 m to the side, 1.9 m above the chest), light-linked to the figure only so the set is untouched.
        # Its "location" is that offset from the figure's chest; animate() hooks the lamp to the walking figure
        # and aims it, so the back edge (screen-right, away from the key) always catches the line. (A rim at
        # the key's exact mirror angle, 40 deg, only lit the diffuse coat; the metallic gold limbs need the lamp
        # further round the side before their specular line lands on the silhouette.)
        'wash': ('AREA', (-0.4,  4.6, 3.2), 1.0, 520,  (1.00, 0.84, 0.52)),
        'rim':  ('AREA', ( 4.2,  2.6, 1.9), 0.5, 1800, (1.00, 0.84, 0.52)),
        'pool': ('SPOT', ( 0.4, -0.6, 4.6), 0.6, 420,  (1.00, 0.86, 0.62)),   # the lamp pool on the floor
    },
    'camera': {'lens_wide': 50.0, 'lens_insert': 85.0, 'fstop': 2.8},
    'world':  {'color': (0.03, 0.06, 0.12), 'strength': 0.35},
}

# ----------------------------------------------------------------- SHOT LIST (retention pacing)
SHOTS = [
    dict(t0=0.0,  t1=3.0, kind='walk_in'),    # figure walks in, hero numeral lands
    dict(t0=3.0,  t1=7.0, kind='build'),      # bars pop one by one, hand rides each bar top
    dict(t0=7.0,  t1=10.0, kind='insert'),    # 85 mm cut on the hero bar + numeral
    dict(t0=10.0, t1=13.0, kind='turn'),      # figure turns to camera, open gesture
    dict(t0=13.0, t1=16.0, kind='hero'),      # light sweep, point at the hero bar
    dict(t0=16.0, t1=19.0, kind='pull_out'),  # settle, slow pull out
]
BAR_VALUES = [35, 58, 47, 72, 96]
HERO_TEXT = '$124T'
BAR_H = 0.0125                      # metres per value unit
BAR_W, BAR_GAP = 0.16, 0.14          # chart pitch 0.30 m: one step per bar inside the arm's REACH_CLAMP envelope
BARS_X0, MARK_X, FIG_Y = 0.62, 0.10, -0.35   # first bar x; the figure's mark; he stands 0.35 m in FRONT of the chart plane and steps along it

# ----------------------------------------------------------------- easing
def clamp01(x): return max(0.0, min(1.0, x))
def lerp(a, b, t): return a + (b - a) * t
def ease_out_cubic(p): p = clamp01(p); return 1 - (1 - p) ** 3
def ease_in_out(p): p = clamp01(p); return p * p * (3 - 2 * p)
def ease_out_expo(p): p = clamp01(p); return 1 - 2 ** (-10 * p) if p < 1 else 1.0
def ease_out_back(p, s=1.2):
    p = clamp01(p) - 1
    return 1 + p * p * ((s + 1) * p + s)
def window(t, t0, t1, edge=0.25):
    """1 inside [t0,t1] with eased 0.25 s edges."""
    return min(clamp01((t - t0) / edge), clamp01((t1 - t) / edge))

# ----------------------------------------------------------------- helpers
def hexc(c): return (c[0], c[1], c[2], 1.0)

def material(name, color, metallic=0.0, roughness=0.5, emission=None, emit_strength=0.0, sheen=0.0):
    import bpy
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc(color)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = roughness
    if 'Sheen Weight' in b.inputs:
        b.inputs['Sheen Weight'].default_value = sheen
    if emission is not None:
        b.inputs['Emission Color'].default_value = hexc(emission)
        b.inputs['Emission Strength'].default_value = emit_strength
    return mat

def build_materials():
    p = STYLE['palette']
    return {
        'gold': material('gold', p['gold'], metallic=0.9, roughness=0.28),
        'coat': material('coat', p['coat'], roughness=0.62, sheen=0.35),
        'trousers': material('trousers', p['trousers'], roughness=0.66, sheen=0.25),
        'ivory': material('ivory', p['ivory'], roughness=0.5),
        'hair': material('hair', p['hair'], roughness=0.42),
        'ink': material('ink', p['ink'], roughness=0.35),
        'wall': material('wall', p['wall'], roughness=0.85),
        'panel': material('panel', p['panel'], roughness=0.75),
        'walnut': material('walnut', p['walnut'], roughness=0.32),
        'bar': material('bar', p['bar'], roughness=0.45),
        'bar_hero': material('bar_hero', (0.85, 0.62, 0.25), metallic=0.3, roughness=0.3),
        'accent': material('accent', p['accent'], roughness=0.5),
        'numeral': material('numeral', p['gold_hi'], metallic=0.3, roughness=0.3,
                           emission=p['gold_hi'], emit_strength=1.6),
        'label': material('label', p['ivory'], roughness=0.5, emission=p['ivory'], emit_strength=0.9),
    }

def set_active(obj):
    import bpy
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

def apply_modifier(obj, name):
    import bpy
    set_active(obj)
    bpy.ops.object.modifier_apply(modifier=name)

def smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True

# ----------------------------------------------------------------- skeleton (metres; the figure faces -Y)
# bone: (head, tail, parent)
BONES = {
    'root':        ((0, 0, 0.00), (0, 0, 0.12), None),
    'hips':        ((0, 0, 0.96), (0, 0, 1.06), 'root'),
    'spine':       ((0, 0, 1.06), (0, 0, 1.26), 'hips'),
    'chest':       ((0, 0, 1.26), (0, 0, 1.45), 'spine'),
    'neck':        ((0, 0, 1.45), (0, 0, 1.54), 'chest'),
    'head':        ((0, 0, 1.54), (0, 0, 1.80), 'neck'),
    'shoulder.L':  ((0, 0, 1.43), (0.19, 0, 1.43), 'chest'),
    'shoulder.R':  ((0, 0, 1.43), (-0.19, 0, 1.43), 'chest'),
    'upper_arm.L': ((0.19, 0, 1.43), (0.215, 0.03, 1.17), 'shoulder.L'),
    'forearm.L':   ((0.215, 0.03, 1.17), (0.235, -0.02, 0.92), 'upper_arm.L'),
    'hand.L':      ((0.235, -0.02, 0.92), (0.24, -0.03, 0.82), 'forearm.L'),
    'upper_arm.R': ((-0.19, 0, 1.43), (-0.215, 0.03, 1.17), 'shoulder.R'),
    'forearm.R':   ((-0.215, 0.03, 1.17), (-0.235, -0.02, 0.92), 'upper_arm.R'),
    'hand.R':      ((-0.235, -0.02, 0.92), (-0.24, -0.03, 0.82), 'forearm.R'),
    'thigh.L':     ((0.09, 0, 0.96), (0.09, -0.025, 0.51), 'hips'),
    'shin.L':      ((0.09, -0.025, 0.51), (0.09, 0.0, 0.09), 'thigh.L'),
    'foot.L':      ((0.09, 0, 0.085), (0.09, -0.15, 0.05), 'shin.L'),
    'thigh.R':     ((-0.09, 0, 0.96), (-0.09, -0.025, 0.51), 'hips'),
    'shin.R':      ((-0.09, -0.025, 0.51), (-0.09, 0.0, 0.09), 'thigh.R'),
    'foot.R':      ((-0.09, 0, 0.085), (-0.09, -0.15, 0.05), 'shin.R'),
}
# (U1c) the hand IK chain is upper arm + forearm + hand and its target is the hand TIP (hand tail), so the
# reach envelope is the whole chain. The tip target is clamped to REACH_CLAMP from the shoulder: every bar
# point inside that radius is touched exactly, farther ones are pointed at with the elbow still bent.
ARM_CHAIN = sum(math.dist(BONES[n][0], BONES[n][1]) for n in ('upper_arm.L', 'forearm.L', 'hand.L'))
REACH_CLAMP = 0.90 * ARM_CHAIN        # 0.557 m (chain 0.619 m)
# body flesh: (head_pos, tail_pos, radius_head(x,y), radius_tail(x,y), bone, material)
def _flesh():
    F = []
    F.append(((0, 0, 0.96), (0, 0, 1.06), (0.13, 0.10), (0.14, 0.098), 'spine', 'coat'))
    F.append(((0, 0, 1.06), (0, 0, 1.26), (0.14, 0.098), (0.17, 0.105), 'chest', 'coat'))
    F.append(((0, 0, 1.26), (0, 0, 1.45), (0.17, 0.105), (0.095, 0.08), 'chest', 'coat'))
    F.append(((0, 0, 1.45), (0, 0, 1.54), (0.095, 0.08), (0.048, 0.048), 'neck', 'ivory'))
    for s, sg in (('L', 1), ('R', -1)):
        F.append(((0, 0, 1.43), (0.19 * sg, 0, 1.43), (0.068, 0.064), (0.066, 0.062), f'shoulder.{s}', 'coat'))
        F.append(((0.19 * sg, 0, 1.43), (0.215 * sg, 0.03, 1.17), (0.060, 0.058), (0.050, 0.050), f'upper_arm.{s}', 'gold'))
        F.append(((0.215 * sg, 0.03, 1.17), (0.235 * sg, -0.02, 0.92), (0.050, 0.050), (0.042, 0.042), f'forearm.{s}', 'gold'))
        F.append(((0.235 * sg, -0.02, 0.92), (0.24 * sg, -0.03, 0.82), (0.042, 0.042), (0.032, 0.032), f'hand.{s}', 'gold'))
        F.append(((0, 0, 0.96), (0.09 * sg, 0, 0.96), (0.13, 0.10), (0.080, 0.080), 'hips', 'coat'))
        F.append(((0.09 * sg, 0, 0.96), (0.09 * sg, -0.025, 0.51), (0.080, 0.080), (0.060, 0.060), f'thigh.{s}', 'trousers'))
        F.append(((0.09 * sg, -0.025, 0.51), (0.09 * sg, 0.0, 0.085), (0.060, 0.060), (0.050, 0.050), f'shin.{s}', 'trousers'))
        F.append(((0.09 * sg, 0.0, 0.09), (0.09 * sg, -0.15, 0.02), (0.050, 0.050), (0.048, 0.038), f'foot.{s}', 'trousers'))
    return F
FLESH = _flesh()

def build_armature():
    import bpy
    arm = bpy.data.armatures.new('PrincipalArmature')
    rig = bpy.data.objects.new('Principal', arm)
    bpy.context.collection.objects.link(rig)
    set_active(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (h, t, parent) in BONES.items():
        b = arm.edit_bones.new(name)
        b.head, b.tail = h, t
        if parent:
            b.parent = arm.edit_bones[parent]
            if name.startswith('foot.'):
                b.use_connect = True
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig

def build_body(rig, mats):
    """One mesh made of capsules and ellipsoids (deterministic, no skin-modifier artefacts),
    skinned to the armature by proximity weights."""
    import bpy
    from mathutils import Vector, Matrix
    parts = []
    def finish(o, mat, part):
        o.data.materials.append(mat)
        smooth(o)
        vg = o.vertex_groups.new(name='part:' + part)
        vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        parts.append(o)
    def capsule(name, p0, p1, r0, r1, mat, segs=24):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = max(d.length, 1e-4)
        bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r0, radius2=r1, depth=L, location=(p0 + p1) * 0.5)
        o = bpy.context.active_object
        o.name = name
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        finish(o, mat, name)
        for q, r in ((p0, r0), (p1, r1)):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=12, radius=r, location=q)
            e = bpy.context.active_object
            e.name = name + '_cap'
            bpy.ops.object.transform_apply(location=True)
            finish(e, mat, name)
    def ellipsoid(name, loc, scale, mat, segs=32):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=16, radius=1.0, location=loc)
        o = bpy.context.active_object
        o.name = name
        o.scale = scale
        bpy.ops.object.transform_apply(location=True, scale=True)
        finish(o, mat, name)
    # torso: the tailored coat — chest, waist, pelvis
    ellipsoid('chest', (0, 0, 1.33), (0.175, 0.105, 0.20), mats['coat'])
    ellipsoid('waist', (0, 0, 1.12), (0.14, 0.095, 0.13), mats['coat'])
    ellipsoid('pelvis', (0, 0, 0.98), (0.145, 0.10, 0.10), mats['trousers'])
    capsule('neck', (0, 0, 1.42), (0, 0, 1.55), 0.046, 0.044, mats['ivory'])
    for s_, sg in (('L', 1), ('R', -1)):
        sh = (0.19 * sg, 0, 1.43); el = (0.215 * sg, 0.03, 1.17); wr = (0.235 * sg, -0.02, 0.92); kn = (0.24 * sg, -0.03, 0.83)
        ellipsoid(f'shoulder.{s_}', sh, (0.066, 0.062, 0.062), mats['coat'], 24)
        capsule(f'upper_arm.{s_}', sh, el, 0.058, 0.050, mats['gold'])
        capsule(f'forearm.{s_}', el, wr, 0.050, 0.042, mats['gold'])
        capsule(f'hand.{s_}', wr, kn, 0.036, 0.028, mats['gold'], 16)
        hip = (0.09 * sg, 0, 0.96); knee = (0.09 * sg, -0.025, 0.51); ank = (0.09 * sg, 0, 0.085)
        capsule(f'thigh.{s_}', hip, knee, 0.078, 0.060, mats['trousers'])
        capsule(f'shin.{s_}', knee, ank, 0.060, 0.050, mats['trousers'])
        ellipsoid(f'foot.{s_}', (0.09 * sg, -0.055, 0.045), (0.052, 0.10, 0.045), mats['hair'], 24)
    set_active(parts[0])
    for o in parts:
        o.select_set(True)
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = 'Body'
    order = ['coat', 'gold', 'trousers', 'ivory', 'hair']
    body.data.materials.clear()
    for m in order:
        body.data.materials.append(mats[m])
    # material per face: nearest skeleton segment — but a face never takes a material from an ARM segment
    # unless it is part of the arm. (Before this rule the chest/waist faces that lay close to the resting
    # upper arm were painted gold: the "jagged gold patches on the coat" that surfaced whenever the arm
    # swung away from the body.)
    ARM_SEGS = {f'{b}.{s}' for b in ('upper_arm', 'forearm', 'hand') for s in ('L', 'R')}
    segs = [(b, m, Vector(h), Vector(t)) for h, t, _, _, b, m in FLESH]
    for name in ('foot.L', 'foot.R'):
        segs.append((name, 'hair', Vector(BONES[name][0]), Vector(BONES[name][1])))
    def nearest(p, part):
        best, bd, bm = None, 1e9, 'coat'
        for b, m, a, e in segs:
            if b in ARM_SEGS and part not in ARM_SEGS:
                continue
            ab = e - a
            k = clamp01((p - a).dot(ab) / max(1e-9, ab.dot(ab)))
            d = (p - (a + ab * k)).length
            if d < bd:
                best, bd, bm = b, d, m
        return best, bm
    part_of = {}
    for g in body.vertex_groups:
        if g.name.startswith('part:'):
            part_of[g.index] = g.name[5:]
    vpart = [next((part_of[g.group] for g in v.groups if g.group in part_of), 'chest') for v in body.data.vertices]
    for poly in body.data.polygons:
        poly.material_index = order.index(nearest(poly.center, vpart[poly.vertices[0]])[1])
    # skinning policy: a vertex blends ONLY among the bones of its own part chain, so
    # torso vertices can never be dragged by an arm bone (no "wing" artefacts)
    chains = {
        'chest': ['hips', 'spine', 'chest', 'neck'], 'waist': ['hips', 'spine', 'chest'],
        'pelvis': ['hips', 'spine', 'thigh.L', 'thigh.R'], 'neck': ['chest', 'neck', 'head'],
    }
    for s_ in ('L', 'R'):
        chains[f'shoulder.{s_}'] = ['chest', f'shoulder.{s_}', f'upper_arm.{s_}']
        chains[f'upper_arm.{s_}'] = [f'shoulder.{s_}', f'upper_arm.{s_}', f'forearm.{s_}']
        chains[f'forearm.{s_}'] = [f'upper_arm.{s_}', f'forearm.{s_}', f'hand.{s_}']
        chains[f'hand.{s_}'] = [f'hand.{s_}']
        chains[f'thigh.{s_}'] = ['hips', f'thigh.{s_}', f'shin.{s_}']
        chains[f'shin.{s_}'] = [f'thigh.{s_}', f'shin.{s_}', f'foot.{s_}']
        chains[f'foot.{s_}'] = [f'foot.{s_}']
    bone_names = sorted({c for ch in chains.values() for c in ch})
    groups = {n: body.vertex_groups.new(name=n) for n in bone_names if n in rig.data.bones}
    for v in body.data.vertices:
        part = vpart[v.index]
        cand = [c for c in chains.get(part, chains['chest']) if c in groups]
        ds = []
        for c in cand:
            a, e = Vector(BONES[c][0]), Vector(BONES[c][1])
            ab = e - a
            k = clamp01((v.co - a).dot(ab) / max(1e-9, ab.dot(ab)))
            ds.append(((v.co - (a + ab * k)).length, c))
        dmin = min(d for d, _ in ds)
        ws = [(1.0 / (0.015 + d - dmin) ** 2, c) for d, c in ds if d - dmin < 0.07]
        tot = sum(w for w, _ in ws)
        for w, c in ws:
            groups[c].add([v.index], w / tot, 'REPLACE')
    for g in list(body.vertex_groups):
        if g.name.startswith('part:'):
            body.vertex_groups.remove(g)
    mod = body.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    body.parent = rig
    return body

def build_head(rig, mats):
    """Head, hair, eyes, brows, glasses -> one mesh bound to the head bone; the mouth separate."""
    import bpy
    import bmesh
    parts = []
    def sphere(name, loc, scale, mat, segs=32):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=16, radius=1.0, location=loc)
        o = bpy.context.active_object
        o.name = name
        o.scale = scale
        bpy.ops.object.transform_apply(scale=True)
        o.data.materials.append(mat)
        smooth(o)
        parts.append(o)
        return o
    head = sphere('Head', (0, 0, 1.665), (0.098, 0.106, 0.122), mats['ivory'])
    hair = sphere('Hair', (0, 0.012, 1.70), (0.104, 0.110, 0.118), mats['hair'])
    bm = bmesh.new()
    bm.from_mesh(hair.data)
    kill = [f for f in bm.faces if f.calc_center_median().z < -0.045 or
            (f.calc_center_median().y < -0.04 and f.calc_center_median().z < 0.045)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(hair.data)
    bm.free()
    for sx in (1, -1):
        sphere(f'Eye{sx}', (0.036 * sx, -0.096, 1.678), (0.0115, 0.008, 0.0125), mats['ink'], 16)
        sphere(f'Brow{sx}', (0.038 * sx, -0.098, 1.706), (0.022, 0.006, 0.0045), mats['hair'], 12)
        bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=8, major_radius=0.036, minor_radius=0.0035,
                                         location=(0.037 * sx, -0.100, 1.678), rotation=(math.radians(90), 0, 0))
        lens = bpy.context.active_object
        lens.name = f'Lens{sx}'
        lens.data.materials.append(mats['ink'])
        smooth(lens)
        parts.append(lens)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0035, depth=0.03, location=(0, -0.102, 1.686),
                                        rotation=(0, math.radians(90), 0))
    bridge = bpy.context.active_object
    bridge.name = 'Bridge'
    bridge.data.materials.append(mats['gold'])
    parts.append(bridge)
    set_active(head)
    for p in parts:
        p.select_set(True)
    bpy.ops.object.join()
    head = bpy.context.active_object
    head.name = 'Head'
    vg = head.vertex_groups.new(name='head')
    vg.add(list(range(len(head.data.vertices))), 1.0, 'REPLACE')
    mod = head.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    head.parent = rig
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1.0, location=(0, -0.104, 1.628))
    mouth = bpy.context.active_object
    mouth.name = 'Mouth'
    mouth.scale = (0.016, 0.004, 0.007)
    bpy.ops.object.transform_apply(scale=True)
    mouth.data.materials.append(mats['ink'])
    smooth(mouth)
    vg = mouth.vertex_groups.new(name='head')
    vg.add(list(range(len(mouth.data.vertices))), 1.0, 'REPLACE')
    mod = mouth.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    mouth.parent = rig
    return head, mouth

def build_rig():
    import bpy
    mats = build_materials()
    rig = build_armature()
    body = build_body(rig, mats)
    head, mouth = build_head(rig, mats)
    targets, cons = {}, {}
    for side in ('L', 'R'):
        # (U1c) the hand IK sits on the HAND bone with a 3-bone chain (upper arm, forearm, hand), so the
        # chain end that meets the target is the hand TIP. The wrist is made IK-stiff so the solver puts the
        # whole bend into the elbow and the hand stays in line with the forearm.
        for kind, bone, pos, chain in (('foot', f'shin.{side}', BONES[f'foot.{side}'][0], 2),
                                       ('hand', f'hand.{side}', BONES[f'hand.{side}'][1], 3)):
            e = bpy.data.objects.new(f'{kind}_ik.{side}', None)
            e.empty_display_size = 0.05
            bpy.context.collection.objects.link(e)
            e.location = pos
            targets[f'{kind}.{side}'] = e
            c = rig.pose.bones[bone].constraints.new('IK')
            c.target = e
            c.chain_count = chain
            c.use_stretch = False
            rig.pose.bones[bone].ik_stretch = 0.0
            if kind == 'hand':
                for ax in ('x', 'y', 'z'):
                    setattr(rig.pose.bones[bone], f'ik_stiffness_{ax}', 1.0)
            cons[f'{kind}.{side}'] = c
    return rig, body, head, mouth, targets, cons, mats

# ----------------------------------------------------------------- stage, data, lights, camera
def build_stage(mats):
    import bpy
    def box(name, loc, size, mat):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        o = bpy.context.active_object
        o.name = name
        o.scale = size
        bpy.ops.object.transform_apply(scale=True)
        o.data.materials.append(mat)
        return o
    box('Floor', (0, 2.0, -0.05), (40, 40, 0.1), mats['walnut'])
    box('Wall', (0, 5.0, 2.5), (40, 0.2, 5.0), mats['wall'])
    for i in range(7):
        p = box(f'Panel{i}', (-5.4 + i * 1.8, 4.85, 1.9), (1.2, 0.06, 2.6), mats['panel'])
        b = p.modifiers.new('Bevel', 'BEVEL')
        b.width, b.segments = 0.02, 3
    desk = box('Desk', (0, -4.0, 0.25), (9.0, 1.2, 0.50), mats['walnut'])   # low foreground rail: never hides the feet
    b = desk.modifiers.new('Bevel', 'BEVEL')
    b.width, b.segments = 0.03, 4
    box('DeskTrim', (0, -3.405, 0.50), (9.0, 0.012, 0.012), mats['gold'])

def text_object(name, body, mat, font, size, loc, face_camera=True):
    import bpy
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.align_x = 'CENTER'
    cu.extrude = 0.006
    if font:
        cu.font = font
    o = bpy.data.objects.new(name, cu)
    o.location = loc
    if face_camera:
        o.rotation_euler = (math.radians(90), 0, 0)
    o.data.materials.append(mat)
    bpy.context.collection.objects.link(o)
    return o

def build_bars(mats, font):
    import bpy
    from mathutils import Matrix
    bars = []
    for i, v in enumerate(BAR_VALUES):
        x = BARS_X0 + i * (BAR_W + BAR_GAP)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, 0))
        bar = bpy.context.active_object
        bar.name = f'Bar{i}'
        bar.scale = (BAR_W, BAR_W, 1.0)
        bpy.ops.object.transform_apply(scale=True)
        bar.data.transform(Matrix.Translation((0, 0, 0.5)))      # origin at the base: scale.z grows upward
        bar.data.materials.append(mats['bar_hero'] if i == len(BAR_VALUES) - 1 else (mats['accent'] if i == 1 else mats['bar']))
        b = bar.modifiers.new('Bevel', 'BEVEL')
        b.width, b.segments = 0.02, 4
        bar.scale = (1, 1, 0.001)
        lab = text_object(f'Label{i}', str(v), mats['label'], font, 0.13, (x, -0.02, 0.12))
        bars.append([bar, v, x, lab])
    hero = text_object('HeroNumeral', HERO_TEXT, mats['numeral'], font, 0.9, (2.3, 4.75, 2.2))
    return bars, hero

def build_lights(target, receivers=None):
    """Lamps from STYLE. `receivers` = the figure's meshes: the rim then lights ONLY them (INCLUDE link) and
    the set wash lights everything BUT them (EXCLUDE link), so the set looks exactly as before the fix."""
    import bpy
    lamps = {}
    def linked(name, state):
        coll = bpy.data.collections.new(name)
        for ob in receivers or ():
            coll.objects.link(ob)
        for entry in coll.collection_objects:
            entry.light_linking.link_state = state
        return coll
    for name, (kind, loc, size, energy, color) in STYLE['lights'].items():
        data = bpy.data.lights.new(name, kind)
        data.energy = energy
        data.color = color
        if kind == 'AREA':
            data.size, data.shape = size, 'SQUARE'
        else:
            data.spot_size, data.spot_blend, data.shadow_soft_size = math.radians(58), 0.6, size
        o = bpy.data.objects.new(name, data)
        o.location = loc
        bpy.context.collection.objects.link(o)
        if name == 'rim':
            lamps[name] = o            # aimed at the figure per frame in animate() (F-LD1)
            if receivers:
                o.light_linking.receiver_collection = linked('rim_receivers', 'INCLUDE')
            continue
        con = o.constraints.new('TRACK_TO')
        con.target, con.track_axis, con.up_axis = target, 'TRACK_NEGATIVE_Z', 'UP_Y'
        if name == 'wash' and receivers:
            o.light_linking.receiver_collection = linked('wash_excludes', 'EXCLUDE')
        lamps[name] = o
    return lamps

def build_camera(target):
    import bpy
    cam_data = bpy.data.cameras.new('Camera')
    cam_data.lens = STYLE['camera']['lens_wide']
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = target
    cam_data.dof.aperture_fstop = STYLE['camera']['fstop']
    cam = bpy.data.objects.new('Camera', cam_data)
    bpy.context.collection.objects.link(cam)
    con = cam.constraints.new('TRACK_TO')
    con.target, con.track_axis, con.up_axis = target, 'TRACK_NEGATIVE_Z', 'UP_Y'
    bpy.context.scene.camera = cam
    return cam

def build_world():
    import bpy
    world = bpy.data.worlds.new('Estate')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = hexc(STYLE['world']['color'])
    bg.inputs[1].default_value = STYLE['world']['strength']
    bpy.context.scene.world = world

# ----------------------------------------------------------------- animation (pure functions of time)
def shot_at(t):
    return next((s for s in SHOTS if s['t0'] <= t < s['t1']), SHOTS[-1])

CHART_STEP = BAR_W + BAR_GAP

def walk_x(t):
    # (U1c) the figure STEPS ALONG the chart as the bars grow — one chart pitch
    # per bar, eased over 0.6 s from each bar's onset — so the reaching hand is
    # always inside the arm's envelope (a fixed mark left bars 2-4 two metres away)
    p = clamp01((t - 0.2) / (SHOTS[0]['t1'] - 0.6))
    x = lerp(-3.4, MARK_X, ease_in_out(p))
    for i in range(len(BAR_VALUES)):
        t0 = bar_onset(i)
        if t > t0:
            x += CHART_STEP * ease_in_out(clamp01((t - t0) / 0.6))
    return x

STRIDE = 1.1    # metres per gait cycle

def gait(t):
    """Foot (ankle) targets in the character's local frame (x lateral, y forward -, z up) + hip drop.
    The IK target is the ankle: z 0.09 puts the sole on the floor (the shoe geometry hangs 2 cm below the ankle); the hips drop keeps the
    leg inside its 0.87 m reach at double support, so the feet never slide or float."""
    v = (walk_x(t) - walk_x(max(0.0, t - 1.0 / FPS))) * FPS
    moving = abs(v) > 0.02
    phase = ((walk_x(t) + 3.4) / STRIDE) % 1.0        # distance-based phase: stance never slides
    feet = {}
    for side, off, lat in (('L', 0.0, 0.09), ('R', 0.5, -0.09)):
        p = (phase + off) % 1.0
        if moving:
            if p < 0.58:                               # stance: planted, travels back under the body
                feet[side] = (lat, lerp(0.20, -0.20, p / 0.58), 0.09)
            else:                                      # swing: lift and carry forward
                s_ = (p - 0.58) / 0.42
                feet[side] = (lat, lerp(-0.20, 0.20, ease_in_out(s_)), 0.09 + 0.10 * math.sin(math.pi * s_))
        else:
            feet[side] = (lat, 0.0 if side == 'L' else 0.04, 0.09)
    drop = (-0.07 + 0.035 * (1 - math.cos(4 * math.pi * phase)) / 2) if moving else -0.05
    return feet, drop, moving, phase

def yaw_at(t):
    """Facing in degrees: 90 = toward +X (walk), 0 = toward the camera (-Y), 35 = 3/4 toward the chart."""
    turn1 = ease_in_out(clamp01((t - 2.3) / 0.6))
    yaw = lerp(90.0, 35.0, turn1)
    s1 = SHOTS[3]
    if s1['t0'] <= t < s1['t1'] + 0.5:
        yaw = lerp(35.0, 0.0, ease_in_out(clamp01((t - s1['t0']) / 0.7)))
    elif t >= s1['t1'] + 0.5:
        yaw = lerp(0.0, 35.0, ease_in_out(clamp01((t - s1['t1'] - 0.5) / 0.6)))
    return yaw

def bar_onset(i):
    return SHOTS[1]['t0'] + 0.2 + i * 0.75

def bar_height(i, t):
    p = clamp01((t - bar_onset(i)) / 0.55)
    return BAR_VALUES[i] * BAR_H * ease_out_back(p) if p > 0 else 0.0005

def animate(ctx, total_frames):
    import bpy
    from mathutils import Vector, Matrix, Euler
    rig, targets, cons, bars, hero, mouth, cam, cam_target, lamps = ctx
    pb = rig.pose.bones
    R = {n: rig.data.bones[n].matrix_local.to_3x3() for n in pb.keys()}
    for b in pb:
        b.rotation_mode = 'QUATERNION'
    def lq(name, euler_xyz):
        """Pose rotation (relative to rest) that equals a rotation about the ARMATURE axes."""
        q = Euler(euler_xyz, 'XYZ').to_matrix()
        return (R[name].inverted() @ q @ R[name]).to_quaternion()
    def lv(name, world_vec):
        return R[name].inverted() @ Vector(world_vec)
    ANIM = ['root', 'hips', 'spine', 'chest', 'head', 'upper_arm.L', 'forearm.L', 'upper_arm.R', 'forearm.R']
    for f in range(1, total_frames + 1):
        t = (f - 1) / FPS
        shot = shot_at(t)
        # ---- root: position + facing
        rx = walk_x(t)
        yaw = math.radians(yaw_at(t))
        rot = Matrix.Rotation(yaw, 3, 'Z')
        pb['root'].location = lv('root', (rx, FIG_Y, 0))
        pb['root'].rotation_quaternion = lq('root', (0, 0, yaw))
        # ---- gait
        feet, bob, moving, phase = gait(t)
        for side in ('L', 'R'):
            targets[f'foot.{side}'].location = rot @ Vector(feet[side]) + Vector((rx, FIG_Y, 0))
            targets[f'foot.{side}'].keyframe_insert('location', frame=f)
        # ---- hips / spine / chest: bob, sway, twist, lean, breath
        sway = 0.02 * math.sin(2 * math.pi * phase) if moving else 0.0
        breath = 0.005 * math.sin(2 * math.pi * t / 3.8)
        pb['hips'].location = lv('hips', (sway, 0, bob + breath))
        twist = math.radians(7.0 * math.sin(2 * math.pi * phase)) if moving else 0.0
        pb['hips'].rotation_quaternion = lq('hips', (0, 0, twist))
        to_chart = 1.0 if shot['kind'] in ('build', 'insert', 'hero') else 0.0
        pb['spine'].rotation_quaternion = lq('spine', (math.radians(2.0), math.radians(4.0) * to_chart, -twist * 0.8))
        pb['chest'].rotation_quaternion = lq('chest', (math.radians(2.0), math.radians(3.0) * to_chart, -twist * 0.6))
        # ---- arms: FK swing while walking (IK off), IK reach while presenting
        swing = math.radians(24.0) * math.sin(2 * math.pi * phase) * (1.0 if moving else 0.0)
        for side, sgn in (('L', 1.0), ('R', -1.0)):
            pb[f'upper_arm.{side}'].rotation_quaternion = lq(f'upper_arm.{side}', (sgn * swing, 0, math.radians(-5.0 * sgn)))
            pb[f'forearm.{side}'].rotation_quaternion = lq(f'forearm.{side}', (math.radians(14.0 if moving else 6.0), 0, 0))
        for c in cons.values():
            if c is cons['hand.L'] or c is cons['hand.R']:
                c.influence = 0.0
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        ev = rig.evaluated_get(deps)
        fkL, fkR = ev.pose.bones['hand.L'].tail.copy(), ev.pose.bones['hand.R'].tail.copy()
        # feet stay flat on the floor whatever the knee does: the foot bone is connected
        # to the shin (head locked), so only its rotation is keyed, from the solved shin matrix
        for side in ('L', 'R'):
            foot_pb = pb[f'foot.{side}']
            shin_m = pb[f'shin.{side}'].matrix
            head_pos = (shin_m @ Matrix.Translation((0, pb[f'shin.{side}'].bone.length, 0))).translation
            desired = Matrix.Translation(head_pos) @ (rot.to_4x4() @ foot_pb.bone.matrix_local)
            foot_pb.matrix = desired
        # IK reach: the LEFT hand (nearest the chart) rides the bar that is growing
        reach = max(window(t, SHOTS[1]['t0'] + 0.1, SHOTS[2]['t1']), window(t, SHOTS[4]['t0'], SHOTS[5]['t1'] - 0.6))
        turn = window(t, SHOTS[3]['t0'] + 0.3, SHOTS[3]['t1'] - 0.2)
        bi = 0
        for i in range(len(BAR_VALUES)):
            if t >= bar_onset(i):
                bi = i
        if shot['kind'] in ('hero', 'pull_out'):
            bi = len(BAR_VALUES) - 1
        bar, v, bx, lab = bars[bi]
        bar_pt = Vector((bx - BAR_W * 0.5 - 0.03, 0.0, max(0.22, bar_height(bi, t) + 0.03)))   # the bar's growing end, on the chart plane
        # (U1c) the IK target is the hand TIP. Clamp the bar point into the arm's envelope measured from the
        # TRUE shoulder joint of this frame's pose (the old estimate ignored the spine lean/hip twist), with
        # REACH_CLAMP < chain length so the elbow never locks straight. Bars inside the radius are touched
        # exactly; the ones really out of reach are pointed at.
        shoulder = ev.pose.bones['upper_arm.L'].head.copy()
        d = bar_pt - shoulder
        tgt = shoulder + d.normalized() * min(d.length, REACH_CLAMP)
        targets['hand.L'].location = fkL.lerp(tgt, reach)
        targets['hand.R'].location = fkR.lerp(rot @ Vector((-0.12, -0.26, 1.22)) + Vector((rx, FIG_Y, 0)), turn)
        cons['hand.L'].influence = reach
        cons['hand.R'].influence = turn
        # ---- head: follows the reaching hand, else the camera
        hw = targets['hand.L'].location
        head_pos = rot @ Vector((0, 0, 1.66)) + Vector((rx, FIG_Y, 0))
        d = (hw - head_pos) if reach > 0.5 else Vector((0.0, -1.0, -0.12))
        want = math.degrees(math.atan2(d.x, -d.y)) - math.degrees(yaw)
        want = max(-60.0, min(60.0, want))
        pitch = max(-30.0, min(25.0, math.degrees(math.atan2(d.z, math.hypot(d.x, d.y)))))
        pb['head'].rotation_quaternion = lq('head', (math.radians(pitch), 0, math.radians(want)))
        for n in ANIM:
            pb[n].keyframe_insert('location', frame=f)
            pb[n].keyframe_insert('rotation_quaternion', frame=f)
        for side in ('L', 'R'):
            pb[f'foot.{side}'].keyframe_insert('location', frame=f)
            pb[f'foot.{side}'].keyframe_insert('rotation_quaternion', frame=f)
            targets[f'hand.{side}'].keyframe_insert('location', frame=f)
            cons[f'hand.{side}'].keyframe_insert('influence', frame=f)
        # ---- mouth: talks while presenting
        talk = 0.5 + 0.5 * math.sin(2 * math.pi * t * 2.6) if shot['kind'] in ('build', 'turn', 'hero') else 0.0
        mouth.scale = (1.0, 1.0, 0.35 + 1.5 * talk)
        mouth.keyframe_insert('scale', frame=f)
        # ---- data: bars, labels, hero numeral
        for i, (bar, v, bx, lab) in enumerate(bars):
            h = bar_height(i, t)
            bar.scale = (1, 1, max(0.0005, h))
            bar.keyframe_insert('scale', frame=f)
            vis = ease_out_cubic(clamp01((t - bar_onset(i)) / 0.4))
            lab.location = (bx, -0.02, h + 0.12)
            lab.scale = (vis, vis, vis)
            lab.keyframe_insert('location', frame=f)
            lab.keyframe_insert('scale', frame=f)
        hp = ease_out_expo(clamp01((t - 0.3) / 0.8))
        hs = (0.6 + 0.4 * hp) * (1.0 + 0.08 * (1 - ease_out_cubic(clamp01((t - 0.3) / 0.5))))
        hero.scale = (hs, hs, hs)
        hero.location = (2.3, 4.75, 2.2 - (1 - hp) * 0.35)
        hero.keyframe_insert('scale', frame=f)
        hero.keyframe_insert('location', frame=f)
        # ---- camera: one framing per shot, hard cuts, 3% cut punch, 6% push
        cpos, ctgt, lens = {
            'walk_in':  ((-1.7, -6.4, 1.45), (-1.2, 0.3, 1.20), STYLE['camera']['lens_wide']),
            'build':    ((-0.2, -5.6, 1.40), (0.9, 0.0, 1.20), STYLE['camera']['lens_wide']),
            'insert':   ((1.2, -5.2, 1.60), (1.9, 0.5, 1.75), 70),
            'turn':     ((-0.3, -4.6, 1.35), (-0.15, 0.0, 1.02), STYLE['camera']['lens_wide']),
            'hero':     ((0.2, -5.0, 1.50), (1.2, 0.3, 1.45), STYLE['camera']['lens_wide']),
            'pull_out': ((0.4, -7.0, 1.45), (0.8, 0.3, 1.20), STYLE['camera']['lens_wide']),
        }[shot['kind']]
        st = clamp01((t - shot['t0']) / (shot['t1'] - shot['t0']))
        kp = (1.0 + 0.06 * ease_in_out(st)) * (1.0 + 0.03 * (1 - ease_out_cubic(clamp01((t - shot['t0']) / 0.35))))
        cam.location = (cpos[0] / kp, cpos[1] / kp, cpos[2] / kp)
        # the camera target follows the figure's step along the chart (he ends beside the hero bar)
        cam_target.location = (ctgt[0] * 0.4 + (rx + 0.1) * 0.6, ctgt[1], ctgt[2])
        cam.data.lens = lens
        cam.keyframe_insert('location', frame=f)
        cam.data.keyframe_insert('lens', frame=f)
        cam_target.keyframe_insert('location', frame=f)
        # ---- (F-LD1) the rim is hooked to the figure: STYLE offset from its chest and aimed at it, so the
        # back-right edge (away from the key) catches the line in every shot while the key-lit front is untouched
        rim = lamps['rim']
        chest = Vector((rx, FIG_Y, 1.1))
        rim.location = chest + Vector(STYLE['lights']['rim'][1])
        rim.rotation_euler = (chest - rim.location).to_track_quat('-Z', 'Y').to_euler()
        rim.keyframe_insert('location', frame=f)
        rim.keyframe_insert('rotation_euler', frame=f)
        # ---- light sweep on the hero shot: the sweep now peaks at 1.8x instead of 2.8x, because the new rim
        # is 3.5x the old lamp's power (the old 2.8x would put ~5 kW on the figure's edge)
        sw = window(t, SHOTS[4]['t0'], SHOTS[4]['t1'] - 0.8) * math.sin(math.pi * clamp01((t - SHOTS[4]['t0']) / 2.2))
        lamps['rim'].data.energy = STYLE['lights']['rim'][3] * (1.0 + 0.8 * sw)
        lamps['rim'].data.keyframe_insert('energy', frame=f)
    # linear interpolation between per-frame keys (no Bezier overshoot between frames)
    obs = [rig, cam, cam_target, mouth, hero, lamps['rim']] + [b[0] for b in bars] + [b[3] for b in bars] + list(targets.values())
    for ob in obs:
        ad = ob.animation_data
        if not ad or not ad.action:
            continue
        try:
            for fc in ad.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = 'LINEAR'
        except Exception:
            pass

# ----------------------------------------------------------------- render
def render(out_dir, res, samples, total_frames):
    import bpy
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 1, total_frames
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.max_bounces = 6
    rw, rh = (int(x) for x in res.lower().split('x'))
    scene.render.resolution_x, scene.render.resolution_y = rw, rh
    scene.render.resolution_percentage = 100
    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    frames_dir = os.path.join(out_dir, 'frames')
    os.makedirs(frames_dir, exist_ok=True)
    scene.render.filepath = os.path.join(frames_dir, 'f_')
    gpu = False
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for dtype in ('OPTIX', 'CUDA'):
            try:
                prefs.compute_device_type = dtype
                prefs.get_devices()
                found = False
                for dev in prefs.devices:
                    dev.use = dev.type != 'CPU'
                    found = found or dev.type != 'CPU'
                if found:
                    scene.cycles.device = 'GPU'
                    print(f'(estate3d) Cycles GPU via {dtype}')
                    gpu = True
                    break
            except Exception:
                continue
    except Exception as e:
        print('(estate3d) device probe failed:', e)
    if not gpu:
        scene.cycles.device = 'CPU'
        print('(estate3d) Cycles CPU')
    bpy.ops.render.render(animation=True)
    mp4 = os.path.abspath(os.path.join(out_dir, 'estate3d.mp4'))
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(frames_dir, 'f_%04d.png'),
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]
    try:
        subprocess.run(cmd, check=True)
        print(f'(estate3d) MP4 -> {mp4}')
    except Exception as e:
        print('(estate3d) ffmpeg assembly failed (frames are complete):', e)
    return mp4

# ----------------------------------------------------------------- main
def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description='The Principal — rigged 3D character pipeline')
    ap.add_argument('--out', default='estate3d_out')
    ap.add_argument('--res', default='1920x1080')
    ap.add_argument('--samples', type=int, default=64)
    ap.add_argument('--seconds', type=float, default=None, help='render only the first N seconds (default: the whole shot list)')
    ap.add_argument('--frames', default=None, help='comma-separated frame numbers to render as stills instead of the animation')
    ap.add_argument('--font', default=os.path.join(here, '..', '..', 'public', 'fonts', 'Manrope-800.ttf'))
    args = ap.parse_args(argv)

    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    font = None
    if os.path.exists(args.font):
        try:
            font = bpy.data.fonts.load(args.font)
        except Exception:
            font = None
    rig, body, head, mouth, targets, cons, mats = build_rig()
    build_stage(mats)
    bars, hero = build_bars(mats, font)
    cam_target = bpy.data.objects.new('cam_target', None)
    bpy.context.collection.objects.link(cam_target)
    light_target = bpy.data.objects.new('light_target', None)
    light_target.location = (-0.3, 0, 1.1)
    bpy.context.collection.objects.link(light_target)
    lamps = build_lights(light_target, receivers=(body, head, mouth))
    cam = build_camera(cam_target)
    build_world()
    total = int(round((args.seconds if args.seconds else SHOTS[-1]['t1']) * FPS))
    animate((rig, targets, cons, bars, hero, mouth, cam, cam_target, lamps), total)
    if args.frames:
        render_stills(args.out, args.res, args.samples, [int(x) for x in args.frames.split(',')])
    else:
        render(args.out, args.res, args.samples, total)

def render_stills(out_dir, res, samples, frames):
    import bpy
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    rw, rh = (int(x) for x in res.lower().split('x'))
    scene.render.resolution_x, scene.render.resolution_y = rw, rh
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.cycles.device = 'CPU'
    os.makedirs(out_dir, exist_ok=True)
    for f in frames:
        scene.frame_set(f)
        scene.render.filepath = os.path.join(out_dir, f'still_{f:04d}.png')
        bpy.ops.render.render(write_still=True)
        print('(estate3d) still', scene.render.filepath)

if __name__ == '__main__':
    main()
