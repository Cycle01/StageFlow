import bpy
img = bpy.data.images.load(r"C:\Users\Lus\Desktop\backend bogdan\map3d\reference\official_2d_full.webp", check_existing=True)
W, H = img.size; px = img.pixels[:]
def at(x, y):
    # Blender pixel rows start at the bottom
    yy = H - 1 - y; acc = [0, 0, 0]; n = 0
    for dx in range(-3, 4):
        for dy in range(-3, 4):
            i = ((yy + dy) * W + (x + dx)) * 4
            for k in range(3): acc[k] += px[i + k]
            n += 1
    lin = [a / n for a in acc]
    srgb = lin
    return '#%02X%02X%02X' % tuple(max(0, min(255, round(c * 255))) for c in srgb)
P = {"outside_field_north": (3000, 150), "outside_field_camping": (1700, 120), "legend_panel": (600, 1900), "lawn_planets": (2050, 1500),
     "lawn_east": (3000, 960), "path_main": (2480, 1240), "plaza": (2680, 1500), "beach": (3700, 1100), "sea": (3790, 1300),
     "road_left": (60, 900), "parking": (400, 100), "venue_edge_path": (1530, 1300), "camping_tent_pink": (2290, 70)}
print("SIZE", W, H)
for k, (x, y) in P.items(): print(k, at(x, y))
