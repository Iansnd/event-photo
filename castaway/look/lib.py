# every scan once, heavy ones thinned, saved as one library
import bpy,sys
from mathutils import Matrix,Vector
BE='/tmp/claude-0/s/546480911465/scratchpad/be/src/';L=sys.argv[1:]
for a in L:
    k,cap=a.split(':');bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f'{BE}{k}/{k}.gltf');M=[o for o in bpy.data.objects if o.type=='MESH']
    n=sum(len(o.data.polygons) for o in M);cap=float(cap)*1e3
    for o in M:
        o.data.transform(o.matrix_world);o.parent=None;o.matrix_world=Matrix.Identity(4)
        if n>cap and len(o.data.polygons)>2000:
            mats=' '.join(m.name for m in o.data.materials).lower()
            m=o.modifiers.new('d','DECIMATE');m.ratio=max(.02,cap/n);dg=bpy.context.evaluated_depsgraph_get();o.data=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear()
    for o in [o for o in bpy.data.objects if o.type!='MESH']:bpy.data.objects.remove(o)
    for o in M:o.name=o.data.name=f'{k}__{o.name}'
    for i in bpy.data.images:
        if i.source=='FILE':i.filepath=bpy.path.abspath(i.filepath)
    bpy.ops.wm.save_as_mainfile(filepath=f'/tmp/claude-0/s/546480911465/scratchpad/look/lib_{k}.blend',relative_remap=False);print('LIB',k,n,sum(len(o.data.polygons) for o in M),[(o.name.split('__')[1],[round(x,1) for x in o.dimensions],[m.name for m in o.data.materials]) for o in M][:7],flush=True)
