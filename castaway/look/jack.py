import bpy,math,sys
from mathutils import Vector,Matrix,Euler
NJ='/tmp/claude-0/s/546480911465/scratchpad/nj/rigged.blend';BE='/tmp/claude-0/s/546480911465/scratchpad/be/'
def mat(n,c,r=.7,bump=0,sc=60,sheen=0):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=r;no=t.nodes.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=sc;no.inputs['Detail'].default_value=8
    co=t.nodes.new('ShaderNodeTexCoord');t.links.new(co.outputs['Object'],no.inputs[0]);x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.inputs[6].default_value=(*[v*.55 for v in c],1);x.inputs[7].default_value=(*[min(1,v*1.35) for v in c],1);t.links.new(no.outputs[0],x.inputs[0]);t.links.new(x.outputs[2],b.inputs['Base Color'])
    if bump:q=t.nodes.new('ShaderNodeBump');q.inputs['Strength'].default_value=bump;q.inputs['Distance'].default_value=.004;t.links.new(no.outputs[0],q.inputs['Height']);t.links.new(q.outputs[0],b.inputs['Normal'])
    return m
def grade(m,f):
    t=m.node_tree;b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0];l=b.inputs['Base Color'].links
    if not l:return
    s=l[0].from_socket;f(t,s,b.inputs['Base Color'])
def gradeRGB(lift,gain,sat=1,gam=1):
    def f(t,s,d):
        h=t.nodes.new('ShaderNodeHueSaturation');h.inputs['Saturation'].default_value=sat;t.links.new(s,h.inputs['Color'])
        g=t.nodes.new('ShaderNodeGamma');g.inputs[1].default_value=gam;t.links.new(h.outputs[0],g.inputs[0])
        a=t.nodes.new('ShaderNodeVectorMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=gain;a.inputs[2].default_value=lift;t.links.new(g.outputs[0],a.inputs[0]);t.links.new(a.outputs[0],d)
    return f
def cloth(lift,gain):
    def f(t,s,d): # colour the canvas, leave skin and shirt as they are
        sp=t.nodes.new('ShaderNodeSeparateColor');t.links.new(s,sp.inputs[0]);q=t.nodes.new('ShaderNodeMath');q.operation='DIVIDE';t.links.new(sp.outputs[0],q.inputs[0]);t.links.new(sp.outputs[1],q.inputs[1]);r=t.nodes.new('ShaderNodeMapRange');r.inputs[1].default_value=1.12;r.inputs[2].default_value=1.3;t.links.new(q.outputs[0],r.inputs[0])
        a=t.nodes.new('ShaderNodeVectorMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=[g*1.5 for g in gain];a.inputs[2].default_value=lift;t.links.new(s,a.inputs[0]);x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';t.links.new(r.outputs[0],x.inputs[0]);t.links.new(a.outputs[0],x.inputs[6]);t.links.new(s,x.inputs[7]);t.links.new(x.outputs[2],d)
    return f
def boots(t,s,d): # leather boots: the reddest part of that texture goes dark
    sp=t.nodes.new('ShaderNodeSeparateColor');t.links.new(s,sp.inputs[0]);q=t.nodes.new('ShaderNodeMath');q.operation='DIVIDE';t.links.new(sp.outputs[0],q.inputs[0]);t.links.new(sp.outputs[2],q.inputs[1]);r=t.nodes.new('ShaderNodeMapRange');r.inputs[1].default_value=2.6;r.inputs[2].default_value=4.0;t.links.new(q.outputs[0],r.inputs[0]);a=t.nodes.new('ShaderNodeVectorMath');a.operation='MULTIPLY';a.inputs[1].default_value=(.30,.27,.26);t.links.new(s,a.inputs[0]);x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';t.links.new(r.outputs[0],x.inputs[0]);t.links.new(s,x.inputs[6]);t.links.new(a.outputs[0],x.inputs[7]);t.links.new(x.outputs[2],d)
def tube(n,P,r,m,cyc=False,res=6):
    c=bpy.data.curves.new(n,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=res;s=c.splines.new('NURBS');s.points.add(len(P)-1)
    for p,q in zip(s.points,P):p.co=(*q,1)
    s.use_cyclic_u=cyc;s.use_endpoint_u=not cyc;s.order_u=4;c.materials.append(m);o=bpy.data.objects.new(n,c);bpy.context.scene.collection.objects.link(o);return o
def load(clip='idle',t=.4,face=0,turn=0,look=(0,0)):
    """Jack, posed and dressed, standing at the origin facing -Y; returns the empty that carries everything"""
    with bpy.data.libraries.load(NJ) as(a,b):b.objects=[o for o in a.objects];b.actions=[x for x in a.actions if x==clip]
    O=[o for o in b.objects if o];S=bpy.context.scene
    for o in O:S.collection.objects.link(o)
    rig=[o for o in O if o.type=='ARMATURE'][0];rig.animation_data_clear();rig.animation_data_create();ac=b.actions[0];rig.animation_data.action=ac
    if ac.slots:rig.animation_data.action_slot=ac.slots[0]
    a0,a1=ac.frame_range;S.frame_set(int(a0+(a1-a0)*t));return O,rig
def dress(O,rig):
    S=bpy.context.scene;new=[];before=set(S.objects)
    leather=mat('leather',(.17,.075,.03),.5,.5,90);rope=mat('rope',(.42,.30,.16),.95,1,220);orange=mat('orange',(.72,.115,.018),.8,.4,160);canvas=mat('canvas',(.20,.175,.115),.95,.7,260);brass=mat('brass',(.6,.38,.12),.35);brass.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1
    M={m.name.split('.')[0]:m for o in O if o.type=='MESH' for m in o.data.materials}
    grade(M['J_torso'],cloth((.004,.002,0),(.92,.62,.40)));grade(M['J_legs'],gradeRGB((.030,.015,.006),(1.0,.86,.64),1.1,.95));grade(M['J_legs'],boots);grade(M['J_pack'],gradeRGB((.055,.040,.020),(2.2,1.75,1.1),1.1,.85))
    for k in('J_hair','J_hair_beard','J_hair_brow'):
        if k in M:grade(M[k],gradeRGB((.02,.008,.002),(1.55,1.12,.80),.95,.9))
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
    def pts(n):
        o=[o for o in O if o.name.split('.')[0]==n][0].evaluated_get(dg);return [o.matrix_world@v.co for v in o.data.vertices]
    P=pts('J_pack');lo=Vector([min(p[i] for p in P) for i in range(3)]);hi=Vector([max(p[i] for p in P) for i in range(3)]);c=(lo+hi)/2;print('pack',lo,hi)
    bn=lambda n:rig.matrix_world@rig.pose.bones[n].head
    f=(bn('thigh_l')-bn('thigh_r')).normalized();R=f;B=Vector((-R.y,R.x,0)).normalized() # R: his left, B: behind him
    if (c-bn('spine_03')).dot(B)<0:B=-B
    U=Vector((0,0,1));print('back',B,'neck',bn('neck_01'),'pelvis',bn('pelvis'))
    # bedroll strapped under the pack
    z=lo.z+.035;e=c+B*.03;e.z=z
    for q,(r,m) in enumerate([(.078,canvas)]):
        cu=tube('bedroll',[e+R*x for x in(-.25,-.15,0,.15,.25)],r,m);cu.data.use_fill_caps=True
    sp=[]
    for i in range(60):a=i*.42;rr=.075*(1-i/64);sp.append(e+R*.252+B*math.cos(a)*rr+U*math.sin(a)*rr)
    tube('rollend',sp,.0045,mat('canvas2',(.32,.27,.17),.95));sp2=[p-R*.504 for p in sp];tube('rollend2',sp2,.0045,bpy.data.materials['canvas2'])
    for x in(-.14,.14):tube('rs',[e+R*x+B*math.cos(a)*.083+U*math.sin(a)*.083 for a in[i*math.pi/6 for i in range(12)]],.009,leather,True)
    # coil of ship's rope hung on the right of the pack
    o=c-R*.215+B*.03+U*.0
    pr=[]
    for i in range(7*24+1):a=i/24*2*math.pi;k=i/24;rr=.118+.012*math.sin(k*2.3);pr.append(o-R*(.02+.012*math.sin(k*5))+B*(math.cos(a)*rr*.72+.004*k)+U*(math.sin(a)*rr*1.25-.03+.004*math.sin(k*3)))
    tube('ropecoil',pr,.0085,rope)
    tube('ropeband',[o-R*.02+U*.11+R*math.cos(a)*.035+B*math.sin(a)*.045 for a in[i*math.pi/5 for i in range(10)]],.009,rope,True)
    # scarf torn from a life vest: collar roll and two tails down the back
    n=bn('neck_01')+U*.045+B*.012
    for k in range(4):tube('scarf%d'%k,[n+U*(-.012*k+.014*math.sin(a*2+k)+(.012 if math.cos(a)>0 else -.02))+R*math.cos(a+math.pi/2)*(.083+.010*k)+B*math.sin(a+math.pi/2)*(.085+.010*k) for a in[i*2*math.pi/14 for i in range(14)]],.019-.001*k,orange,True)
    import random;rn=random.Random(3)
    for s,L in((.03,.34),(-.035,.27)):
        W=9;H=16;v=[];fc=[];base=n+B*.115-R*s+U*.0
        for j in range(H+1):
            t=j/H;wv=.030*math.sin(t*5+s*40)*t
            for i in range(W+1):
                x=(i/W-.5)*(.075+.03*t)*(1+.12*math.sin(t*9));v.append(base+R*(x+.09*t*(1 if s>0 else -.3))+B*(.11*t+.012*math.sin(i*1.5+t*6)+wv)+U*(.02-L*t*(1-.35*t)+(.02*rn.random() if j==H else 0)))
        for j in range(H):
            for i in range(W):q=j*(W+1)+i;fc.append((q,q+1,q+W+2,q+W+1))
        me=bpy.data.meshes.new('tail');me.from_pydata(v,[],fc);me.materials.append(orange);ob=bpy.data.objects.new('tail',me);S.collection.objects.link(ob);ob.modifiers.new('s','SOLIDIFY').thickness=.004;ob.modifiers.new('b','SUBSURF').render_levels=2
        for p in me.polygons:p.use_smooth=True
    # belt with pouches and a brass ship's compass
    pv=bn('pelvis')+U*.075
    for sd,w in((1,.06),(-1,.055)):
        bpy.ops.mesh.primitive_cube_add(size=1,location=pv+R*sd*.165+B*.045);b=bpy.context.object;b.scale=(w*.6,w*1.3,w*1.5);b.rotation_euler=(0,0,math.atan2(R.y,R.x));m=b.modifiers.new('b','BEVEL');m.width=.012;m.segments=4;b.data.materials.append(leather);b.name='pouch'
    tube('belt',[pv+U*.0+R*math.cos(a)*.168+B*(math.sin(a)*.128+.012) for a in[i*2*math.pi/16 for i in range(16)]],.016,leather,True)
    # the fire axe across his back
    pre=set(S.objects);bpy.ops.import_scene.gltf(filepath=BE+'src/wooden_axe_02/wooden_axe_02.gltf');ax=[o for o in S.objects if o not in pre and o.type=='MESH'];print('axe',[(o.name,tuple(o.dimensions)) for o in ax])
    for o_ in ax[1:]:o_.hide_render=True
    A=ax[0];A.parent=None;d=A.data;xs=[v.co for v in d.vertices];cc=sum(xs,Vector())/len(xs);ext=[max(p[i] for p in xs)-min(p[i] for p in xs) for i in range(3)];L=ext.index(max(ext));d.transform(Matrix.Translation(-cc));
    bpy.context.view_layer.update();ln=Vector((0,0,0));ln[L]=1;dirw=(U*.86+R*.5).normalized();q=ln.rotation_difference(dirw);A.rotation_mode='QUATERNION';A.scale=(1,1,1);A.matrix_world=Matrix.Translation(c+B*(.5*(hi-lo).dot(Vector((abs(B.x),abs(B.y),0)))+.02)+U*.10)@q.to_matrix().to_4x4()@Matrix.Scale(.86/max(ext),4)
    em=bpy.data.objects.new('JACK',None);S.collection.objects.link(em)
    for o in list(S.objects):
        if (o in O or o not in before) and o is not em and o.parent is None:o.parent=em
    return em
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;clip,t=sys.argv[-2],float(sys.argv[-1]);O,rig=load(clip,t);em=dress(O,rig)
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;nt=w.node_tree;e=nt.nodes.new('ShaderNodeTexEnvironment');e.image=bpy.data.images.load('/tmp/claude-0/s/546480911465/scratchpad/look/qwantani_late_afternoon_puresky.hdr');nt.links.new(e.outputs[0],nt.nodes['Background'].inputs[0]);nt.nodes['Background'].inputs[1].default_value=.7
    c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(c);S.camera=c;c.data.lens=70
    S.render.engine='CYCLES';S.cycles.samples=24;S.cycles.use_denoising=True;S.render.resolution_x=520;S.render.resolution_y=900;S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
    for i,a in enumerate((25,155,205)):
        a=math.radians(a);c.location=(math.sin(a)*4.6,-math.cos(a)*4.6,1.5);c.rotation_euler=(Vector((0,0,.95))-c.location).to_track_quat('-Z','Y').to_euler();S.render.filepath=f'/tmp/claude-0/s/546480911465/scratchpad/look/jk{i}.png';bpy.ops.render.render(write_still=True)
