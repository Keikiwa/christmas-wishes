"""Build the two firs on a fresh copy of snowglobe_craft.blend.

Run from the project root:
blender -b assets/models/snowglobe_craft.blend -P scripts/winter_fir.py
The same entry point is used by Blender MCP via runpy.run_path().
Blender coordinates: +Z up, -Y towards the reader, one unit = one Three.js unit.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector


OUT = Path(__file__).resolve().parents[1] / "assets" / "models"
UP = Vector((0, 0, 1))
FRONT = Vector((0, -1, 0))


def material(name, color, metal=0, rough=.66, emit=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb]
    mat.diffuse_color = (*linear, 1)
    pbr = mat.node_tree.nodes.get("Principled BSDF")
    pbr.inputs["Base Color"].default_value = mat.diffuse_color
    pbr.inputs["Metallic"].default_value = metal
    pbr.inputs["Roughness"].default_value = rough
    if emit:
        pbr.inputs["Emission Color"].default_value = mat.diffuse_color
        pbr.inputs["Emission Strength"].default_value = emit
    return mat


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


class Batch:
    """One mesh per finish/hinge instead of one draw call per sprig or bauble."""
    def __init__(self, name, mat):
        self.name, self.mat = name, mat
        self.vertices, self.faces = [], []

    def vertex(self, p):
        self.vertices.append(tuple(p))
        return len(self.vertices) - 1

    def quad(self, *indices):
        self.faces.append(indices)

    def strip(self, pairs):
        last = None
        for a, b in pairs:
            row = self.vertex(a), self.vertex(b)
            if last:
                self.quad(last[0], row[0], row[1], last[1])
            last = row

    def box(self, center, dimensions):
        c = Vector(center)
        dx, dy, dz = [d*.5 for d in dimensions]
        ids = [self.vertex(c + Vector((x, y, z))) for z in (-dz,dz)
               for x, y in ((-dx,-dy),(dx,-dy),(dx,dy),(-dx,dy))]
        self.quad(*ids[3::-1])
        self.quad(*ids[4:])
        for i in range(4):
            j = (i+1)%4
            self.quad(ids[i], ids[j], ids[j+4], ids[i+4])

    def band(self, center, axis, radius, width, slices=24, capped=False):
        # Rolled brass rims, boiler hoops and the tyres on the driving wheels.
        c = Vector(center)
        u = axis.orthogonal().normalized()*radius
        v = axis.cross(u)
        row = []
        for i in range(slices):
            a = tau*i/slices
            p = c + u*cos(a) + v*sin(a)
            row.append([self.vertex(p + axis*h) for h in (-width*.5, width*.5)])
        for i in range(slices):
            self.quad(row[i-1][0], row[i][0], row[i][1], row[i-1][1])
        if capped:
            self.quad(*(p[0] for p in reversed(row)))
            self.quad(*(p[1] for p in row))

    def bead(self, center, radius, slices=10, stacks=7):
        c = Vector(center)
        bottom = self.vertex(c - UP * radius)
        top = self.vertex(c + UP * radius)
        for j in range(1, stacks):
            v = pi * (j / stacks - .5)
            row = [self.vertex(c + radius * Vector((cos(v)*cos(a*tau/slices),
                                                     cos(v)*sin(a*tau/slices), sin(v))))
                   for a in range(slices)]
            for i in range(slices):
                if j == 1:
                    self.quad(bottom, row[i], row[i-1])
                else:
                    self.quad(last[i-1], last[i], row[i], row[i-1])
                if j == stacks - 1:
                    self.quad(row[i-1], row[i], top)
            last = row

    def finish(self, parent, smooth=True):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.vertices, [], self.faces)
        assert not data.validate(), self.name
        data.materials.append(self.mat)
        if smooth:
            data.polygons.foreach_set("use_smooth", [True]*len(self.faces))
        data.update()
        return link(bpy.data.objects.new(self.name, data), parent)


def jewel(parent, name, radius, location, gold, highlight):
    """Convex five-point jewel, recessed inset facets and raised gold fillet."""
    body = Batch(name, gold)
    rim = Batch(name + "_Fillet", highlight)
    outline = []
    for i in range(10):
        a = i*pi/5
        r = radius * (1 if i % 2 == 0 else .49)
        outline.append(Vector((sin(a)*r, 0, cos(a)*r)))
    for side in (-1, 1):
        front = FRONT * radius * side
        center = body.vertex(front * .37)
        inner = [body.vertex(p*.73 + front*.139) for p in outline]
        outer = [body.vertex(p) for p in outline]
        for i in range(10):
            triangle = (center, inner[i], inner[i-1])
            border = (inner[i-1], inner[i], outer[i], outer[i-1])
            body.quad(*triangle[::side])
            body.quad(*border[::side])
        rim.strip([(p*.78 + front*.128, p*.84 + front*.096)
                   for p in outline + outline[:1]])
    star = body.finish(parent, False)
    star.location = location
    rim.finish(star, False)
    return star


def spray(batch, start, end, side, width, curve, teeth=4):
    """Ridged, tapering feather with a cut silhouette and an upturned tip."""
    def point(t):
        return start.lerp(end, t) + UP * (curve*t*(t-1))

    tip = batch.vertex(end)
    last = None
    for j in range(teeth*2):
        t = j / (teeth*2)
        w = width * (.34 + .66*sin(pi*(.13+t*.82))) * (1 if j%2 else .62)
        edge = point(t + (.085 if j%2 else 0)) - UP*w*.31
        row = (batch.vertex(edge - side*w), batch.vertex(point(t)+UP*w*.32),
               batch.vertex(edge + side*w))
        if last:
            for i in (0, 1):
                batch.quad(last[i], row[i], row[i+1], last[i+1])
        last = row
    batch.quad(last[0], tip, last[1])
    batch.quad(last[1], tip, last[2])


def needles(batch, start, tip, cross, length, rng):
    """Splayed clusters on both sides of a twig. Narrow tapering tips catch rim light."""
    direction = (tip-start).normalized()
    # Stagger the needles along the stem instead of lining up triangular fins.
    count = 5 if length > .051 else 3
    for i in range(count):
        for sign in (-1,1):
            t = .15 + .78*(i+rng.uniform(.08,.92))/count
            anchor = start.lerp(tip, t)
            lateral = sign*rng.uniform(.57,1.3)*(1.3-t*.6)
            lift = rng.uniform(-.12,.94)
            fin = (direction + lateral*cross + UP*lift).normalized()
            size = length*rng.uniform(.62,1.14)*(1.16-.36*t)
            base = anchor + UP*.004
            outer = base + size*fin
            wing = UP.cross(fin).normalized()*size*.074
            # Two tapered faces share a raised ridge along the needle.
            a = batch.vertex(base)
            middle = base.lerp(outer,.42) - UP*size*.06
            l = batch.vertex(middle-wing)
            r = batch.vertex(middle+wing)
            b = batch.vertex(outer)
            batch.quad(a, b, l)
            batch.quad(a, r, b)


def winter_crown(parent):
    rng = Random(241226)
    shade = Batch("Fir_Shadow", material("Spruce shadow", "072b23"))
    foliage = [Batch("Fir_" + name, material(name, color, rough=.81))
               for name, color in (("Balsam", "104634"), ("Malachite", "176045"),
                                   ("SeaGreen", "20745a"), ("NewGrowth", "38815e"))]
    tips = Batch("Fir_Needles", material("Silver spruce tips", "227654", rough=.82))
    snow = Batch("Fir_Frost", material("Frosted branch tips", "d8ebea", rough=.89))
    needles_rng = Random(412)
    # Tip height, canopy radius and number of main boughs. Branches stagger
    # between tiers; the lower edge is clear of the train, lamp and cottage.
    tiers = [(-.54, 1.04, 17), (-.36, .946, 16), (-.15, .878, 16),
             (.041, .783, 15), (.24, .70, 14), (.436, .61, 13),
             (.615, .51, 12), (.795, .432, 11), (.971, .335, 10),
             (1.12, .248, 9), (1.25, .166, 7), (1.36, .095, 6)]
    for k, (z, radius, count) in enumerate(tiers):
        phase = k*2.4
        for j in range(count):
            angle = tau*(j+rng.uniform(-.14,.14))/count + phase
            radial = Vector((cos(angle), sin(angle), 0))
            tangent = UP.cross(radial)
            extent = radius*rng.uniform(.92,1.07)
            rise = .12 + radius*.26
            width = radius*pi/count
            h = z + rng.uniform(-.046,.046)
            bend = rng.uniform(-.11,.11)

            def spine(t):
                height = h + rise*(1-t)**1.52 - width*.41*sin(t*pi)
                return (radial * (extent*t) + tangent * (t*t*bend*extent)
                        + UP * height)

            # The dark inner bough hides the trunk between the lighter sprays.
            spray(shade, spine(.035), spine(.79)-UP*.025, tangent, width*.87, .09, 3)
            base = rng.choice([0, 0, 1]) if k < 6 else rng.choice([0, 1, 1])
            spray(foliage[base], spine(.19), spine(1)+UP*.057, tangent, width*.36, .17, 5)
            needles(tips, spine(.62), spine(1)+UP*.057, tangent, width*.53, needles_rng)
            for side in (-1, 1):
                for n in range(4):
                    f = .25 + .16*n + rng.uniform(-.035,.035)
                    start = spine(f)
                    spread = width*(.91 - .098*n)*rng.uniform(.88,1.29)
                    tip = (spine(min(1, f+.225)) + tangent*side*spread
                           + UP*rng.uniform(.012,.107))
                    along = tip-start
                    cross = UP.cross(along).normalized()
                    tone = min(3, base + rng.choice((0,0,1,1,2)))
                    tilt = (cross + UP*side*.45).normalized()
                    spray(foliage[tone], start, tip, tilt, width*(.31-.036*n), .06, 4)
                    if n:
                        needles(tips if n%2 else foliage[1], start, tip, cross, width*.48, needles_rng)
                    # Individual snow traces follow the ridges, never detached spheres.
                    if n>=1 and rng.random() < .37:
                        spray(snow, start.lerp(tip,.17) + UP*(width*.16),
                              tip+UP*.009, tilt, width*rng.uniform(.19,.32), .038, 3)
            if rng.random() < .56:
                spray(snow, spine(.63)+UP*(width*.32), spine(.991)+UP*.065,
                      tangent, width*.37, .047, 4)
    for batch in [shade, *foliage, tips, snow]:
        batch.finish(parent)
    gold = material("Crown brushed gold", "f9af3b", .79, .26, .24)
    light = material("Crown champagne fillet", "ffdb7a", .53, .17, .72)
    jewel(parent, "Tree_Star", .258, (0,0,1.614), gold, light)


def railway_details():
    """Add readable silhouettes and brasswork on both sides of each coach."""
    brass = material("Satin brass piping", "efbc65", .69, .31, .055)
    enamel = material("Crimson wheel enamel", "952132", .23, .43)
    lacquer = material("Pine coach trim", "114238", .26, .45)
    timber = material("Window walnut", "713e25", .02, .76)
    amber = material("Lantern glass", "ffd275", .06, .34, 1.65)
    right = Vector((1,0,0))
    for i, axles in enumerate(((.085,0,-.085),(.052,-.052),(.055,-.055))):
        car = bpy.data.objects[("Train_Loco", "Train_Car2", "Train_Car3")[i]]
        trim = Batch(f"Rail_Fillet_{i}", brass)
        hubs = Batch(f"Rail_Drivers_{i}", enamel)
        length = (.28,.176,.19)[i]
        for sign in (-1,1):
            x = sign*.064
            for y in axles:
                hubs.band((x,y,.025),right,.019,.006,16,True)
                trim.band((sign*.068,y,.025),right,.007,.004,12,True)
            trim.box((sign*.07,0,.024),(.003,2*axles[0],.004))
            trim.box((sign*.055,0,.05),(.006,length,.008))
            if i != 1:
                y, z, span = (.075,.118,.06) if i==0 else (0,.09,.13)
                for dz in (-.024,.024):
                    trim.box((x,y,z+dz),(.005,span+.006,.004))
                for column in range(-1,2):
                    trim.box((x,y+column*span/2,z),(.005,.005,.05))
            else:
                for y in (-.036,.038):
                    hubs.box((0,y,.096),(.013,.062,.063))
                    trim.box((0,y,.096),(.062,.011,.063))
                    trim.bead((0,y,.13),.009)
        if i == 0:
            for y in (.005,-.047,-.109):
                trim.band((0,y,.085),FRONT,.0555,.008)
            for h, r in ((.156,.023),(.194,.029)):
                trim.band((0,-.095,h),UP,r,.009,24,True)
            trim.band((0,-.036,.139),UP,.017,.018,16,True)
            trim.bead((0,-.036,.15),.014)
            hubs.box((0,.075,.167),(.127,.12,.014))
            trim.box((0,-.16,.013),(.14,.013,.008))
            for j in range(-4,5):
                x = j*.015
                hubs.strip([((x-.004,-.165,.016),(x+.004,-.165,.016)),
                            ((x*.8-.004,-.138,.05),(x*.8+.004,-.138,.05))])
        elif i == 2:
            trim.box((0,0,.133),(.119,.19,.008))
            roof = Batch("Rail_ArchedRoof", lacquer)
            roof.strip([((x,-.101,.153+.019*cos(x*pi/.13)),(x,.101,.153+.019*cos(x*pi/.13)))
                        for x in [j*.013 for j in range(-5,6)]])
            roof.finish(car)
        trim.finish(car, False)
        hubs.finish(car, False)

    # Rear and side windows keep the cottage lit throughout the circuit.
    cabin = bpy.data.objects["Cottage_Group"]
    frame = Batch("Cottage_Mullions", timber)
    panes = Batch("Cottage_Win_Gables", amber)
    for x in (-.095,.095):
        for side in (-1,1):
            if side == 1:
                panes.box((x,.144,.02),(.068,.014,.068))
            frame.box((x,side*.154,.02),(.007,.004,.071))
            frame.box((x,side*.154,.02),(.071,.004,.007))
            frame.box((x,side*.154,-.019),(.089,.024,.009))
    panes.box((-.175,0,.02),(.015,.076,.072))
    for side in (-1,1):
        frame.box((side*.184,0,.02),(.004,.076,.006))
        frame.box((side*.184,0,.02),(.004,.006,.072))
        frame.box((side*.184,0,-.022),(.025,.09,.01))
    frame.finish(cabin, False)
    panes.finish(cabin, False)


def paper_fir():
    """A separate, hinged miniature with five pleated skirts and foil trim."""
    root = link(bpy.data.objects.new("PopUpFir", None))
    pine = [material("Folded " + name, color, .06, .52)
            for name, color in (("forest", "073831"), ("jade", "105b46"), ("mint", "1a7351"))]
    gold = material("Satin gold", "f6be54", .74, .25, .18)
    ivory = material("Pearl lights", "ffeb9c", .36, .2, 1.3)
    berry = material("Ruby glass", "c50b27", .36, .16, .115)
    red = material("Wine silk", "a40c23", .11, .4)
    foil = material("Foil rim", "ffdf86", .6, .26, .47)
    for i, (height, span, depth) in enumerate([
        (.04, .153, .172), (.115, .138, .168), (.189, .118, .153),
        (.257, .092, .133), (.316, .065, .112)
    ]):
        hinge = link(bpy.data.objects.new(f"Fold_{i}", None), root)
        hinge.location = (0,0,height)
        leaf = Batch(f"Paper_Fan_{i}", pine[i//2])
        edge = Batch(f"Paper_Edge_{i}", foil)
        festoon = Batch(f"Paper_Chain_{i}", gold)
        bulbs = Batch(f"Paper_Pearls_{i}", ivory)
        rubies = Batch(f"Paper_Rubies_{i}", berry)
        # A convex concertina profile. Lower skirts project furthest from the page.
        def point(t, v):
            fold = .5+.5*cos(t*6*pi)
            x = span*t*(1-v)
            y = -.022 - span*((.67*(1-t*t)+.17*fold)*(1-v)+.14)
            z = v*depth + (1-v)*span*(.21*t*t + .046*cos(t*6*pi))
            return Vector((x,y,z))

        for j in range(24):
            l, r = j/12-1, (j+1)/12-1
            leaf.strip([(point(r,v),point(l,v)) for v in (0,.52,.99)])
        leaf.finish(hinge, False)
        edge.strip([(point(j/12,.012)+FRONT*.002,point(j/12,.053)+FRONT*.002)
                    for j in range(-12,13)])
        edge.finish(hinge)
        def chain(t):
            return point(t, .16+.17*abs(sin(pi*t))) + FRONT*.008

        festoon.strip([(chain(t/24),chain(t/24)+UP*.0033) for t in range(-22,23)])
        festoon.finish(hinge)
        for j in range(-3,4):
            p = chain(j*.274)
            if (i+j)%2:
                rubies.bead(p + FRONT*.004, .0095+.003*(1-i/4))
            else:
                bulbs.bead(p + FRONT*.004, .0066, 8, 5)
        rubies.finish(hinge)
        bulbs.finish(hinge)

    # Silk bow loops folded around the stem with dovetail-cut tails.
    bow = Batch("Paper_Bow", red)
    for sign in (-1,1):
        loop = []
        for j in range(17):
            t = j*pi/8
            x = (.035-.03*cos(t))
            y = -.14-.017*sin(t)
            z = .046+.13*x
            w = .009+.014*x/.065
            loop.append(((sign*x,y,z-w),(sign*x,y,z+w)))
        bow.strip(loop)
        bow.strip([((sign*.008,-.142,.05),(sign*.029,-.142,.05)),
                   ((sign*.025,-.142,.009),(sign*.04,-.141,.024)),
                   ((sign*.04,-.141,.024),(sign*.052,-.14,.013))])
    bow.finish(root)
    knot = Batch("Paper_Knot", gold)
    knot.bead((0,-.16,.049),.016)
    knot.finish(root)
    jewel(root, "Paper_Star", .052, (0,-.052,.446), gold, ivory)
    return root


def export(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    path = OUT / (name + '.glb')
    status = bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB',
        use_selection=True, export_apply=True, export_texcoords=False,
        export_yup=True, export_normals=True, export_materials='EXPORT')
    assert 'FINISHED' in status, path
    print(name, path.stat().st_size, 'bytes')


def build():
    if Path(bpy.data.filepath).resolve() != (OUT / 'snowglobe_craft.blend').resolve():
        raise RuntimeError('Open the original snowglobe_craft.blend first.')
    dio = bpy.data.objects["Diorama_Core"]
    for obj in list(dio.children):
        if obj.name.startswith(("Tree_Tier_", "SnowPillow_")) or obj.name == "Tree_Star":
            bpy.data.objects.remove(obj, do_unlink=True)
    winter_crown(dio)
    railway_details()
    bpy.context.view_layer.update()
    export("winter_globe", list(bpy.context.scene.objects))
    paper = paper_fir()
    bpy.context.view_layer.update()
    export("paper_fir", [paper, *paper.children_recursive])
    # In the editable scene keep the paper sculpture next to the snow globe.
    paper.location = (2.5,0,-1.25)
    paper.scale = (4,4,4)
    bpy.context.view_layer.objects.active = paper
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'winter_atelier.blend'), compress=True, copy=True)


if __name__ == "__main__":
    build()
