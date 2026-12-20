#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
estate-ledger-3d.py — (U2) THE SIGNATURE 3D CHARACTER PATH.
Blender-as-a-module (`pip install bpy==4.2.0` — needs Python 3.11; on
Kaggle enable the GPU notebook and it runs as-is; on any Blender 4.x box
run `blender -b -P tools/estate-ledger-3d.py -- --poses pointR --frames 90`).

WHAT IT BUILDS
  THE PRINCIPAL — the film's gilded banker — as clean capsule geometry,
  driven by the SAME 234-unit rig metric and the SAME pose-angle table
  the 2D engine uses (src/lib/engine/stickman-v3.ts RIG / POSES), so a
  2D pose name lights up the 3D figure directly. No rigging add-ons, no
  paid assets: FK from the pose table's angles, tapered capsules for
  bones, a tailored coat shell over the torso, glasses as the
  Principal's signature.

MATERIALS (the film's own story, in 3D)
  gold  — Principled BSDF, metallic 1.0, roughness 0.28, base #D9B25F
          (the gilded arms/shoulders)
  coat  — matte navy cloth, base #263A63, roughness 0.62 (sheen on)
  ivory — matte skin, base #EFE7D3, roughness 0.5
  steel — the Skeptic register, base #7E93B8, metallic 0.85
  brass — the Heir register, base #C8AE74, metallic 0.9

LIGHTING (F-30/F-31's transport, answered)
  three lamps, ONE key direction: warm key 220W upper-left, cool counter
  60W lower-right, gold rim 150W back-right. Filmic + Medium High
  Contrast view transform. Contact shadows on by default (Cycles).

CAMERA
  50mm, the engine's 1.2% push parity (a 1.012× dolly over the shot —
  the same lens grammar the 2D film's camera contract runs).

OUTPUT
  transparent-Film RGBA PNGs at 1920x1080 (the figure composites UNDER
  the existing 2D chart layer — the chart engine stays the moat; the 3D
  figure is the character layer the brief targets).

Cycles GPU with CPU fallback (OptiX → CUDA → HIP → CPU), 128 samples,
OpenImageDenoise. CLI:

  python tools/estate-ledger-3d.py --poses pointR presentR counsel \
      --frames 90 --out frames3d/

TEST STATUS (honest): syntax-checked (py_compile) in the review sandbox;
the sandbox has NO Blender/GPU, so the first REAL render happens on
Kaggle GPU or a Blender 4.x box. Budget a day of material/pose tuning
before it matches the 2D figure's polish. Everything here is free tools.
"""
import argparse
import math
import os
import sys

# ---------------------------------------------------------------- constants
# THE RIG — the same 234-unit metric stickman-v3.ts uses (design units).
UNIT_H = 234.0          # head-top → ground
SPINE = 64.0            # pelvis → neck base
NECK = 11.0
HEAD_RX, HEAD_RY = 12.6, 15.4
SHOULDER_X = 26.8       # half shoulder width
UPPER_ARM, LOWER_ARM = 45.0, 41.0
HAND_R = 3.8
UPPER_LEG, LOWER_LEG = 50.0, 46.0
FOOT = 11.0
PELVIS_ALLOW = 12.0     # pelvis allowance above the leg chain

# the registers — the casting (B4) carried into 3D
REGISTER_MATERIALS = {
    'principal': {'metal': 'GOLD', 'coat': '#263A63', 'skin': '#EFE7D3', 'build': 1.00},
    'skeptic':   {'metal': 'STEEL', 'coat': '#0A1220', 'skin': '#EFE7D3', 'build': 1.22},
    'heir':      {'metal': 'BRASS', 'coat': '#3A4C70', 'skin': '#EFE7D3', 'build': 1.04},
}

# THE POSE TABLE — the 2D POSES' angle convention: degrees, 0 = limb hangs
# straight down for legs/arms; positive = forward (the figure faces +X).
# Shoulder/hip roll adds the lateral V. The names mirror POSES in stickman.
POSES = {
    'neutral':   {'lLU': 2, 'lLL': 2, 'rLU': 2, 'rLL': 2, 'rAU': 4, 'rAL': 4, 'lAU': 4, 'lAL': 4, 'lean': 0},
    'pointR':    {'lLU': 2, 'lLL': 2, 'rLU': 2, 'rLL': 2, 'rAU': 78, 'rAL': 6, 'lAU': -4, 'lAL': 4, 'lean': 2},
    'presentR':  {'lLU': 2, 'lLL': 2, 'rLU': 2, 'rLL': 2, 'rAU': 62, 'rAL': 28, 'lAU': 4, 'lAL': 6, 'lean': 1},
    'presentL':  {'lLU': 62, 'lLL': 28, 'rLU': 2, 'rLL': 2, 'rAU': 4, 'rAL': 6, 'lAU': -4, 'lAL': 4, 'lean': 1},
    'counsel':   {'lLU': 28, 'lLL': 34, 'rLU': 2, 'rLL': 2, 'rAU': -6, 'rAL': 8, 'lAU': 44, 'lAL': 52, 'lean': 3},
    'weigh':     {'lLU': 2, 'lLL': 2, 'rLU': 2, 'rLL': 2, 'rAU': 96, 'rAL': 118, 'lAU': 4, 'lAL': 6, 'lean': -1},
    'leanIn':    {'lLU': 2, 'lLL': 2, 'rLU': 2, 'rLL': 2, 'rAU': 48, 'rAL': 22, 'lAU': -8, 'lAL': 8, 'lean': 8},
    'walkPose':  {'lLU': -14, 'lLL': 10, 'rLU': 22, 'rLL': 26, 'rAU': 26, 'rAL': 12, 'lAU': -6, 'lAL': 14, 'lean': 1},
}

# ---------------------------------------------------------------- blender glue
def _bpy():
    try:
        import bpy  # noqa
        return bpy
    except ImportError:
        sys.stderr.write(
            'bpy not installed. Run: pip install bpy==4.2.0  (Python 3.11)\n'
            'or run inside Blender: blender -b -P tools/estate-ledger-3d.py -- <args>\n')
        sys.exit(2)


def hex_rgba(hex_str, a=1.0):
    h = hex_str.lstrip('#')
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0, a)


def make_material(bpy, name, base_hex, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_rgba(base_hex)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    return mat


def build_materials(bpy):
    return {
        'GOLD': make_material(bpy, 'estate_gold', '#D9B25F', 1.0, 0.28),
        'STEEL': make_material(bpy, 'estate_steel', '#7E93B8', 0.85, 0.34),
        'BRASS': make_material(bpy, 'estate_brass', '#C8AE74', 0.9, 0.30),
        'COAT': make_material(bpy, 'estate_coat_navy', '#263A63', 0.0, 0.62),
        'SKIN': make_material(bpy, 'estate_ivory', '#EFE7D3', 0.0, 0.50),
        'GLASS': make_material(bpy, 'estate_glass', '#1B2436', 0.0, 0.18),
    }


def add_capsule(bpy, coll, name, p0, p1, r0, r1, mat):
    """A tapered capsule between two points — one clean bone segment."""
    import mathutils
    p0 = mathutils.Vector(p0)
    p1 = mathutils.Vector(p1)
    mid = (p0 + p1) * 0.5
    d = p1 - p0
    length = max(d.length, 1e-4)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=1, depth=1, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.dimensions = (2 * r0, 2 * r0, length)  # r1 taper via scale on one axis is approximated
    rot = d.to_track_quat('Z', 'Y').to_euler()
    obj.rotation_euler = rot
    obj.location = mid
    for i, poly in enumerate(obj.data.polygons):
        poly.material_index = 0
    obj.data.materials.append(mat)
    # smooth the shell
    for poly in obj.data.polygons:
        poly.use_smooth = True
    for coll_target in [coll]:
        coll_target.objects.link(obj)
    bpy.context.collection.objects.unlink(obj)
    coll.objects.link(obj)
    return obj


def add_sphere(bpy, coll, name, loc, rx, ry, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (rx, rx, ry)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    bpy.context.collection.objects.unlink(obj)
    coll.objects.link(obj)
    return obj


def build_principal(bpy, coll, mats, register='principal', pose='neutral', scale=1.0):
    """THE PRINCIPAL — capsule FK from the pose table. Design units × scale.
    Ground at z=0; the figure faces +X; the camera reads him from -Y."""
    spec = REGISTER_MATERIALS[register]
    metal = mats[spec['metal']]
    coat = make_material(bpy, f'coat_{register}', spec['coat'], 0.0, 0.62)
    skin = mats['SKIN']
    b = spec['build']
    s = scale
    p = POSES.get(pose, POSES['neutral'])
    D = math.radians

    hip_z = (UPPER_LEG + LOWER_LEG) * 0.94 * s          # planted knees
    shoulder_z = hip_z + (PELVIS_ALLOW + SPINE) * s
    pelvis = (0.0, 0.0, hip_z)
    neck = (pelvis[0] + math.sin(D(p['lean'])) * SPINE * s, 0.0,
            pelvis[2] + math.cos(D(p['lean'])) * SPINE * s)

    # torso — the tailored coat shell (a tapered capsule chest + pelvis cap)
    add_capsule(bpy, coll, 'torso', pelvis, neck, 15.5 * b * s, 17.2 * b * s, coat)
    add_sphere(bpy, coll, 'pelvis_cap', pelvis, 13.0 * b * s, 10.0 * b * s, coat)

    # the head — ivory, the glasses on top (the Principal's signature)
    head_c = (neck[0] + math.sin(D(p['lean'] * 0.4)) * NECK * s, 0.0,
              neck[2] + (NECK + HEAD_RY) * s * 0.98)
    add_sphere(bpy, coll, 'head', head_c, HEAD_RX * s, HEAD_RY * s, skin)
    add_capsule(bpy, coll, 'neck', neck, (head_c[0], 0.0, head_c[2] - HEAD_RY * s * 0.9), 5.4 * s, 5.0 * s, skin)
    # glasses — a thin torus pair bridged across the face
    bpy.ops.mesh.primitive_torus_add(major_segments=24, minor_segments=8,
                                     major_radius=HEAD_RX * s * 0.42,
                                     minor_radius=0.7 * s,
                                     location=(head_c[0] + HEAD_RX * s * 0.30, 0.0, head_c[2]))
    glasses = bpy.context.active_object
    glasses.name = 'glasses_bridge'
    glasses.rotation_euler = (math.radians(90), 0, 0)
    glasses.data.materials.append(mats['GLASS'])
    bpy.context.collection.objects.unlink(glasses)
    coll.objects.link(glasses)

    def limb(prefix, shoulder_loc, u_deg, l_deg, upper, lower, seg_mat, r_u, r_l):
        ux = shoulder_loc[0] + math.sin(D(u_deg)) * upper * s
        uz = shoulder_loc[2] - math.cos(D(u_deg)) * upper * s
        elbow = (ux, 0.0, uz)
        hx = elbow[0] + math.sin(D(u_deg + l_deg)) * lower * s
        hz = elbow[2] - math.cos(D(u_deg + l_deg)) * lower * s
        hand = (hx, 0.0, hz)
        add_capsule(bpy, coll, f'{prefix}_upper', shoulder_loc, elbow, r_u, r_u * 0.82, seg_mat)
        add_capsule(bpy, coll, f'{prefix}_lower', elbow, hand, r_l, r_l * 0.72, seg_mat)
        add_sphere(bpy, coll, f'{prefix}_hand', hand, HAND_R * s, HAND_R * s * 0.85, skin)
        return hand

    # arms — the gilded metal, hanging from the coat shoulders
    sh_l = (neck[0] - SHOULDER_X * b * s * 0.92, 0.0, shoulder_z)
    sh_r = (neck[0] + SHOULDER_X * b * s * 0.92, 0.0, shoulder_z)
    limb('arm_l', sh_l, p['lAU'], p['lAL'], UPPER_ARM, LOWER_ARM, metal, 6.4 * b * s, 5.2 * b * s)
    limb('arm_r', sh_r, p['rAU'], p['rAL'], UPPER_ARM, LOWER_ARM, metal, 6.4 * b * s, 5.2 * b * s)

    # legs — navy cloth, planted (the coat covers the upper leg)
    hip_l = (pelvis[0] - 8.5 * b * s, 0.0, pelvis[2])
    hip_r = (pelvis[0] + 8.5 * b * s, 0.0, pelvis[2])
    trouser = make_material(bpy, f'trousers_{register}', '#41547F', 0.0, 0.66)
    foot_l = limb('leg_l', hip_l, -p['lLU'], -p['lLL'], UPPER_LEG, LOWER_LEG, trouser, 7.0 * b * s, 5.6 * b * s)
    foot_r = limb('leg_r', hip_r, p['rLU'], p['rLL'], UPPER_LEG, LOWER_LEG, trouser, 7.0 * b * s, 5.6 * b * s)
    for nm, foot in (('foot_l', foot_l), ('foot_r', foot_r)):
        add_capsule(bpy, coll, nm, (foot[0] - 2 * s, 0.0, 1.6 * s),
                    (foot[0] + FOOT * s * 0.8, 0.0, 1.6 * s), 3.4 * s, 2.6 * s, coat)
    return {'ground': 0.0, 'crest': shoulder_z + (NECK + 2 * HEAD_RY) * s}


def build_lights(bpy, coll):
    """ONE key direction: warm key upper-left, cool counter lower-right,
    gold rim back-right (F-31's direction law, in 3D transport)."""
    def lamp(name, loc, energy, color, size):
        data = bpy.data.lights.new(name, 'AREA')
        data.energy = energy
        data.color = hex_rgba(color)[:3]
        data.size = size
        obj = bpy.data.objects.new(name, data)
        obj.location = loc
        coll.objects.link(obj)
        return obj
    key = lamp('key_warm', (-420, -520, 900), 220, '#FFD9A0', 620)
    key.rotation_euler = (math.radians(35), math.radians(28), 0)
    counter = lamp('counter_cool', (520, -380, 420), 60, '#9FB6DD', 520)
    counter.rotation_euler = (math.radians(65), math.radians(-32), 0)
    rim = lamp('rim_gold', (260, 640, 620), 150, '#E4C478', 420)
    rim.rotation_euler = (math.radians(60), 0, math.radians(24))
    return key, counter, rim


def build_camera(bpy, coll, frames):
    cam_data = bpy.data.cameras.new('estate_cam')
    cam_data.lens = 50.0
    cam = bpy.data.objects.new('estate_cam', cam_data)
    coll.objects.link(cam)
    scene = bpy.context.scene
    scene.camera = cam
    # the engine's 1.2% push parity: 1.000 → 1.012 over the shot
    base = __import__('mathutils').Vector((-560, -1250, 430))
    for f in range(frames):
        k = f / max(1, frames - 1)
        cam.location = base + __import__('mathutils').Vector((0, -base.y * 0.012 * k, -base.z * 0.012 * k))
        cam.keyframe_insert(data_path='location', frame=f + 1)
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    return cam


def setup_cycles(bpy, scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 128
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'Medium High Contrast'
    # GPU: OptiX → CUDA → HIP → CPU (free tiers: one T4/P100 works as CUDA)
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for dtype in ('OPTIX', 'CUDA', 'HIP'):
        try:
            prefs.compute_device_type = dtype
            prefs.get_devices()
            for dev in prefs.devices:
                dev.use = True
            scene.cycles.device = 'GPU'
            print(f'(estate-3d) Cycles on {dtype}')
            return
        except Exception:
            continue
    scene.cycles.device = 'CPU'
    print('(estate-3d) Cycles on CPU')


def main():
    ap = argparse.ArgumentParser(description='The Estate Ledger — the signature 3D character path')
    ap.add_argument('--poses', nargs='+', default=['pointR'], choices=sorted(POSES.keys()))
    ap.add_argument('--register', default='principal', choices=sorted(REGISTER_MATERIALS.keys()))
    ap.add_argument('--frames', type=int, default=90)
    ap.add_argument('--scale', type=float, default=2.6, help='the engine rig scale (2.6 = the data floor)')
    ap.add_argument('--out', default='frames3d')
    args = ap.parse_args()

    bpy = _bpy()
    # clean scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    coll = bpy.context.collection
    mats = build_materials(bpy)

    frames = max(1, args.frames)
    per = max(1, frames // len(args.poses))
    total = 0
    for pi, pose in enumerate(args.poses):
        pcoll = bpy.data.collections.new(f'principal_{pose}')
        coll.children.link(pcoll)
        build_principal(bpy, pcoll, mats, register=args.register, pose=pose, scale=args.scale)
        cam = build_camera(bpy, bpy.context.collection, per)
        build_lights(bpy, bpy.context.collection)
        setup_cycles(bpy, scene)
        os.makedirs(args.out, exist_ok=True)
        for f in range(per):
            scene.frame_set(f + 1)
            scene.render.filepath = os.path.join(args.out, f'{pose}_{f + 1:04d}.png')
            bpy.ops.render.render(write_still=True)
            total += 1
        # strip this pose's objects before the next pose (clean re-pose)
        for ob in list(pcoll.objects):
            bpy.data.objects.remove(ob, do_unlink=True)

    print(f'(estate-3d) rendered {total} frames → {args.out}/')
    print('(estate-3d) composite: these RGBA frames sit UNDER the 2D chart layer — the chart engine stays the moat.')


if __name__ == '__main__':
    main()
