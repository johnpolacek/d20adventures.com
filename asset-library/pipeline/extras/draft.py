"""Fills in most of a person.json from the paintings: rows, outlines, the arm, the neck, the legs and the feet.

py draft.py <refs> <person.json> <hints.json> <drawn.png>

Reads front, left, back and face from <refs>. person.json needs only "about" and "height" to begin with. What is hung,
worn, posed or cropped by hand is kept, and everything measured is written over, so put a value you want kept in "set".
<drawn.png> shows the measurements on the three pictures, and <drawn>-head.png the head close. Look at both.

hints.json says what a picture cannot. Rows are pixels of the front picture:
  {"sex": "m", "kind": "shirt" or "gown", "marks": [rows where a belt, a hem or a boot top runs], "waist": row, "hem": row,
   "set": {"arm.hand": 0.84}}
"waist" and "hem" are required, and each should be one of the marks. A mark is moved to the strongest level edge near it in all
three pictures, or give it as [front, left, back] to leave it alone. "set" puts any value in at the end. When a guess is
wrong, name it: "armEnd", "plain", "shoulder", "neckhalf", "throat", "top", "axis", "facebox", "seam" and the rest are read below.
"""
import sys, os, json, cv2, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,os.path.dirname(HERE)]
from cut import outline
from measure import runs
import face
R,f_,hints,drawn=sys.argv[1:5]; R=R.rstrip("/")+"/"
P0=json.load(open(f_)); M=json.load(open(hints))
H=P0["height"]; sex=M.get("sex","m"); gown=M.get("kind")=="gown"
img={v:cv2.imread(R+v+".png") for v in ("front","left","back")}
lab={v:cv2.cvtColor(i.astype(np.float32)/255,cv2.COLOR_BGR2LAB) for v,i in img.items()}
m={v:outline(i,M.get("patch",900)) for v,i in img.items()}
top={v:int(np.flatnonzero(a.any(1))[0]) for v,a in m.items()}; flo={v:int(np.flatnonzero(a.any(1))[-1]) for v,a in m.items()}
T,B=top["front"],flo["front"]; MM=H/(B-T); PX=1/MM
say=lambda *a: print(*a)
def span(v,y):
    x=np.flatnonzero(m[v][int(np.clip(round(y),0,m[v].shape[0]-1))]); return (int(x[0]),int(x[-1])) if len(x) else (0,0)
# ---- the face
def marks(v):
    a,b=span(v,T+0.07*(B-T)); c=(a+b)//2; s=M.get("facebox",300); x0,y0=max(0,c-s//2),max(0,top[v]-6)
    p=face.points(cv2.resize(img[v][y0:y0+s,x0:x0+s],(1254,1254),interpolation=cv2.INTER_CUBIC))
    return None if p is None else p*[s/1254,s/1254]+[x0,y0]
F,L=marks("front"),marks("left"); GIVEN=M.get("feats"); assert F is not None or GIVEN, "no face in front"
def feats(p):
    near=p[list(face.FACE_SURFACE)]
    return dict(eye=float(np.mean([p[e][:,1].mean() for e in face.EYES])),brow=float(np.mean([p[e][:,1].mean() for e in face.BROWS])),tip=float(p[face.NOSE_TIP][1]),lip=float(p[face.LIPS][:,1].mean()),chin=float(np.percentile(near[:,1],99.6)))
a,b=(GIVEN["front"],GIVEN["left"]) if GIVEN else (feats(F),(feats(L) if L is not None else None))
say("front",{k:round(v,1) for k,v in a.items()},"left",b and {k:round(v,1) for k,v in b.items()})
cxs=[]
for y in range(B-(B-T)//5,B-(B-T)//14,3):
    r=[q for q in runs(m["front"][y]) if q[1]-q[0]>16]
    if len(r)==2: cxs.append((r[0][1]+r[1][0])/2)
nose=GIVEN["x"] if GIVEN else float((F[face.EYES[0]][:,0].mean()+F[face.EYES[1]][:,0].mean())/2)
CX=M.get("cx",round((np.median(cxs)+nose)/2 if cxs else nose,1)); say("middle: legs",np.median(cxs) if cxs else None,"face",round(nose,1),"used",CX)
cb=[]
for y in range(B-(B-T)//5,B-(B-T)//14,3):
    r=[q for q in runs(m["back"][y]) if q[1]-q[0]>16]
    if len(r)==2: cb.append((r[0][1]+r[1][0])/2)
hb=[sum(span("back",y))/2 for y in range(top["back"]+20,top["back"]+110,4)]
CB=M.get("cb",round((np.median(cb)+np.median(hb))/2 if cb else np.median(hb),1)); say("back middle",CB,"legs",np.median(cb) if cb else None,"head",np.median(hb))
# ---- rows: a mark is put on the strongest level edge near it, in all three
def strip(v,y):
    x0,x1=span(v,y); 
    if v!="left":
        c=CX if v=="front" else CB; w=[q for q in runs(m[v][int(y)]) if q[0]<=c<=q[1]]; x0,x1=w[0] if w else (c-20,c+20)
    w=(x1-x0)*M.get("strip",0.28); c=(x0+x1)/2; return int(c-w),int(c+w)
def edge(v,y,reach):
    x0,x1=strip(v,min(max(y,0),flo[v]-2)); best=(0,y)
    a=lab[v][:,x0:x1+1]
    for r in range(int(y-reach),int(y+reach)+1):
        if r<4 or r>len(a)-5: continue
        g=np.median(np.linalg.norm((a[r+1:r+5].mean(0)-a[r-4:r].mean(0)),axis=-1))*(1-0.4*abs(r-y)/reach)
        best=max(best,(float(g),r))
    return best
sc={v:(flo[v]-top[v])/(B-T) for v in ("left","back")}
to={v:(lambda r,v=v: top[v]+(r-T)*sc[v]) for v in ("left","back")}
FR,LR,BR=[T],[top["left"]],[top["back"]]
for k in ("eye","tip","lip","chin"):
    FR.append(round(a[k])); LR.append(round(b[k]) if b else round(to["left"](a[k]))); BR.append(round(to["back"](a[k])))
for q in M.get("marks",[]):
    if isinstance(q,list): fr,lr,br=q; say("mark given",q)
    else:
        g,fr=edge("front",q,M.get("reach",9)); gl,lr=edge("left",to["left"](fr),16); gb,br=edge("back",to["back"](fr),16)
        say("mark",q,"-> front",fr,round(g,1),"left",lr,round(gl,1),"(level %d)"%to["left"](fr),"back",br,round(gb,1),"(level %d)"%to["back"](fr))
    FR.append(int(fr)); LR.append(int(lr)); BR.append(int(br))
FR.append(B); LR.append(flo["left"]); BR.append(flo["back"])
i=np.argsort(FR); FR,LR,BR=[[int(q[k]) for k in i] for q in (FR,LR,BR)]
for q in (LR,BR): assert all(np.diff(q)>0), ("rows out of order",FR,q)
toL=lambda r: float(np.interp(r,FR,LR)); frL=lambda r: float(np.interp(r,LR,FR))
hem=M["hem"]; hem=min(FR,key=lambda r: abs(r-hem)); waist=min(FR,key=lambda r: abs(r-M["waist"]))
chin=a["chin"]; cl=b["chin"] if b else toL(chin)
# ---- the arm on the left of the front picture
gap={}
for y in range(int(M.get("from",chin+60)),int(T+0.62*(B-T))):
    r=[q for q in runs(m["front"][y]) if q[1]-q[0]>8]; body=[q for q in r if q[0]<=CX<=q[1]]
    if len(r)>=3 and body and r[0][1]<body[0][0]: gap[y]=(r[0][0],max(q[1] for q in r if q[1]<body[0][0]),body[0][0])
ys=sorted(gap)
best=[]; s0=[ys[0]]
for p,q in zip(ys,ys[1:]):
    if q-p>M.get("bridge",26): best=max(best,s0,key=len); s0=[]
    s0.append(q)
ys=max(best,s0,key=len); pit=ys[0]
med=np.array([gap[y][2] for y in ys],float); med=np.array([np.median(med[max(0,i-14):i+15]) for i in range(len(ys))])
for y,v in zip(ys,med): gap[y]=(gap[y][0],gap[y][1],int(max(v,gap[y][1]+2)))
for y in range(ys[0],ys[-1]):
    if y not in gap: gap[y]=gap[max(q for q in ys if q<y)]
ys=list(range(ys[0],ys[-1]+1))
arm=m["front"].copy(); 
for y in range(arm.shape[0]):
    arm[y,int((gap[y][1]+gap[y][2])/2) if y in gap else (0 if y<pit else int(CX)-1):]=False
low=max(ys); arm[low+1:]=False
nl_,lb_=cv2.connectedComponents(arm.astype(np.uint8)); k_=lb_[int(pit+30),int((gap[pit+30][0]+gap[pit+30][1])/2)]; arm=lb_==k_ if k_ else arm
yy,xx=np.nonzero(arm); pts=np.c_[xx,yy].astype(float)
c=np.array([[ (gap[y][0]+gap[y][1])/2,y] for y in ys if y<pit+0.6*(low-pit)])
d=np.polyfit(c[:,1],c[:,0],1); 
sk=[]  # along the arm: how wide it is
u=np.array([d[0],1.0]); u/=np.linalg.norm(u); o=np.array([np.polyval(d,pit),pit]); n_=np.array([-u[1],u[0]])
t=(pts-o)@u; w=(pts-o)@n_
end=np.percentile(t,99.95)
wide={k:(np.percentile(w[(t>=k-2)&(t<k+2)],1),np.percentile(w[(t>=k-2)&(t<k+2)],99)) for k in range(0,int(end)-3,4) if ((t>=k-2)&(t<k+2)).sum()>8}
hand=np.median(lab["front"][int(a["tip"])-6:int(a["tip"])+6,int(nose)-26:int(nose)+26].reshape(-1,3),0)
fl=177*PX*{"m":1.08,"f":0.86}[sex]*H/{"m":1800,"f":1680}[sex]
cand={k:v[1]-v[0] for k,v in wide.items() if end-fl*1.25<k<end-fl*0.72}
tw=min(cand,key=cand.get); cap=M.get("handmax",1.24 if sex=="m" else 1.0); tw=max(tw,end-177*PX*cap); wide.setdefault(tw,wide[min(wide,key=lambda k:abs(k-tw))]); wx=o+u*tw+n_*(sum(wide[tw])/2)
wrist=[int(round(v)) for v in wx]; hs=(end-tw)*MM/177
# where the skin starts, for the tone of the hand
tone=o+u*(tw+(end-tw)*0.30)+n_*np.mean(wide[min(wide,key=lambda k:abs(k-(tw+(end-tw)*0.3)))])
sh_y=M.get("shoulder",[0,round(T+(0.222 if sex=="m" else 0.217)*(B-T))])[1]
upper=o+u*((pit+40-pit)/u[1]); up=wide[min(wide,key=lambda k:abs(k-60))]; mid=o+u*60+n_*(sum(up)/2)
k=(np.array(wrist)-mid); k=k/k[1]; sx=mid+k*(sh_y-mid[1])
shoulder=M.get("shoulder",[int(round(sx[0])),sh_y])
say("armpit",[gap[pit][1],pit],"shoulder",shoulder,"wrist",wrist,"tip at",(o+u*end).round(),"hand scale",round(hs,2),"widths near",{int(k):round(v) for k,v in list(cand.items())[::3]})
g=[[int(round((gap[pit][1]+gap[pit][2])/2)),pit]]+[[int(round((gap[y][1]+gap[y][2])/2)),y] for y in range((pit//30+1)*30,low,30) if y-pit>12]
px,py=g[0]
roof=min(np.flatnonzero(m["front"][:,min(px+12,int(CX)-5)])[0],sh_y-20)
seam=M.get("seam",[[px-8,int(roof)+14],[px+4,int(roof)+40],[px+12,int((roof+pit)/2)],[px+10,pit-40]])
last=g[-1]
cut=[[0,200],[seam[0][0]-6,200],*seam,*g,[max(last[0]-14,5),low+6],[max(0,min(last[0]-20,150)),min(low+120,1000)],[0,min(low+120,1000)]]
CAPE=M.get("cape")  # {"hem":[[col,row],...] of the front picture, from its outer corner to where it meets the arm's inside, "mid": its row in the middle}
if CAPE:
    cc,cr=CAPE["hem"][0]; cut=[[0,cr-4],[cc,cr-4],[cc+6,cr+6],*CAPE["hem"][1:],*g,*cut[-3:]]
if low<T+0.55*(B-T): cut=[*cut[:-3],[last[0]-4,low+4],[last[0]-30,low+110],[0,low+110]]
# ---- the neck, the shoulders and the profile
halfw=lambda y: min(CX-span("front",y)[0],span("front",y)[1]-CX)
neck=M.get("neckhalf"); rows=range(int(a["lip"])+4,int(chin)+26)
if neck is None: neck=min(halfw(y) for y in rows)
edgeL=np.array([span("left",y) for y in range(flo["left"]+1)],float); edgeR=edgeL.copy()
from scipy.ndimage import median_filter
edgeL[int(cl)+60:,0]=median_filter(edgeL[int(cl)+60:,0],25); edgeL[int(cl)+60:,1]=median_filter(edgeL[int(cl)+60:,1],25)
nap=min(range(int(cl)-50,int(cl)+24),key=lambda y: edgeL[y,1]); nc=edgeL[nap,1]
back=next((y for y in range(nap,int(cl)+120) if edgeL[y,1]>nc+7),int(cl)+10)
cbk=frL(back); btop=M.get("top",round(min(max(cbk-14,chin-58),chin+8)))
thr=max(range(int(cl)+4,int(cl)+60),key=lambda y: edgeL[y,0]); tc=M.get("throat",edgeL[thr,0])
say("neck half",round(neck,1),"nape",nap,nc,"collar behind at",back,"-> front",round(cbk),"body.top",btop,"throat",thr,tc)
first=next(y for y in range(int(chin)-20,int(chin)+140) if halfw(y)>neck+10)
bh=[[btop,round(neck-4)],[max(btop+10,first-10),round(neck+2)]]
y=max(first,bh[-1][0]+6)
while y<sh_y+4 and CX-halfw(y)>px-6: bh.append([y,round(halfw(y))]); y+=9
bh=[q for i,q in enumerate(bh) if i==0 or q[0]>bh[i-1][0]]
col=next((y for y in range(thr,int(cl)+130) if edgeL[y,0]<tc-7),thr+20)
bt=round(toL(btop)); step=lambda a,b,s: list(range(int(a),int(b),s))
ahead=[[bt,round(min(edgeL[bt,1],nc)-30)],[round((bt+col)/2),round((nc-30+tc)/2+6)],[col-2,round(tc+4)]]+[[y,round(edgeL[y,0])] for y in step(col+8,toL(pit)+20,24)]
behind=[[bt,round(min(edgeL[bt,1],nc+4))]]+[[y,round(edgeL[y,1])] for y in step(max(back,bt+8),toL(pit)-20,20)]
ahead=[q for i,q in enumerate(ahead) if i==0 or q[0]>ahead[i-1][0]]
hbeh=[[y,round(edgeL[y,1])] for y in step(b["eye"] if b else top["left"]+100,nap,14)]+[[nap,round(nc)]]
HC=M.get("headchin",round(chin-3)); LH=lambda r: round(toL(r))
bottom=HC+46
axis=M.get("axis",round(sum(span("left",b["eye"] if b else top["left"]+100))/2)); cxl=M.get("cxl",axis)
# ---- where the arm points at you
skin=(np.linalg.norm((lab["left"]-hand)*[0.35,1,1],axis=-1)<13)&m["left"]; skin[:int(cl)+30]=False; skin[int(cl)+260:]=False; skin[:,:int(cxl-110)]=False; skin[:,int(cxl+130):]=False
nl,lb,st_,ce=cv2.connectedComponentsWithStats(cv2.morphologyEx(skin.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9),np.uint8)))
armEnd=M.get("armEnd")
if not armEnd:
    if nl>1:
        q=1+st_[1:,4].argmax(); armEnd=[int(ce[q][0]),int(ce[q][1]),round((60 if sex=="f" else 76)*M.get("sleeve",1)),round((66 if sex=="f" else 84)*M.get("sleeve",1))]; say("hand seen end on",armEnd,"area",st_[q,4])
    else: armEnd=[int(cxl+30),int(toL(sh_y)),70,80]; say("NO hand found end on")
ex_,ey,rx,ry=armEnd
def clean():  # the evenest patch of cloth under the arm
    g=cv2.GaussianBlur(lab["left"],(0,0),2); y0,y1=int(ey+ry+16),int(toL(waist))-12; best=None; h_=min(60,max(24,y1-y0-4))
    for y in range(y0,max(y0+1,y1-h_),6):
        x0,x1=span("left",y); 
        for x in range(int(x0+0.2*(x1-x0)),int(x1-0.18*(x1-x0))-60,6):
            q=g[y:y+h_,x:x+60].reshape(-1,3); s=np.percentile(q,97,axis=0)-np.percentile(q,3,axis=0); c=float(s.sum())+max(0,24-np.median(q[:,0]))*1.5
            if best is None or c<best[0]: best=(c,[x,y,x+60,y+h_])
    return best
cl_=clean(); say("cleanest patch",cl_)
plain=M.get("plain",cl_[1] if cl_ else [int(ex_-40),int(ey+ry+14),int(ex_+40),int(ey+ry+74)])
ring=[[int(round(ex_+rx*np.cos(q))),int(round(ey+ry*np.sin(q)))] for q in np.linspace(0,2*np.pi,13)[:-1]]
# ---- legs and feet
def two(v,y):
    r=[q for q in runs(m[v][int(y)]) if q[1]-q[0]>14]; c=CX if v=="front" else CB
    return [q for q in r if q[1]<c+6][-1:]
kr,ar=B-0.284*H*PX,B-0.062*H*PX
kn=two("front",kr); an=two("front",ar)
ax=(CX-sum(an[0])/2)*MM if an else 110
kx=(CX-sum(kn[0])/2)*MM if kn and not gown else ax*0.9
hipx=(0.70*kx if not gown else 0.82*kx)
ft=[two("front",y) for y in range(B-55,B-6,4)]; ft=[q[0] for q in ft if q]
wd=max(q[1]-q[0] for q in ft)*MM; fc=np.median([sum(q)/2 for q in ft])
sl=np.array([span("left",y) for y in range(flo["left"]-16,flo["left"]-2)]); toeL,heelL=int(sl[:,0].min()),int(sl[:,1].max())
sf=span("left",flo["left"]-0.062*H*PX); az=(cxl-sum(sf)/2)*MM
# ---- a hem painted as a curve
def sag(v,row,cxv):
    x0,x1=strip(v,row-30); hw=lambda y: (lambda r: (cxv-r[0][0],r[0][1]-cxv) if r else (0,0))([q for q in runs(m[v][int(y)]) if q[0]<=cxv<=q[1]])
    w0=np.mean(hw(row-40)); out=[]
    for s in (0,1):
        y=row-40
        while y<row+20 and hw(y)[s]>0.80*w0: y+=1
        out.append(y)
    return row-np.mean(out),w0
hems=M.get("hems",[hem]); sags={}
for v,cxv,rr in (("front",CX,FR),("back",CB,BR)):
    s=[]
    for h0 in hems:
        r=rr[FR.index(min(FR,key=lambda q:abs(q-h0)))]; rise,w0=sag(v,r,cxv); rise=float(np.clip(rise,0,34)); s.append((r,rise,w0))
    q=[]; r0,ri,w0=s[0]; far=min(300,r0-rr[FR.index(waist)]) if gown else min(90,max(40,r0-rr[FR.index(waist)]))
    q.append([int(r0-far),0,round(w0*0.92)]); 
    for r,ri,w0 in s: q.append([r,round(ri),round(w0)])
    q.append([int(s[-1][0]+56),0,round(s[-1][2])]); sags[v]=q; say(v,"hem sag",q)
eyes=face.points(cv2.imread(R+"face.png")); E=[[int(round(eyes[e][:,0].mean())),int(round(eyes[e][:,1].mean()))] for e in face.EYES] if eyes is not None else M.get("eyes",[[520,470],[760,470]])
def square(v):  # the close-up of the head
    y1=toL(chin+48) if v=="left" else to["back"](chin+48); s=int(max(300,y1-top[v]+10)); a_,b_=[],[]
    for y in range(top[v],int(y1)-40,4): q=span(v,y); a_.append(q[0]); b_.append(q[1])
    c=(min(a_)+max(b_))/2; s=int(max(s,(max(b_)-min(a_))*1.18)); return [int(max(0,min(c-s/2,img[v].shape[1]-s))),max(0,top[v]-10) if top[v]>14 else 0,s]
P={k:v for k,v in P0.items() if k in ("about","height","recipe","card","clothes","gear","hangs","pose","clips","lumps")}
P["crop"]=P0.get("crop") or {v:square(v) for v in ("left","back")}
arms={"hide":[ring],"plain":plain} if gown or M.get("hide") or M.get("cape") else {"plain":plain}
P["views"]={"front":{"cx":CX,"rows":FR,"sag":sags["front"]},"back":{"cx":CB,"rows":BR,"sag":sags["back"]},"left":{"cx":cxl,"rows":LR,**arms},"right":dict(arms)}
P["heads"]={"front":"face","left":"head-left","back":"head-back"}
P["head"]={**({"grey":True} if M.get("grey") else {}),"bottom":bottom,"neck":HC+18,"closeup":HC+20,"throat":HC+29,"under":[HC+22,HC+38],"sides":[-4,14],"front":[[0.28,0.48],[0.62,0.84]] if sex=="m" else [[0.5,0.7],[0.62,0.84]],"real":True,"chin":HC,"brow":round(a["brow"]),"axis":axis,"nose":[round(a["eye"]+6),round(a["tip"]+16)],"crown":[84,96] if sex=="m" else [74,88],"eyes":E,"mirror":"shape","short":M.get("short",22),"flat":[14,-12] if sex=="m" else [24,-20],
 "half":[[HC-26,round(neck+4)],[HC-12,round(neck)],[bottom,round(neck)]],"ahead":[[LH(HC)+6,round(tc-11)],[LH(HC)+26,round(tc-1)],[LH(bottom),round(tc+3)]],"behind":hbeh+[[LH(bottom),round(nc+4)]]}
sq=[[btop,2],[btop+60,2.1],[btop+105,2.5 if sex=="m" and not gown else 2.2],[pit-80,2.5 if sex=="m" and not gown else 2.2],[waist,2.2],[hem,2.15]]
P["body"]={"top":btop,"hem":hem,"waist":waist,"belt":M.get("belt",50),"shoulder":M.get("bodyshoulder",sh_y-72),"fringe":8,"ragged":[16,12],"half":bh,"ahead":ahead,"behind":behind,"square":[q for i,q in enumerate(sq) if i==0 or q[0]>sq[i-1][0]],
 "ridge":{"arms":True,"soft":True,"from":M.get("ridge",82 if sex=="m" else 74),"to":round((CX-px)*MM+34),"foot":sh_y,"under":10,"hair":-20}}
LA=np.hypot(shoulder[0]-wrist[0],shoulder[1]-wrist[1])*MM
P["arm"]={"shoulder":shoulder,"wrist":wrist,"armpit":g[0],"cut":cut,"gap":g,"hidden":[12,round((pit-shoulder[1])*MM*1.0)],"z":round((cxl-ex_)*MM),"over":44 if sex=="m" else 38,"root":round(0.52*(up[1]-up[0])*MM+14),"reach":round(LA+46),"elbow":0.5,"hand":round(hs,2),"inset":-12,"skin":[int(tone[0]),int(tone[1])],"deep":[[0,1.05],[120,1.05],[300,1.03]]}
if sex=="f": P["arm"]["young"]=0.6; P["arm"]["dome"]=26
if CAPE:
    ua=(np.array(wrist)-shoulder)/np.linalg.norm(np.array(wrist)-shoulder); he=np.array(CAPE["hem"],float)
    ts=np.array([(np.array([np.interp(y,[shoulder[1],wrist[1]],[shoulder[0],wrist[0]]),y]),) for y in range(int(he[:,1].min())-10,int(he[:,1].max())+30)])[:,0]
    k_=int(np.argmin(np.abs(ts[:,1]-np.interp(ts[:,0],he[:,0],he[:,1])))); tc_=float((ts[k_]-shoulder)@ua)*MM; say("cape's hem on the arm at",ts[k_].round(),"mm",round(tc_))
    P["arm"].update({"hidden":[round(tc_+7),round(tc_-5)],"over":34,"root":58 if sex=="m" else 44,"dome":30 if sex=="m" else 26,"sink":[6,46,0.45],"fold":{"at":[[round(tc_+5),8,38],[round(LA-150),8,38],[round(LA-80),30,53]],"seen":[0.55,0.72],"from":round(tc_+25),"below":round(tc_+11),"wipe":9}})
    P["body"].pop("ridge"); P["body"]["drape"]=[140,300,0.8,CAPE["mid"]+12,CAPE["mid"]-57] if sex=="m" else [130,270,0.8,CAPE["mid"]+12,CAPE["mid"]-57]
if M.get("bare"): P["arm"]["meet"]=120
else: P["arm"]["cuff"]={"deep":24,"wall":5}
P["leg"]={"top":hem-(22 if gown else M.get("legtop",14)),"shaft":round(B-0.062*H*PX+4),"hip":[round(hipx),round(0.514*H)],"knee":[round(kx),round(0.284*H)],"ankle":[round(ax),round(0.062*H),round(az)]}
if not gown: P["leg"]={"clear":True,**P["leg"],"bend":60}
P["foot"]={"heel":[round((CX-ax*PX+fc)/2),B],"toe":[round(fc),B],"side":[heelL,toeL],"high":round(0.056*H),"wide":round(wd)}
P["cloth"]=[200,201]; P["armEnd"]=armEnd
P["skirt"]={"swing":0.8,"knee":[0.45,0.92],"split":70,"even":60} if gown else {"swing":0.97,"hip":[60,130],"knee":[0,0],"split":42,"even":40}
if P0.get("pose",{}).get("seat"): P["skirt"]["lap"]=[150,60,-90,50]
for k,v in {**M.get("set",{})}.items():
    o=P; ks=k.split(".")
    for q in ks[:-1]: o=o.setdefault(q,{})
    if v is None: o.pop(ks[-1],None)
    else: o[ks[-1]]=v
json.dump(P,open(f_,"w"),indent=1); open(f_,"a").write("\n")
# ---- drawn
def dots(im,q,c,close=False): cv2.polylines(im,[np.array(q,np.int32).reshape(-1,1,2)],close,c,2,cv2.LINE_AA)
a_=[]
for v,rr in (("front",FR),("left",LR),("back",BR)):
    im=img[v].copy()
    for i,r in enumerate(rr): cv2.line(im,(0,r),(im.shape[1],r),(0,220,255),1); cv2.putText(im,f"{i+1}:{r}",(4,r-3 if i else r+14),0,0.5,(0,220,255),1,cv2.LINE_AA)
    a_.append(im)
fr,le,ba=a_
dots(fr,P["arm"]["cut"],(90,255,90)); 
for q,cc in ((shoulder,(255,90,255)),(wrist,(255,90,255)),(P["arm"]["skin"],(255,255,0))): cv2.circle(fr,tuple(int(v) for v in q),6,cc,2,cv2.LINE_AA)
for q in P["body"]["half"]: cv2.circle(fr,(int(CX-q[1]),int(q[0])),2,(0,0,255),-1); cv2.circle(fr,(int(CX+q[1]),int(q[0])),2,(0,0,255),-1)
for q in P["head"]["half"]: cv2.circle(fr,(int(CX-q[1]),int(q[0])),2,(255,120,0),-1)
for k in ("hip","knee","ankle"): q=P["leg"][k]; cv2.circle(fr,(int(CX-q[0]*PX),int(B-q[1]*PX)),6,(255,90,255),2)
cv2.line(fr,(int(CX),0),(int(CX),B),(255,255,0),1); cv2.line(le,(int(cxl),0),(int(cxl),B),(255,255,0),1); cv2.line(ba,(int(CB),0),(int(CB),B),(255,255,0),1)
for q,c in ((P["body"]["ahead"],(0,0,255)),(P["body"]["behind"],(0,0,255)),(P["head"]["ahead"],(255,120,0)),(P["head"]["behind"],(255,120,0))): dots(le,[[x,y] for y,x in q],c)
ae=P["armEnd"]; cv2.ellipse(le,tuple(ae[:2]),tuple(ae[2:]),0,0,360,(255,90,255),2)
pl=P["views"]["left"].get("plain"); pl and cv2.rectangle(le,tuple(pl[:2]),tuple(pl[2:]),(90,255,90),2)
fs=P["foot"]["side"]; [cv2.line(le,(x,flo["left"]-40),(x,flo["left"]),(255,90,255),2) for x in fs]
for v,im in (("left",le),("back",ba)): x,y,s=P["crop"][v]; cv2.rectangle(im,(x,y),(x+s,y+s),(200,200,200),1)
w=slice(int(CX-470) if CX>470 else 0,None)
o=np.hstack([fr[:, max(0,int(wrist[0])-90):int(2*CX-wrist[0])+90],le[:,int(cxl-230):int(cxl+230)],ba[:,int(CB-230):int(CB+230)]]); cv2.imwrite(drawn,o)
h=T+int(0.36*(B-T)); o=np.hstack([fr[:h,int(CX-230):int(CX+230)],le[:h,int(cxl-180):int(cxl+200)],ba[:h,int(CB-230):int(CB+230)]]); cv2.imwrite(os.path.splitext(drawn)[0]+"-head.png",cv2.resize(o,None,fx=1.6,fy=1.6,interpolation=cv2.INTER_CUBIC))
say("written",o.shape)
