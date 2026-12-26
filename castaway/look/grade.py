import OpenEXR,numpy as np,cv2,sys
A=dict(a.split('=') for a in sys.argv if '=' in a);f=OpenEXR.File(A.get('i','p1')+'.exr');C={}
for p in f.parts:
    for k,c in p.channels.items():C[(p.name() or '')+'.'+k]=c.pixels
if 'ls' in A:print([(k,v.shape) for k,v in C.items()])
def pick(n,w):
    for k,v in C.items():
        if n in k and v.ndim==3 and v.shape[2]>=w:return v[...,:w]
    ks=[k for k in C if n in k];g=lambda s:[C[k] for k in ks if k.split('.')[-1] in s][0]
    return np.stack([g(s) for s in (('R','X'),('G','Y'),('B','Z'))[:w]],-1)
I=pick('Combined',3).astype('f').copy();P=pick('Position',3).astype('f');H,W=I.shape[:2]
LZ=float(A.get('lz',62));cam=np.array([-.35,-5.6,LZ+1.75]);_c=A.get('cam');TG=None
if _c=='2':cam,TG,A['lens']=np.array([-.55,-2.35,LZ+1.62]),np.array([.10,0,LZ+1.44]),'50'
if _c=='3':cam,TG,A['lens']=np.array([-.6,-2.4,LZ+1.75]),np.array([.25,0,LZ+1.5]),'75'
d=P-cam;D=np.linalg.norm(d,axis=-1);sky=(np.abs(P).sum(-1)==0)|(D>8000);D[sky]=6000
_a,_e=np.radians(float(A.get('az',-58))),np.radians(float(A.get('el',19)));sun=np.array([np.sin(_a)*np.cos(_e),np.cos(_a)*np.cos(_e),np.sin(_e)]);v=d/np.maximum(D,1e-3)[...,None]
if 1: # view rays for sky pixels
    lens=float(A.get('lens',30));t=(TG if TG is not None else np.array([.55,60,LZ-float(A.get('dn',12))]))-cam;t/=np.linalg.norm(t);r=np.cross(t,[0,0,1]);r/=np.linalg.norm(r);u=np.cross(r,t);xx,yy=np.meshgrid((np.arange(W)+.5)/W-.5,.5-(np.arange(H)+.5)/H);v2=t+r*xx[...,None]*36/lens+u*yy[...,None]*36/lens*H/W;v2/=np.linalg.norm(v2,axis=-1,keepdims=True);v[sky]=v2[sky]
mu=np.clip((v*sun).sum(-1),0,1)
# mist: thick in the valley, thin at height
z0=cam[2];dz=v[...,2];b=1/float(A.get('hs',17));k=float(A.get('fog',.0019));dd=np.where(np.abs(dz)<1e-4,1e-4,dz);D2=np.minimum(D,1400);od=k*np.exp(-b*z0)*2.2*(1-np.exp(np.clip(-b*dd*D2,-20,20)))/(b*dd)+0.00034*np.minimum(D,2500)
T=np.exp(-od)[...,None];fc=np.array([.50,.60,.70])*float(A.get('fb',.62))+np.array([1.0,.62,.30])*(mu[...,None]**3*.85+mu[...,None]**28*.8)
sk=sky[...,None]*np.clip(dz*6,0,1)[...,None];T=T*(1-sk)+np.maximum(T,.80)*sk;O=I*T+fc*(1-T)
# bloom
m=O.max(-1,keepdims=True);br=O*np.clip((m-1.1)/(m+1e-3),0,1);bl=sum(cv2.GaussianBlur(br,(0,0),W*s)*w for s,w in((.004,.35),(.014,.25),(.05,.22)));O=O+bl+np.array([1,.7,.4])*(mu[...,None]**9)*.05
# filmic curve, colour split, vignette
O*=float(A.get('ev',1.22));O=np.maximum(O,0);x=O;y=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);y=np.clip(y,0,1)
l=y@np.array([.2126,.7152,.0722]);l=l[...,None];y=l+(y-l)*float(A.get('sat',1.18));y=y+(1-l)**3*np.array([-.010,.004,.020])+l**2*np.array([.02,.006,-.025]);y=np.clip(y,0,1)**(1/2.2)
y=y+.12*(y-.5)*(1-np.abs(2*y-1));rr=np.hypot(xx*1.0,yy*.9);y*=1-.55*np.clip(rr-.30,0,1)[...,None]
y=np.clip(y,0,1).astype('f')
if 'down' in A:y=cv2.resize(y,None,fx=float(A['down']),fy=float(A['down']),interpolation=cv2.INTER_AREA)
y=np.clip(y+.35*(y-cv2.GaussianBlur(y,(0,0),W/1500)),0,1);cv2.imwrite(A.get('o','p1')+'.png',(y[...,::-1]*255+.5).astype('u1'))
