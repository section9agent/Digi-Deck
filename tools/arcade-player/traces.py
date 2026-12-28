#!/usr/bin/env python3
# Finds the copper traces in the circuit picture, as lines, for the pulses that run along them: prints the list for TRACES in
# arcadecab.js (thousandths of the picture's width and height). With a file name it also draws what it found over the picture.
#   python3 traces.py [check.png]
import os, sys, json
import cv2, numpy as np
from skimage.morphology import skeletonize
im=cv2.imread(os.path.join(os.path.dirname(os.path.abspath(__file__)),'src','circuit.jpg'))[405:744,138:724]; k=3; big=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC).astype(np.float32); b,g,r=big[...,0],big[...,1],big[...,2]; mx=big.max(2); mn=big.min(2); sat=(mx-mn)/np.maximum(mx,1)
loc=cv2.blur(g,(41,41)); m=((g>128)&(g>=r-2)&(sat>0.10)&(sat<0.5)&(g-loc>8)).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
n,l,st,_=cv2.connectedComponentsWithStats(m,connectivity=8)
for i in range(1,n):
    if st[i,4]<120: m[l==i]=0
sk=skeletonize(m>0).astype(np.uint8); H,W=sk.shape
nb=cv2.filter2D(sk,-1,np.array([[1,1,1],[1,0,1],[1,1,1]],np.uint8),borderType=cv2.BORDER_CONSTANT)*sk
# walk the lines from ends and crossings
pts=set(map(tuple,np.argwhere(sk>0))); node={p for p in pts if nb[p]!=2}; seen=set(); lines=[]
def nbrs(p): return [(p[0]+dy,p[1]+dx) for dy,dx in ((0,1),(1,0),(0,-1),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)) if (p[0]+dy,p[1]+dx) in pts]
for s in node:
    for q in nbrs(s):
        if (s,q) in seen: continue
        path=[s,q]; seen.add((s,q)); 
        while path[-1] not in node:
            nx=[z for z in nbrs(path[-1]) if z!=path[-2] and z not in path[-6:]]
            if not nx: break
            path.append(nx[0])
        seen.add((path[-1],path[-2])); lines.append(path)
out=[]
for p in lines:
    a=np.array([[x,y] for y,x in p],np.float32); L=np.hypot(*np.diff(a,axis=0).T).sum()
    if L<34*k: continue
    q=cv2.approxPolyDP(a.reshape(-1,1,2),2.2*k/2,False)[:,0,:]; out.append([[round(float(x)/W,3),round(float(y)/H,3)] for x,y in q])
# without the rings round the pads, and without the little hooks at the lines' ends
far=lambda a,b: np.hypot(a[0]-b[0],(a[1]-b[1])*H/W)*1000
def tidy(o):
    while len(o)>2 and far(o[0],o[1])<TINY: o=o[1:]
    while len(o)>2 and far(o[-1],o[-2])<TINY: o=o[:-1]
    return o
TINY=10; out=[tidy(o) for o in out if far(o[0],o[-1])>30 or len(o)<4]
print(json.dumps([[round(v*1000) for xy in o for v in xy] for o in out],separators=(',',':')))
if len(sys.argv)>1:
    v=big.astype(np.uint8).copy()//2; rs=np.random.RandomState(3)
    for o in out:
        c=tuple(int(z) for z in rs.randint(90,255,3)); cv2.polylines(v,[np.int32([[x*W,y*H] for x,y in o])],False,c,3,cv2.LINE_AA)
    cv2.imwrite(sys.argv[1],v)
