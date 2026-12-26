import time;T0=time.time()
import bpy,math,random,sys,numpy as np,os
from mathutils import Vector,Matrix,Euler,noise as mn0
W='/tmp/claude-0/s/546480911465/scratchpad/look/';sys.path.insert(0,W);import jack as J
A=dict(a.split('=') for a in sys.argv if '=' in a);RX=int(A.get('w',704));SPP=int(A.get('spp',12));OUT=A.get('out','p')
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;R=random.Random(11);rs=np.random.default_rng(4)
def lib(f,pat=''):
    with bpy.data.libraries.load(f) as(a,b):b.objects=[o for o in a.objects if pat in o]
    return [o for o in b.objects if o and o.type=='MESH']
T={k:lib(W+f'lib_{k}.blend') for k in('island_tree_01','island_tree_02','island_tree_03','jacaranda_tree','fern_02','coastal_cliff_04','coastal_cliff_01','shrub_02','pachira_aquatica_01','root_cluster_01')}
PM=[lib('/tmp/claude-0/s/546480911465/scratchpad/be/palm.blend',f'palm{i}_') for i in range(4)];PM=[[o for o in p if o.name.split('.')[0].endswith('_0')] for p in PM]
crag=lib('/tmp/claude-0/s/546480911465/scratchpad/be/out/coast_rocks_05.blend','_L0')[0]
for m in bpy.data.materials: # leaves let light through, palms carry their painted colour
    t=m.node_tree
    if not t:continue
    b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED']
    if not b:continue
    b=b[0];n=m.name.lower();bc=b.inputs['Base Color']
    if 'palm' in n and bc.links:
        l=bc.links[0].from_socket;a=t.nodes.new('ShaderNodeVertexColor');a.layer_name='Color';x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=1;t.links.new(l,x.inputs[6]);t.links.new(a.outputs[0],x.inputs[7]);t.links.new(x.outputs[2],bc)
    if any(k in n for k in('leaves','leaf','fern','shrub')) and bc.links:
        l=bc.links[0].from_socket;h=t.nodes.new('ShaderNodeHueSaturation');h.inputs['Saturation'].default_value=1.15;h.inputs['Value'].default_value=1.55;oi=t.nodes.new('ShaderNodeObjectInfo');mr=t.nodes.new('ShaderNodeMapRange');mr.inputs[3].default_value=.465;mr.inputs[4].default_value=.515;t.links.new(oi.outputs['Random'],mr.inputs[0]);t.links.new(mr.outputs[0],h.inputs['Hue']);t.links.new(l,h.inputs['Color']);t.links.new(h.outputs[0],bc)
        tr=t.nodes.new('ShaderNodeBsdfTranslucent');g=t.nodes.new('ShaderNodeVectorMath');g.operation='MULTIPLY';g.inputs[1].default_value=(1.5,1.35,.5);t.links.new(h.outputs[0],g.inputs[0]);t.links.new(g.outputs[0],tr.inputs[0]);ms=t.nodes.new('ShaderNodeMixShader');ms.inputs[0].default_value=.38;out=[q for q in t.nodes if q.type=='OUTPUT_MATERIAL'][0];src=out.inputs[0].links[0].from_socket
        al=b.inputs['Alpha'];tp=t.nodes.new('ShaderNodeBsdfTransparent');mx=t.nodes.new('ShaderNodeMixShader')
        if al.links:
            asock=al.links[0].from_socket;t.links.remove(al.links[0]);al.default_value=1;t.links.new(asock,mx.inputs[0])
        else:mx.inputs[0].default_value=1
        t.links.new(src,ms.inputs[1]);t.links.new(tr.outputs[0],ms.inputs[2]);t.links.new(tp.outputs[0],mx.inputs[1]);t.links.new(ms.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],out.inputs[0])
def put(o,loc,s=1,rot=(0,0,0)):
    q=bpy.data.objects.new(o.name,o.data);S.collection.objects.link(q);q.location=loc;q.scale=(s,s,s) if not hasattr(s,'__len__') else s;q.rotation_euler=rot;return q
# ---------- land
def nz(x,y,f,o,seed):
    r=np.random.default_rng(seed);a=np.zeros_like(x);am=1;tot=0
    for k in range(o):
        g=r.random((64,64));u=x*f+r.random()*50;v=y*f+r.random()*50;i=np.floor(u).astype(int);j=np.floor(v).astype(int);p=u-i;q=v-j;p=p*p*(3-2*p);q=q*q*(3-2*q);G=lambda a_,b_:g[a_%64,b_%64];a+=am*((G(i,j)*(1-p)+G(i+1,j)*p)*(1-q)+(G(i,j+1)*(1-p)+G(i+1,j+1)*p)*q-.5);tot+=am;am*=.5;f*=2.07
    return a/tot*2
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def H(x,y):
    x=np.asarray(x,float);y=np.asarray(y,float);shore=128+30*np.sin(x*.014+.9)+16*nz(x,y*0,.012,3,1)+(150*ss(-55,-150,x))+150*ss(120,260,x)
    d=shore-y;h=np.where(d>0,14*(1-np.exp(-np.maximum(d,0)/60))+np.maximum(d,0)*.02,-np.maximum(-d,0)*.085);h=h+nz(x,y,.02,4,2)*7*ss(35,90,d)
    h=h+62*ss(-85,-125,x+14*nz(x,y,.02,3,5))*ss(360,270,y)*0+38*ss(120,230,x)*ss(0,60,d)*(1+.6*nz(x,y,.012,3,7));return np.maximum(h,-14)
nx,ny=560,460;X,Y=np.meshgrid(np.linspace(-520,560,nx),np.linspace(4,820,ny));Z=H(X,Y);v=np.stack([X,Y,Z],-1).reshape(-1,3);I=np.arange(nx*ny).reshape(ny,nx);F=np.stack([I[:-1,:-1],I[:-1,1:],I[1:,1:],I[1:,:-1]],-1).reshape(-1,4)
def mesh(n,v,f,m):
    me=bpy.data.meshes.new(n);me.from_pydata(v.tolist() if hasattr(v,'tolist') else v,[],f.tolist() if hasattr(f,'tolist') else f);me.materials.append(m);me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));o=bpy.data.objects.new(n,me);S.collection.objects.link(o);return o
def nm(n):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;return m,t,t.nodes['Principled BSDF'],t.nodes.new,t.links.new
m,t,b,N,K=nm('land');g=N('ShaderNodeNewGeometry');sx=N('ShaderNodeSeparateXYZ');K(g.outputs['Position'],sx.inputs[0]);no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=.12;no.inputs['Detail'].default_value=10;K(g.outputs['Position'],no.inputs[0]);ad=N('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=4;K(no.outputs[0],ad.inputs[0]);K(sx.outputs[2],ad.inputs[2]);r=N('ShaderNodeValToRGB');mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=-6;mr.inputs[2].default_value=14;K(ad.outputs[0],mr.inputs[0]);K(mr.outputs[0],r.inputs[0]);e=r.color_ramp.elements;e[0].position=.38;e[0].color=(.34,.27,.17,1);e[1].position=.60;e[1].color=(.06,.085,.022,1);q=e.new(.44);q.color=(.70,.57,.38,1);q=e.new(.54);q.color=(.66,.53,.34,1);K(r.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.95;mesh('land',v,F,m)
# ---------- sea: pale over the sand, deep outside the reef, foam where it breaks
m,t,b,N,K=nm('sea');a=N('ShaderNodeVertexColor');a.layer_name='d';sp=N('ShaderNodeSeparateColor');K(a.outputs[0],sp.inputs[0]);r=N('ShaderNodeValToRGB');K(sp.outputs[0],r.inputs[0]);e=r.color_ramp.elements;e[0].color=(.42,.52,.40,1);e[1].color=(.006,.045,.085,1);e[1].position=.8
for p_,c_ in((.05,(.20,.50,.43,1)),(.16,(.055,.33,.33,1)),(.4,(.015,.15,.21,1))):q=e.new(p_);q.color=c_
no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=.22;no.inputs['Detail'].default_value=9;g=N('ShaderNodeNewGeometry');K(g.outputs['Position'],no.inputs[0]);bu=N('ShaderNodeBump');bu.inputs['Distance'].default_value=.55;bu.inputs['Strength'].default_value=.6;K(no.outputs[0],bu.inputs['Height']);K(bu.outputs[0],b.inputs['Normal']);b.inputs['Roughness'].default_value=.12
fo=N('ShaderNodeTexNoise');fo.inputs['Scale'].default_value=.45;fo.inputs['Detail'].default_value=12;K(g.outputs['Position'],fo.inputs[0]);mu=N('ShaderNodeMath');mu.operation='MULTIPLY';K(sp.outputs[1],mu.inputs[0]);K(fo.outputs[0],mu.inputs[1]);mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=.28;mr.inputs[2].default_value=.42;K(mu.outputs[0],mr.inputs[0]);x=N('ShaderNodeMix');x.data_type='RGBA';K(mr.outputs[0],x.inputs[0]);K(r.outputs[0],x.inputs[6]);x.inputs[7].default_value=(.9,.93,.92,1);K(x.outputs[2],b.inputs['Base Color']);K(mr.outputs[0],b.inputs['Roughness'])
v2=v.copy();v2[:,2]=0;sea=mesh('sea',v2,F,m);dep=np.clip(-Z,0,14).ravel();fm=np.exp(-((dep-.12)/.35)**2)+.85*np.exp(-((dep-1.5-.4*np.sin(X.ravel()*.05))/.22)**2)+.5*np.exp(-((dep-2.9)/.2)**2);c=np.stack([dep/14,np.clip(fm,0,1),dep*0,dep*0+1],1);at=sea.data.color_attributes.new('d','FLOAT_COLOR','POINT');at.data.foreach_set('color',c.ravel());far=mesh('farsea',np.array([[-9000,700,-.3],[9000,700,-.3],[9000,14000,-.3],[-9000,14000,-.3]]),np.array([[0,1,2,3]]),bpy.data.materials.new('fs'));fmm=far.data.materials[0];fmm.use_nodes=True;fb=fmm.node_tree.nodes['Principled BSDF'];fb.inputs['Base Color'].default_value=(.006,.045,.085,1);fb.inputs['Roughness'].default_value=.25
# ---------- limestone: the cliff scan wrapped round into towers, and stacked for the west wall
def tone(ob,g_):
    mm=ob.data.materials[0].copy();tt=mm.node_tree;bb=[n for n in tt.nodes if n.type=='BSDF_PRINCIPLED'][0];J.gradeRGB((.012,.006,.002),g_,1.15,1.05)(tt,bb.inputs['Base Color'].links[0].from_socket,bb.inputs['Base Color']);return mm
C4=T['coastal_cliff_04'][0];C1=T['coastal_cliff_01'][0];cm=tone(C4,(2.1,1.62,1.2))
TX='/tmp/claude-0/s/546480911465/scratchpad/be/'
import glob
def rockmat():
    m,t,b,N,K=nm('karst');fs=sorted(glob.glob(TX+'**/rock_pitted_mossy*',recursive=True)+glob.glob(TX+'**/rock_pitted_mossy/**/*.jpg',recursive=True));fs=[f for f in fs if f.endswith(('.jpg','.png','.exr'))];print('rocktex',fs);g=N('ShaderNodeNewGeometry');sx=N('ShaderNodeSeparateXYZ');K(g.outputs['Position'],sx.inputs[0]);nx_=N('ShaderNodeSeparateXYZ');K(g.outputs['Normal'],nx_.inputs[0])
    dif=[f for f in fs if 'diffuse' in f.lower()];cs=[]
    for sc_ in(.16,.045):
        im=N('ShaderNodeTexImage');im.image=bpy.data.images.load(dif[0]);im.projection='BOX';im.projection_blend=.35;mp=N('ShaderNodeMapping');mp.inputs['Scale'].default_value=(sc_,sc_,sc_*.62);K(g.outputs['Position'],mp.inputs[0]);K(mp.outputs[0],im.inputs[0]);cs.append(im)
    mx=N('ShaderNodeMix');mx.data_type='RGBA';mx.inputs[0].default_value=.5;K(cs[0].outputs[0],mx.inputs[6]);K(cs[1].outputs[0],mx.inputs[7])
    bw=N('ShaderNodeRGBToBW');K(mx.outputs[2],bw.inputs[0])
    # warm and grey beds, dark vertical water stains
    st=N('ShaderNodeTexNoise');st.inputs['Detail'].default_value=6;st.inputs['Scale'].default_value=1;mp=N('ShaderNodeMapping');mp.inputs['Scale'].default_value=(.32,.32,.018);K(g.outputs['Position'],mp.inputs[0]);K(mp.outputs[0],st.inputs[0]);r=N('ShaderNodeValToRGB');K(st.outputs[0],r.inputs[0]);e=r.color_ramp.elements;e[0].position=.33;e[0].color=(.030,.028,.024,1);e[1].position=.70;e[1].color=(.40,.185,.085,1);q=e.new(.45);q.color=(.13,.095,.07,1);q=e.new(.56);q.color=(.30,.19,.115,1)
    mu=N('ShaderNodeVectorMath');mu.operation='MULTIPLY';K(r.outputs[0],mu.inputs[0]);mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=.02;mr.inputs[2].default_value=.30;mr.inputs[3].default_value=.35;mr.inputs[4].default_value=1.7;mr.clamp=False;K(bw.outputs[0],mr.inputs[0]);K(mr.outputs[0],mu.inputs[1])
    # moss and scrub wherever it is flat enough
    no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=.35;no.inputs['Detail'].default_value=9;K(g.outputs['Position'],no.inputs[0]);ad=N('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=1.0;K(no.outputs[0],ad.inputs[0]);K(nx_.outputs[2],ad.inputs[2]);mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=.60;mr.inputs[2].default_value=.80;K(ad.outputs[0],mr.inputs[0]);x=N('ShaderNodeMix');x.data_type='RGBA';K(mr.outputs[0],x.inputs[0]);K(mu.outputs[0],x.inputs[6]);x.inputs[7].default_value=(.10,.12,.025,1);K(x.outputs[2],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.93
    bu=N('ShaderNodeBump');bu.inputs['Distance'].default_value=.8;bu.inputs['Strength'].default_value=.8;K(bw.outputs[0],bu.inputs['Height']);K(bu.outputs[0],b.inputs['Normal']);return m
KM=rockmat()
def n3(p,f,o,seed): # quick 3-D value noise
    g_=np.random.default_rng(seed).random((32,32,32));a=0;am=1;tt=0
    for k in range(o):
        q=p*f+17.3*k+seed;i=np.floor(q).astype(int);w_=q-i;w_=w_*w_*(3-2*w_);r_=0
        for dx in(0,1):
            for dy in(0,1):
                for dz in(0,1):r_=r_+g_[(i[...,0]+dx)%32,(i[...,1]+dy)%32,(i[...,2]+dz)%32]*(w_[...,0] if dx else 1-w_[...,0])*(w_[...,1] if dy else 1-w_[...,1])*(w_[...,2] if dz else 1-w_[...,2])
        a=a+am*(r_-.5);tt+=am;am*=.5;f=f*2.03
    return a/tt*2
def tower(x,y,H_,w,na=420,nh=380):
    sd_=int(abs(x)*7+y)%997;R0=12*w;th=np.linspace(0,2*math.pi,na,endpoint=False);u=np.linspace(0,1,nh);TH,U_=np.meshgrid(th,u);z=-8+(H_+8)*U_;c_,s_=np.cos(TH),np.sin(TH);p=np.stack([c_*R0+x,s_*R0+y,z],-1)
    prof=(1.18-.42*U_-.10*np.sin(U_*5.2+sd_))*np.sqrt(np.clip(1-np.clip((U_-.86)/.14,0,1)**2.4,0,1))
    big=n3(p*np.array([1,1,.45]),.045,3,sd_);flute=1-np.abs(n3(p*np.array([1,1,.12]),.16,3,sd_+1));beds=n3(p*np.array([.25,.25,1]),.20,3,sd_+2);bed=np.round(beds*3+U_*0)/3;fine=n3(p,.55,4,sd_+3)
    r_=R0*prof*(1+.34*big)-R0*.17*flute+R0*.085*(bed+beds*.4)+.8*fine*np.clip(prof*3,0,1);r_=np.maximum(r_,.02);lean=np.array([math.sin(sd_),math.cos(sd_*1.7)])*R0*.35
    V_=np.stack([x+c_*r_+lean[0]*U_**1.5,y+s_*r_+lean[1]*U_**1.5,z+.6*fine*(U_>.9)],-1);I_=np.arange(na*nh).reshape(nh,na);J_=np.roll(I_,-1,1);F_=np.stack([I_[:-1],J_[:-1],J_[1:],I_[1:]],-1).reshape(-1,4);mesh('tower',V_.reshape(-1,3),F_,KM)
    # trees on the crown and on every ledge the noise left
    dr=(r_[4:]-r_[:-4])/(z[4:]-z[:-4]);A_=np.argwhere(dr<-1.0);n_=int(70*w+H_*.5)
    for k in range(n_):
        if k<26*w or not len(A_):i,j=int(nh*R.uniform(.88,.985)),R.randrange(na);t_=R.random()**.5;q=V_[i,j]*t_+V_[-1].mean(0)*(1-t_);q[2]=V_[i,j][2]*t_+V_[-1].mean(0)[2]*(1-t_)-.3
        else:i,j=A_[R.randrange(len(A_))];q=V_[i,j]
        grow(R.choice(('island_tree_01','island_tree_02','island_tree_03')),*q,R.uniform(.7,2.0) if k>=26*w else R.uniform(1.3,2.5),.3)
def grow(k,x,y,z,s,tilt=.08):
    for o in T[k]:put(o,(x,y,z),s,(R.uniform(-tilt,tilt),R.uniform(-tilt,tilt),R.random()*6.28))
def wall(x0,y0,x1,y1,H_,seed,nu=900,nv=420):
    L_=math.hypot(x1-x0,y1-y0);t_=np.array([(x1-x0)/L_,(y1-y0)/L_]);n_=np.array([t_[1],-t_[0]]);U_,V2=np.meshgrid(np.linspace(0,1,nu),np.linspace(0,1.45,nv));zz=np.minimum(V2,1);bk=np.maximum(V2-1,0)*160;ed=H_*(1+.22*nz(U_*L_,U_*0,.02,4,seed))*ss(0,.10,U_)**.5*ss(1,.86,U_)**.5
    p=np.stack([U_*L_,V2*0+seed*3.,zz*H_],-1);o_=15*n3(p*np.array([1,1,.35]),.028,3,seed)+7*(np.abs(n3(p*np.array([1,1,.1]),.11,3,seed+1)))-3+3.2*np.round(n3(p*np.array([.2,.2,1]),.13,3,seed+2)*3)/3+1.3*n3(p,.4,4,seed+3)-zz*12;o_=o_-bk;Z_=-6+ed*zz+bk*.10+(V2>1)*3*nz(U_*L_,bk,.05,3,seed+5)
    Q=np.stack([x0+t_[0]*U_*L_+n_[0]*o_,y0+t_[1]*U_*L_+n_[1]*o_,Z_],-1);I_=np.arange(nu*nv).reshape(nv,nu);F_=np.stack([I_[:-1,:-1],I_[:-1,1:],I_[1:,1:],I_[1:,:-1]],-1).reshape(-1,4);mesh('wall',Q.reshape(-1,3),F_,KM)
    for k in range(520):
        i=R.randrange(int(nv*.69),nv-4);j=R.randrange(int(nu*.03),int(nu*.97));grow(R.choice(('island_tree_01','island_tree_02','island_tree_03')),*(Q[i,j]-[0,0,.3]),R.uniform(1.5,3.0),.12)
    g_=np.diff(o_,axis=0)[:int(nv*.68)];A_=np.argwhere(g_<-.75)
    for k in range(min(260,len(A_))):i,j=A_[R.randrange(len(A_))];grow(R.choice(('island_tree_02','island_tree_03')),*Q[i+1,j],R.uniform(.8,1.8),.3)
    return Q
WQ=wall(-215,60,-118,420,92,3)
for a in((-92,470,104,1.75),(-58,520,70,1.3),(-20,700,58,1.7),(150,430,128,1.9),(186,455,84,1.7),(262,480,104,1.9),(112,690,80,1.8),(-190,640,128,2.6),(330,700,150,3.0),(52,980,104,3.2),(-330,900,160,4.2),(210,1050,140,4.0)):tower(*a)
# waterfall down the west wall
i0=int(WQ.shape[0]*.689);j0=int(WQ.shape[1]*float(A.get('wf',.60)));vv=[];ff=[];nw=26;nr=150
for k in range(nr):
    i=int(i0*(1-k/(nr-1)));q=WQ[i,j0-8:j0+9].mean(0);out=WQ[:i0+1,j0-8:j0+9,0].max()
    for c_ in range(nw):e_=(c_/(nw-1)-.5);wd=4.0+5.5*(k/nr)+1.2*math.sin(k*.13);vv.append((max(q[0]+1.6,WQ[i:i0+1,j0-9:j0+10,0].max()+.7)+.5*math.sin(c_*1.3+k*.05),q[1]+e_*wd,q[2]))
for k in range(nr-1):
    for c_ in range(nw-1):q=k*nw+c_;ff.append((q,q+1,q+nw+1,q+nw))
m,t,b,N,K=nm('fall');g=N('ShaderNodeNewGeometry');mp=N('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1.1,1.1,.045);K(g.outputs['Position'],mp.inputs[0]);no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=1.3;no.inputs['Detail'].default_value=8;K(mp.outputs[0],no.inputs[0]);mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=.36;mr.inputs[2].default_value=.56;mr.inputs[3].default_value=.15;K(no.outputs[0],mr.inputs[0]);K(mr.outputs[0],b.inputs['Alpha']);b.inputs['Base Color'].default_value=(.92,.95,.97,1);b.inputs['Roughness'].default_value=.6;b.inputs['Emission Color'].default_value=(.8,.9,1,1);b.inputs['Emission Strength'].default_value=.12;mesh('fall',np.array(vv),np.array(ff),m)
# ---------- forest
TR=('island_tree_01','island_tree_02','island_tree_03','jacaranda_tree');cnt=0;pl=[]
for i in range(26000):
    y=26+R.random()**1.35*420;x=(R.random()*2-1)*(60+y*.95);h=float(H(x,y))
    if h<3.1 or (x*x+(y)**2)<24**2:continue
    sp=4.6+y*.013
    if any(abs(x-a)<sp and abs(y-b_)<sp for a,b_ in pl[-900:]):continue
    pl.append((x,y));k=R.choices(TR,(5,4,4,.55))[0];s=R.uniform(1.9,3.4) if k!='jacaranda_tree' else R.uniform(.62,1.0);grow(k,x,y,h-.4,s);cnt+=1
    if cnt>2300:break
print('trees',cnt)
for i in range(1500):
    x=R.uniform(-150,190);y=R.uniform(70,300);h=float(H(x,y))
    if 1.0<h<4.4 and R.random()<.5:
        p=R.choice(PM[:3]);s=R.uniform(.95,1.45);ro=R.random()*6.28
        for o in p:put(o,(x,y,h-.2),s,(0,0,ro))
# ---------- the ship, broken on the reef
def glb(f):
    pre=set(S.objects);bpy.ops.import_scene.gltf(filepath=f);n=[o for o in S.objects if o not in pre];bpy.context.view_layer.update();ms=[o for o in n if o.type=='MESH'];bb=[o.matrix_world@Vector(c_) for o in ms for c_ in o.bound_box];lo=[min(p[i] for p in bb) for i in range(3)];hi=[max(p[i] for p in bb) for i in range(3)];e=bpy.data.objects.new('ROOT',None);S.collection.objects.link(e)
    for o in n:
        if o.parent is None:o.parent=e
    print(os.path.basename(f),[round(x,1) for x in lo],[round(x,1) for x in hi]);return e
GA='/home/user/event-photo/castaway/assets/glb/'
pre=set(S.objects);bpy.ops.import_scene.gltf(filepath=GA+'liner.glb');SH=[o for o in S.objects if o not in pre];bpy.context.view_layer.update();SM=[o for o in SH if o.type=='MESH']
def paint(n,base,win=0,hull=0,rust=1.):
    m,t,b,N,K=nm('ship_'+n);co=N('ShaderNodeTexCoord');sx=N('ShaderNodeSeparateXYZ');K(co.outputs['Object'],sx.inputs[0])
    def M(op,a,b_=0.,c_=0.):
        q=N('ShaderNodeMath');q.operation=op
        for k,v_ in enumerate((a,b_,c_)):
            if hasattr(v_,'links'):K(v_,q.inputs[k])
            else:q.inputs[k].default_value=v_
        return q.outputs[0]
    def mixc(f,a,b_):
        x=N('ShaderNodeMix');x.data_type='RGBA'
        if hasattr(f,'links'):K(f,x.inputs[0])
        else:x.inputs[0].default_value=f
        for k,v_ in((6,a),(7,b_)):
            if hasattr(v_,'links'):K(v_,x.inputs[k])
            else:x.inputs[k].default_value=(*v_,1)
        return x.outputs[2]
    Zs=sx.outputs[2];c=mixc(0.,base,base)
    if hull:c=mixc(M('LESS_THAN',Zs,4.2),c,(.012,.035,.075));c=mixc(M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',Zs,4.5)),.35),c,(.55,.13,.03));c=mixc(M('LESS_THAN',Zs,-2.6),c,(.20,.035,.02))
    if win:
        g=N('ShaderNodeNewGeometry');vt=N('ShaderNodeVectorTransform');vt.vector_type='NORMAL';vt.convert_from='WORLD';vt.convert_to='OBJECT';K(g.outputs['Normal'],vt.inputs[0]);n3_=N('ShaderNodeSeparateXYZ');K(vt.outputs[0],n3_.inputs[0]);side=M('LESS_THAN',M('ABSOLUTE',n3_.outputs[2]),.5)
        up=M('MULTIPLY',M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',M('FRACT',M('DIVIDE',M('ADD',Zs,30.),2.9)),.5)),.27),M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',M('FRACT',M('DIVIDE',M('ADD',sx.outputs[0],300.),2.7)),.5)),.36));f=M('MULTIPLY',M('MULTIPLY',up,side),M('GREATER_THAN',Zs,5.2));c=mixc(f,c,(.012,.018,.024));wf=f
        lo_=M('MULTIPLY',M('MULTIPLY',M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',Zs,2.0)),.42),M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',M('FRACT',M('DIVIDE',M('ADD',sx.outputs[0],300.),3.4)),.5)),.13)),side);c=mixc(lo_,c,(.5,.45,.3))
    mp=N('ShaderNodeMapping');mp.inputs['Scale'].default_value=(.55,.55,.07);K(co.outputs['Object'],mp.inputs[0]);no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=1;no.inputs['Detail'].default_value=9;no.inputs['Roughness'].default_value=.65;K(mp.outputs[0],no.inputs[0]);mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=.50;mr.inputs[2].default_value=.66;mr.inputs[4].default_value=.92*rust;K(no.outputs[0],mr.inputs[0]);rc=N('ShaderNodeValToRGB');n2=N('ShaderNodeTexNoise');n2.inputs['Scale'].default_value=.9;n2.inputs['Detail'].default_value=8;K(co.outputs['Object'],n2.inputs[0]);K(n2.outputs[0],rc.inputs[0]);rc.color_ramp.elements[0].color=(.045,.018,.008,1);rc.color_ramp.elements[1].color=(.36,.12,.03,1);rc.color_ramp.elements[0].position=.35;rc.color_ramp.elements[1].position=.65;c=mixc(mr.outputs[0],c,rc.outputs[0]);K(c,b.inputs['Base Color']);b.inputs['Roughness'].default_value=.6;return m
PT={'white':paint('white',(.62,.60,.54),1,1),'dark':paint('dark',(.02,.022,.025),rust=.6),'deck':paint('deck',(.26,.17,.09),rust=.5),'boat':paint('boat',(.70,.20,.03),rust=.5),'pool':paint('pool',(.03,.10,.09),rust=.4)}
import bmesh
cut=float(A.get('cut',18));SR=[]
for half in(0,1):
    e=bpy.data.objects.new('HALF%d'%half,None);S.collection.objects.link(e);SR.append(e)
    for o in SM:
        me=o.data.copy();me.transform(o.matrix_world);bm=bmesh.new();bm.from_mesh(me);co_=Vector((cut,0,0));no_=Vector((1,0,.22)).normalized();bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=co_,plane_no=no_,clear_outer=not half,clear_inner=bool(half));bm.to_mesh(me);bm.free()
        for v_ in me.vertices: # torn edge
            d_=(v_.co-co_).dot(no_)
            if abs(d_)<.01:v_.co.x+=(3.0*mn0.noise(v_.co*.23)+1.6*mn0.noise(v_.co*.9))
        me.materials.clear();me.materials.append(PT[o.name.split('.')[0]]);q=bpy.data.objects.new('ship_'+o.name,me);S.collection.objects.link(q);q.parent=e
for o in SH:o.hide_render=True
q=.60;sx_,sy_,yaw=float(A.get('sx',-24)),float(A.get('sy',246)),float(A.get('ship',28));ya=math.radians(yaw)
SR[0].scale=SR[1].scale=(q,)*3;SR[0].rotation_euler=(math.radians(11),math.radians(-5),ya);SR[0].location=(sx_,sy_,3.6)
SR[1].rotation_euler=(math.radians(-17),math.radians(12),ya+math.radians(-19));SR[1].location=(sx_+math.cos(ya)*9,sy_+math.sin(ya)*9+3,9.)
# ---------- ledge, moss, ferns, and Jack
O,rig=J.load('idle',.45);em=J.dress(O,rig);LZ=float(A.get('lz',62))
ob=put(crag,(0,0,0),1);cb=[Vector(c_) for c_ in crag.bound_box];lo=Vector([min(p[i] for p in cb) for i in range(3)]);hi=Vector([max(p[i] for p in cb) for i in range(3)]);sc=1.55;print('crag',lo,hi)
ob.scale=(sc,sc,sc);ob.rotation_euler=(0,0,math.radians(float(A.get('cr',200))));bpy.context.view_layer.update()
mt=tone(crag,(1.25,1.1,.9));t=mt.node_tree;N=t.nodes.new;K=t.links.new;b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0];g=N('ShaderNodeNewGeometry');sx=N('ShaderNodeSeparateXYZ');K(g.outputs['Normal'],sx.inputs[0]);no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=2.4;no.inputs['Detail'].default_value=9;K(g.outputs['Position'],no.inputs[0]);ad=N('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=1.7;K(no.outputs[0],ad.inputs[0]);K(sx.outputs[2],ad.inputs[2]);mr=N('ShaderNodeMapRange');mr.inputs[1].default_value=1.32;mr.inputs[2].default_value=1.62;K(ad.outputs[0],mr.inputs[0]);x=N('ShaderNodeMix');x.data_type='RGBA';l=b.inputs['Base Color'].links[0].from_socket;K(mr.outputs[0],x.inputs[0]);K(l,x.inputs[6]);n2=N('ShaderNodeTexNoise');n2.inputs['Scale'].default_value=60;K(g.outputs['Position'],n2.inputs[0]);cr=N('ShaderNodeValToRGB');cr.color_ramp.elements[0].color=(.035,.05,.008,1);cr.color_ramp.elements[1].color=(.24,.25,.035,1);K(n2.outputs[0],cr.inputs[0]);K(cr.outputs[0],x.inputs[7]);K(x.outputs[2],b.inputs['Base Color'])
crag.data.materials.clear();crag.data.materials.append(mt)
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();inv=ob.matrix_world.inverted()
def top(x,y):
    ok,p,n,_=ob.ray_cast(inv@Vector((x,y,50)),(inv.to_3x3()@Vector((0,0,-1))).normalized());return (ob.matrix_world@p,(ob.matrix_world.to_3x3()@n).normalized()) if ok else None
best=None
for i in range(-26,27):
    for j in range(-26,27):
        x,y=i*.1,j*.1;q=[top(x+a,y+c_) for a,c_ in((0,0),(.18,0),(-.18,0),(0,.16),(0,-.16))]
        if all(q):
            z=[p[0].z for p in q];sc_=z[0]*1.0-4.0*(max(z)-min(z))+.12*y
            if best is None or sc_>best[0]:best=(sc_,x,y,min(z)*.5+z[0]*.5)
_,jx,jy,jz=best;print('stand',best);off=Vector((float(A.get('jx',.25)),0,LZ))-Vector((jx,jy,jz));ob.location=off;bpy.context.view_layer.update()
em.location=(float(A.get('jx',.25)),0,LZ+.015);em.rotation_euler=(0,0,math.radians(180+float(A.get('jr',-14))))
# moss as real tufts
mm,t,b,N,K=nm('moss');oi=N('ShaderNodeObjectInfo');cr=N('ShaderNodeValToRGB');cr.color_ramp.elements[0].color=(.05,.075,.010,1);cr.color_ramp.elements[1].color=(.36,.34,.05,1);K(oi.outputs['Random'],cr.inputs[0]);K(cr.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.8;b.inputs['Subsurface Weight'].default_value=.15;tf=[]
for q in range(5):
    vv=[];ff=[]
    for i in range(80):
        a=R.random()*6.28;d=R.random()**.6*.05;h=R.uniform(.012,.034);bx,by=math.cos(a)*d,math.sin(a)*d;w=.0022;c_=R.random()*6.28;l=R.uniform(.2,.9)*h;k=len(vv);vv+=[(bx-w*math.cos(c_),by-w*math.sin(c_),-.006),(bx+w*math.cos(c_),by+w*math.sin(c_),-.006),(bx+math.cos(a)*l,by+math.sin(a)*l,h)];ff.append((k,k+1,k+2))
    o=mesh('tuft',np.array(vv),np.array(ff),mm);o.hide_render=True;tf.append(o)
from mathutils.bvhtree import BVHTree
from mathutils import noise as mn
_me=ob.data;_bv=BVHTree.FromPolygons([ob.matrix_world@v_.co for v_ in _me.vertices],[tuple(p_.vertices) for p_ in _me.polygons])
def top2(x,y):
    p,n,_,_=_bv.ray_cast(Vector((x,y,99)),Vector((0,0,-1)));return (p,n if n.z>0 else -n) if p else None
tv=[(np.array([v_.co[:] for v_ in o.data.vertices]),np.array([p_.vertices[:] for p_ in o.data.polygons])) for o in tf];MV=[];MF=[];MC=[];mc=0;base=0
for i in range(42000):
    x,y=R.uniform(-3.6,3.6),R.uniform(-3.4,3.4);q=top2(x,y)
    if not q or q[1].z<.25:continue
    p,n=q
    if mn.noise(p*1.1)+.5*mn.noise(p*3.1)+.35*(n.z-.6)<-.22:continue
    M=np.array((n.to_track_quat('Z','Y')@Euler((0,0,R.random()*6.28)).to_quaternion()).to_matrix())*R.uniform(.9,2.1);vv,ff=tv[i%5];MV.append(vv@M.T+np.array(p));MF.append(ff+base);base+=len(vv);MC.append(np.full(len(vv),R.random()));mc+=1
mo=mesh('mossall',np.concatenate(MV),np.concatenate(MF),mm);c_=np.concatenate(MC);at=mo.data.color_attributes.new('r','FLOAT_COLOR','POINT');at.data.foreach_set('color',np.stack([c_,c_,c_,c_*0+1],1).ravel())
t=mm.node_tree;vc=t.nodes.new('ShaderNodeVertexColor');vc.layer_name='r';rp=[n_ for n_ in t.nodes if n_.type=='VALTORGB'][0];t.links.new(vc.outputs[0],rp.inputs[0])
print('moss',mc,flush=True)
for i in range(46):
    a=R.random()*6.28;d=R.uniform(1.2,3.1);x,y=math.cos(a)*d,math.sin(a)*d;q=top2(x,y)
    if q and (abs(x)>.9) :put(R.choice(T['fern_02']),q[0]-q[1]*.02,R.uniform(.7,1.35),(R.uniform(-.2,.2),R.uniform(-.2,.2),R.random()*6.28))
for i in range(60): # ferns and leaves break the front edge of the ledge
    a=-math.pi/2+R.uniform(-1.25,1.25);d=R.uniform(1.6,3.3);q=top2(math.cos(a)*d+off.x*0,math.sin(a)*d)
    if q:put(R.choice(T['fern_02']+T['fern_02']+T['shrub_02'][3:]),q[0],R.uniform(.55,1.0),(R.uniform(-.3,.3),R.uniform(-.3,.3),R.random()*6.28))
# framing: a leaning tree over the right shoulder, palm fronds low on the left
fr=[(T['island_tree_02'],(4.4,2.4,LZ-3.6),2.05,(-.05,-.28,2.2))]
for L_,p,s,ro in fr:
    for o in L_:put(o,p,s,ro)
for o in PM[3]:put(o,(-3.7,.2,LZ-2.7),1.05,(.0,.12,1.0))
for i in range(14):o=R.choice(T['shrub_02']);put(o,(R.choice((-1,1))*R.uniform(2.6,5),R.uniform(-1,2.6),LZ-2.4+R.uniform(-.5,.2)),R.uniform(.8,1.3),(0,0,R.random()*6.28))
# ---------- light
az,el=math.radians(float(A.get('az',-58))),math.radians(float(A.get('el',19)));sd=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)))
l=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN'));S.collection.objects.link(l);l.data.energy=float(A.get('se',10));l.data.color=(1,.73,.44);l.data.angle=.012;l.rotation_euler=sd.to_track_quat('Z','Y').to_euler()
im=bpy.data.images.load(W+A.get('hdr','kloofendal_48d_partly_cloudy_puresky')+'.hdr');px=np.empty(im.size[0]*im.size[1]*4,'f');im.pixels.foreach_get(px);p=px.reshape(im.size[1],im.size[0],4);lm=p[...,:3].sum(-1);iy,ix=np.unravel_index(lm[::4,::4].argmax(),lm[::4,::4].shape);mp_u=ix*4/im.size[0];print('hdr sun u',ix*4/im.size[0],'el',(iy*4/im.size[1]-.5)*180,'median',np.median(lm));np.minimum(p[...,:3],6,out=p[...,:3]);im.pixels.foreach_set(px)
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;t=w.node_tree;e=t.nodes.new('ShaderNodeTexEnvironment');e.image=im;mp=t.nodes.new('ShaderNodeMapping');tc=t.nodes.new('ShaderNodeTexCoord');t.links.new(tc.outputs['Generated'],mp.inputs[0]);t.links.new(mp.outputs[0],e.inputs[0]);t.links.new(e.outputs[0],t.nodes['Background'].inputs[0]);t.nodes['Background'].inputs[1].default_value=float(A.get('sky',.85));mp.inputs['Rotation'].default_value=(0,0,math.radians(float(A.get('hr',0))+math.degrees(math.pi*2*(mp_u-.5)*-1+math.pi/2-0-(math.pi/2-az))*0))
c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(c);S.camera=c;c.data.lens=float(A.get('lens',30));c.data.clip_end=20000;c.location=(-.35,-5.6,LZ+1.75);c.rotation_euler=(Vector((.55,60,LZ-float(A.get('dn',12))))-c.location).to_track_quat('-Z','Y').to_euler()
if A.get('cam')=='2':
    import json;c.data.lens=50;c.location=(-.55,-2.35,LZ+1.62);tg=Vector((.10,0,LZ+1.44));c.rotation_euler=(tg-c.location).to_track_quat('-Z','Y').to_euler();c.data.dof.use_dof=True;c.data.dof.focus_distance=(tg-c.location).length;c.data.dof.aperture_fstop=16
if A.get('cam')=='3':
    c.data.lens=75;c.location=(-.6,-2.4,LZ+1.75);tg=Vector((.25,0,LZ+1.5));c.rotation_euler=(tg-c.location).to_track_quat('-Z','Y').to_euler()
S.render.engine='CYCLES';cy=S.cycles;cy.samples=SPP;cy.use_denoising=True;cy.max_bounces=6;cy.transparent_max_bounces=24;cy.sample_clamp_indirect=4;S.render.use_persistent_data=False;S.render.resolution_x=RX;S.render.resolution_y=RX*9//16;vl=S.view_layers[0];vl.use_pass_position=True;vl.use_pass_z=True
S.view_settings.view_transform='Raw' if 0 else S.view_settings.view_transform;ims=S.render.image_settings
try:ims.media_type='MULTI_LAYER_IMAGE'
except Exception as ex:print(ex)
ims.file_format='OPEN_EXR_MULTILAYER';ims.color_depth='32';S.render.filepath=W+OUT+'.exr';print('sun',sd,flush=True)
if 'save' in A:bpy.ops.wm.save_as_mainfile(filepath=W+'scene.blend')
print('built',time.time()-T0,flush=True);bpy.ops.render.render(write_still=True);print('done',time.time()-T0,flush=True)
