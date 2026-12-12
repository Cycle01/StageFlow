# Switches the shared M_* materials to the official 2D map palette (sampled from official_2d_full.webp).
import bpy
PAL = {
    "M_Outside": "#A3FE8E", "M_LawnDark": "#A3FE8E", "M_Lawn": "#98DE93", "M_VenueGround": "#ECD9C0",
    "M_Path": "#F7EDE1", "M_Plaza": "#ECD9C0", "M_Asphalt": "#DDD8D0", "M_Marking": "#FFFFFF",
    "M_Sand": "#F3E7CC", "M_SeaShallow": "#A9D4E7", "M_SeaDeep": "#8EC6E0", "M_Foam": "#FFFFFF", "M_Rail": "#9A948C",
    "M_TreeA": "#5FA845", "M_TreeB": "#86C25A", "M_Trunk": "#8A6A4A", "M_Building": "#FFFFFF", "M_Roof": "#D9D2C8",
    "M_StallPink": "#EC1C8C", "M_StallMagenta": "#B0127A", "M_StallPurple": "#6E2C8E", "M_StallYellow": "#F6B8D3",
    "M_White": "#FFFFFF", "M_Metal": "#B8B4C0", "M_Water": "#7CC4E4", "M_Red": "#E5007E", "M_Teal": "#2BB8C9",
}
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c] + [1]
done = []
for name, hx in PAL.items():
    m = bpy.data.materials.get(name)
    if not m: continue
    if m.use_nodes and m.node_tree.nodes.get("Principled BSDF"):
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin(hx)
    m.diffuse_color = lin(hx); done.append(name)
for name, hx in (("M_LED", "#FF2DA8"), ("M_LEDLime", "#FF8AD0")):
    m = bpy.data.materials.get(name)
    if m:
        b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = lin(hx); b.inputs["Emission Color"].default_value = lin(hx)
        b.inputs["Emission Strength"].default_value = 1.5; done.append(name)
w = bpy.context.scene.world
if w and w.use_nodes and w.node_tree.nodes.get("Background"):
    w.node_tree.nodes["Background"].inputs[0].default_value = lin("#A3FE8E")
bpy.ops.wm.save_mainfile()
print("PALETTE_2D_OK", len(done))
