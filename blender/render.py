"""Renders a 3D file from PlanFlow with realistic light, along the walk it was saved with.

    blender --background --python render.py -- house.glb

Every frame is kept as a picture in a folder next to the file, so a run that was
stopped goes on where it was. The video is made from them at the end.
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
import numpy

OLDEST = (4, 2)
EXPOSURE = 0.5
LOOK = "AgX - High Contrast"
# How bright something has to be for this look to show it as black, white or a grey between them, in powers of two.
GREYS = [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.97, 1]
LIGHT = [-8, -5.85, -5.05, -4.01, -3.31, -2.77, -2.29, -1.79, -1.2, -0.47, 0.55, 1.58, 2]


def read_arguments():
    parser = argparse.ArgumentParser(prog="render.py", description="Renders a 3D file from PlanFlow with realistic light.")
    parser.add_argument("file", type=Path, help="the 3D file that PlanFlow saved")
    parser.add_argument("--still", type=float, metavar="SECOND", help="render one picture at this moment of the walk, and no video")
    parser.add_argument("--size", type=int, default=720, help="pixels on the shorter side (default: 720)")
    parser.add_argument("--samples", type=int, default=64, help="more is cleaner and slower (default: 64)")
    given = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return parser.parse_args(given)


def open_walk(file):
    """Opens the file in an empty scene, and returns the camera that takes the walk."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30  # before the file is read, so that every position falls on a frame of its own
    bpy.ops.import_scene.gltf(filepath=str(file))
    camera = next((one for one in scene.objects if one.type == "CAMERA" and "width" in one), None)
    if not camera or not camera.animation_data:
        sys.exit("There's no walk in this file. Save the 3D file again in PlanFlow, in the Export step.")
    scene.camera = camera
    scene.frame_start, scene.frame_end = (round(at) for at in camera.animation_data.action.frame_range)
    return scene, camera


def set_light(scene):
    """Sun from where PlanFlow has it, and a bright sky over green."""
    for lamp in scene.objects:
        if lamp.type == "LIGHT":
            lamp.data.energy = 12
            lamp.data.angle = math.radians(0.6)

    world = scene.world = bpy.data.worlds.new("Outside")
    if not world.node_tree:
        world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    direction = nodes.new("ShaderNodeTexCoord")
    height = nodes.new("ShaderNodeSeparateXYZ")
    colours = nodes.new("ShaderNodeValToRGB")
    links.new(direction.outputs["Generated"], height.inputs[0])
    links.new(height.outputs["Z"], colours.inputs[0])
    links.new(colours.outputs[0], nodes["Background"].inputs["Color"])
    ramp = colours.color_ramp.elements
    ramp[0].position, ramp[0].color = 0, (0.4, 0.44, 0.35, 1)
    ramp[1].position, ramp[1].color = 1, (0.35, 0.58, 0.9, 1)
    ramp.new(0.04).color = (0.86, 0.94, 1, 1)
    # A camera that's set for a room sees only white outside, so what it sees directly is made darker.
    ray = nodes.new("ShaderNodeLightPath")
    strength = nodes.new("ShaderNodeMapRange")
    strength.inputs["To Min"].default_value, strength.inputs["To Max"].default_value = 14, 1.6
    links.new(ray.outputs["Is Camera Ray"], strength.inputs["Value"])
    links.new(strength.outputs[0], nodes["Background"].inputs["Strength"])

    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = LOOK
    scene.view_settings.exposure = EXPOSURE


def set_card(scene, camera):
    """The look changes every colour, so the card with the plan gets the light with which it comes out as it is in PlanFlow."""
    card = next(one for one in camera.children_recursive if "width" in one)
    detail = 1.5 * scene.render.resolution_x / camera["width"]
    for name in ("plan", "route"):
        nodes = {one.type: one for one in bpy.data.materials[name].node_tree.nodes}
        if picture := nodes.get("TEX_IMAGE"):
            picture.image.scale(round(card["width"] * detail), round(card["height"] * detail))  # or thin lines would flicker
            shown = numpy.empty(len(picture.image.pixels), "f4")
            picture.image.pixels.foreach_get(shown)
            picture.image = bpy.data.images.new("Card", *picture.image.size, float_buffer=True)
            picture.image.pixels.foreach_set(light_for(shown))
        else:
            colour = nodes["EMISSION"].inputs["Color"]
            colour.default_value = light_for(numpy.array(colour.default_value) ** (1 / 2.2))


def light_for(shown):
    light = 2 ** (numpy.interp(shown, GREYS, LIGHT) - EXPOSURE)
    light[3::4] = 1  # nothing in it is see-through
    return light.astype("f4")


def set_quality(scene, camera, size, samples):
    shape = camera["width"], camera["height"]
    scene.render.resolution_x, scene.render.resolution_y = (round(side * size / min(shape) / 2) * 2 for side in shape)
    scene.render.engine = "CYCLES"
    scene.render.use_persistent_data = True
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoising_use_gpu = True  # a third faster; without a suitable card it uses the processor
    scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 12
    scene.cycles.device = "GPU" if find_graphics_card() else "CPU"


def find_graphics_card():
    cards = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            cards.compute_device_type = kind
        except TypeError:
            continue  # not on this system
        cards.refresh_devices()
        if any(one.type == kind for one in cards.devices):
            for one in cards.devices:
                one.use = one.type == kind
            return True
    return False


def make_video(pictures, target, like):
    """Puts the finished pictures one after the other. Their colours stay as they are."""
    film = bpy.data.scenes.new("Film")
    editor = film.sequence_editor_create()
    strips = getattr(editor, "strips", None) or editor.sequences  # its name before Blender 4.4
    strip = strips.new_image("Walk", str(pictures[0]), 1, 1)
    for picture in pictures[1:]:
        strip.elements.append(picture.name)
    film.frame_end = len(pictures)
    film.view_settings.view_transform = "Standard"
    film.render.fps = like.render.fps
    film.render.resolution_x, film.render.resolution_y = like.render.resolution_x, like.render.resolution_y
    if hasattr(film.render.image_settings, "media_type"):
        film.render.image_settings.media_type = "VIDEO"  # from Blender 5 on
    film.render.image_settings.file_format = "FFMPEG"
    film.render.ffmpeg.format = "MPEG4"
    film.render.ffmpeg.codec = "H264"
    film.render.ffmpeg.constant_rate_factor = "HIGH"
    film.render.filepath = str(target)
    bpy.ops.render.render(animation=True, scene=film.name)


def main():
    if bpy.app.version < OLDEST:
        sys.exit(f"This needs Blender {'.'.join(map(str, OLDEST))} or newer, and this is {bpy.app.version_string}.")
    chosen = read_arguments()
    file = chosen.file.resolve()
    if not file.is_file():
        sys.exit(f"There's no file at {file}.")
    scene, camera = open_walk(file)
    set_quality(scene, camera, chosen.size, chosen.samples)
    set_light(scene)
    set_card(scene, camera)

    if chosen.still is not None:
        scene.frame_set(min(scene.frame_end, scene.frame_start + round(max(0, chosen.still) * scene.render.fps)))
        scene.render.filepath = str(file.with_name(f"{file.stem}, {chosen.still:g} seconds.png"))
        bpy.ops.render.render(write_still=True)
        return print("Saved", scene.render.filepath)

    folder = file.with_name(f"{file.stem} frames, {chosen.size} pixels, {chosen.samples} samples")
    done = sorted(folder.glob("*.png"), key=lambda one: one.stat().st_mtime)
    for picture in done:  # those of an older 3D file don't fit, and the last one may be half written
        if picture == done[-1] or picture.stat().st_mtime < file.stat().st_mtime:
            picture.unlink()
    scene.render.filepath = str(folder / "####")
    scene.render.use_overwrite = False
    bpy.ops.render.render(animation=True)
    target = file.with_suffix(".mp4")
    make_video([folder / f"{frame:04}.png" for frame in range(scene.frame_start, scene.frame_end + 1)], target, scene)
    print("Saved", target)


main()
