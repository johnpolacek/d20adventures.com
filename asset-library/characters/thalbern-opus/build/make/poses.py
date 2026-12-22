# blender -b -P poses.py -- figure.glb out.png "Clip@seconds,Clip@seconds" "view,view" [zoom] [cx,cy,cz m] : the figure in its clips, lit as the asset page lights it.
import bpy, sys, math, os
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]; out = os.path.abspath(a[1]); shots = [s.split("@") for s in a[2].split(",")]; views = a[3].split(","); zoom = float(a[4]) if len(a) > 4 else 1; cen = [float(q) for q in a[5].split(",")] if len(a) > 5 else [0, .91, 0]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(a[0])); sc = bpy.context.scene; sc.render.engine = "BLENDER_EEVEE"; arm = [o for o in sc.objects if o.type == "ARMATURE"][0]
W = bpy.data.worlds.new("w"); sc.world = W; W.use_nodes = True; W.node_tree.nodes["Background"].inputs[0].default_value = (.8, .82, .85, 1); W.node_tree.nodes["Background"].inputs[1].default_value = .55
def sun(e, col, at): l = bpy.data.lights.new("s", "SUN"); l.energy = e; l.color = col; l.angle = .05; o = bpy.data.objects.new("s", l); o.rotation_euler = Vector((at[0], -at[2], at[1])).to_track_quat("Z", "Y").to_euler(); sc.collection.objects.link(o)
sun(2.4, (1, .88, .72), (2, 4, 3)); sun(1.6, (.52, .63, 1), (-2.5, 3, -3))
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co; cam.sensor_fit = "VERTICAL"; cam.angle = math.radians(30); R = int(os.environ.get("RES", 800)); sc.render.resolution_x = int(R * float(os.environ.get("ASPECT", .7))); sc.render.resolution_y = R; sc.view_settings.view_transform = "Standard"; cam.clip_start = .01; sc.render.fps = 30
A = {"front": (0, 0), "left": (90, 0), "right": (-90, 0), "back": (180, 0), "q": (40, 5), "q2": (-40, 5), "bq": (140, 5), "bq2": (-140, 5)}; mid = Vector((cen[0], -cen[2], cen[1])); n = 0
if arm.animation_data is None: arm.animation_data_create()
for clip, t in shots:
    if clip == "Rest": arm.animation_data.action = None; [setattr(b, "rotation_quaternion", (1, 0, 0, 0)) for b in arm.pose.bones]; [setattr(b, "location", (0, 0, 0)) for b in arm.pose.bones]
    else:
        arm.animation_data.use_nla = False; act = [x for x in bpy.data.actions if x.name == clip or x.name.startswith(clip + "_")][0]; arm.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots): arm.animation_data.action_slot = act.slots[0]
        f = float(t) * 30; sc.frame_set(int(f), subframe=f % 1)
    for v in views:
        az, el = A[v] if v in A else map(float, v.split(":")); az, el = math.radians(az), math.radians(el); d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); co.location = mid + d * 4.2 / zoom; co.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); sc.render.filepath = out.replace(".png", f"-{n:02d}.png"); bpy.ops.render.render(write_still=True); n += 1
print("SHOTS", n)
