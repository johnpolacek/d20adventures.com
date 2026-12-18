// Baku script.run, root = props directory. Profiles are [height, radius, radial offset] in metres.
const spec = JSON.parse(fs.read(params.id + "/parts.json"))
const { sin, cos, PI } = Math
const tau = 2 * PI
const lib = params.dir + "/wear-library.blend"
D.libraries.load(lib, { node_groups: D.libraries.load(lib).node_groups.filter(n => n.startsWith("D20_Wear_")) })

function material(name, cfg) {
  const mat = D.materials.new(name)
  const tree = mat.node_tree
  tree.nodes.clear()
  const wear = tree.nodes.new("ShaderNodeGroup")
  wear.name = "WearGroup"
  wear.node_tree = D.node_groups[cfg.group]
  for (const [key, value] of Object.entries(cfg.inputs)) {
    wear.inputs[key].default_value = Array.isArray(value) ? [...value, 1] : value
  }
  if (cfg.map) {
    // Keep the chart in object space so it survives joining and repacking the bake UVs.
    const group = wear.node_tree
    const coords = group.nodes.new("ShaderNodeTexCoord")
    const offset = group.nodes.new("ShaderNodeVectorMath")
    offset.operation = "SUBTRACT"
    offset.inputs[1].default_value = [-.5, -.5, spec.parts.find(p => p.id === "sphere").center - .5]
    const rotate = group.nodes.new("ShaderNodeVectorMath")
    rotate.operation = "MULTIPLY_ADD"
    rotate.inputs[1].default_value = [-1, -1, 1]
    rotate.inputs[2].default_value = [1, 1, 0]
    const chart = group.nodes.new("ShaderNodeTexImage")
    chart.image = D.images.load(params.dir + "/../../public/stage/textures/" + cfg.map)
    chart.image.pack()
    chart.projection = "SPHERE"
    group.links.new(coords.outputs["Object"], offset.inputs[0])
    group.links.new(offset.outputs[0], rotate.inputs[0])
    group.links.new(rotate.outputs[0], chart.inputs[0])
    const output = Array.from(group.nodes).find(n => n.type === "GROUP_OUTPUT")
    group.links.new(chart.outputs[0], output.inputs["Base Color"])
  }
  const shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
  const output = tree.nodes.new("ShaderNodeOutputMaterial")
  for (const key of ["Base Color", "Metallic", "Roughness", "Normal"]) {
    tree.links.new(wear.outputs[key], shader.inputs[key])
  }
  tree.links.new(shader.outputs[0], output.inputs[0])
  return mat
}
const materials = {}
for (const [name, cfg] of Object.entries(spec.materials)) materials[name] = material(name, cfg)

function build(p) {
  const verts = [], faces = []
  // Extrude an outline or a rectangular blank through the same loops as turned parts.
  const [w, d, h] = p.size || []
  const outline = p.outline || (p.size && [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]])
  const depth = p.thick || h
  const [ox, oy, oz] = p.at || [0,0,0]
  const [sx, sy, sz] = p.stretch || [1,1,1]
  const n = outline?.length || p.sides, count = p.repeat || 1
  const profile = p.rows ? Array.from({ length: p.rows - 1 }, (_, i) => {
    const a = PI * (i + 1) / p.rows
    return [-p.radius * cos(a), p.radius * sin(a)]
  }) : p.profile || [[-depth/2,1],[depth/2,1]]
  for (const dz of p.copies || [0]) {
    for (let i = 0; i < count; i++) {
      // Clockwise as seen from above, matching +Z forward after glTF export.
      const angle = (p.turn || 0) - tau * i / count
      const tilt = p.tilt || 0
      const loops = profile.map(([h, r, offset = 0]) => {
        const z = h + (p.heights && h > .02 ? p.heights[i] : 0)
        return Array.from({ length: n }, (_, j) => {
          const x = sx * (outline ? outline[j][0] : offset + r * cos(tau * j / n))
          const y = sy * (outline ? outline[j][1] : r * sin(tau * j / n))
          const v = y * cos(tilt) - sz * z * sin(tilt)
          return verts.push([ox + x * cos(angle) - v * sin(angle), oy + x * sin(angle) + v * cos(angle),
            oz + (p.center || 0) + dz + y * sin(tilt) + sz * z * cos(tilt)]) - 1
        })
      })
      if (p.ring) loops.push(loops[0])
      else faces.push([...loops[0]].reverse(), loops[loops.length - 1])
      for (let k = 1; k < loops.length; k++) {
        const a = loops[k - 1], b = loops[k]
        for (let j = 0; j < n; j++) {
          const next = (j + 1) % n
          faces.push([a[j], a[next], b[next], b[j]])
        }
      }
    }
  }
  const mesh = D.meshes.new(p.id)
  mesh.from_pydata(verts, [], faces)
  mesh.update()
  const ob = D.objects.new(p.id, mesh)
  C.collection.objects.link(ob)
  mesh.materials.append(materials[p.material])
  if (p.bevel) {
    C.view_layer.objects.active = ob
    const edge = ob.modifiers.new("Worn edges", "BEVEL")
    edge.width = p.bevel
    edge.segments = 2
    bpy.ops.object.modifier_apply({modifier: edge.name})
  }
  mesh.shade_smooth()
  mesh.set_sharp_from_angle({angle: .8})
  const mod = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
  mod.keep_sharp = true
  C.view_layer.objects.active = ob
  bpy.ops.object.modifier_apply({modifier: mod.name})
}
for (const part of spec.parts) build(part)

const height = spec.bounds_m.height
function aim(data, xyz) {
  const obj = D.objects.new(data.name, data)
  C.collection.objects.link(obj)
  obj.location = xyz
  obj.rotation_euler = Vector([0, 0, spec.checks.origin_mode === "grip" ? 0 : height / 2]).sub(obj.location).to_track_quat("-Z", "Y").to_euler()
  return obj
}
for (const [name, pos] of [["Front", [0,-5,1.1]], ["Side", [5,0,1.1]], ["Hero", [3,-4,2.2]]]) {
  const cam = D.cameras.new(name)
  cam.type = "ORTHO"
  cam.ortho_scale = height * 1.22
  C.scene.camera = aim(cam, pos)
}
for (const [name, pos, watts] of [["Key",[-2,-3,4],380],["Fill",[3,-1,2],140],["Rim",[1,2,3],450]]) {
  const lamp = D.lights.new(name, "AREA")
  lamp.energy = watts
  lamp.size = 2
  aim(lamp, pos)
}
C.scene.world = D.worlds.new("Slate")
C.scene.world.color = [.07,.085,.11]
C.scene.render.engine = "CYCLES"
return spec.parts.map(p => p.id)
