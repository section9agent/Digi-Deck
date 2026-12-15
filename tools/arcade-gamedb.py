# Builds assets/arcade/games.json.gz from 'mame -listxml > mame.xml'. Usage: python3 tools/arcade-gamedb.py mame.xml
import sys, os
import xml.etree.ElementTree as ET, json, gzip, collections
romof={}  # name -> romof, to find a NAOMI game's BIOS (naomi2, naomigd, segasp...)
fam_of=lambda sf,romof,name: (sf[5:-4] if sf in ('sega/model1.cpp','sega/model2.cpp','sega/model3.cpp') else 'neogeo' if sf.startswith('neogeo/') else 'igs' if sf in('igs/pgm.cpp','igs/pgm3.cpp') else 'pgm2' if sf=='igs/pgm2.cpp' else 'cps1' if sf=='capcom/cps1.cpp' else 'cps2' if sf=='capcom/cps2.cpp' else 'cps3' if sf=='capcom/cps3.cpp' else 'f3' if sf=='taito/taito_f3.cpp' else 'ms32' if sf=='jaleco/ms32.cpp' else 'atomiswave' if (sf=='sega/dc_atomiswave.cpp' or romof=='awbios') else 'regular')
out={}; cnt=collections.Counter(); srcs=collections.Counter()
for ev,m in ET.iterparse(sys.argv[1] if len(sys.argv) > 1 else '/tmp/h/mame.xml'):
  if m.tag!='machine': continue
  a=m.attrib
  if a.get('isbios')=='yes' or a.get('isdevice')=='yes' or a.get('runnable')=='no' or a.get('ismechanical')=='yes':
    m.clear(); continue
  if not m.findall('rom'): m.clear(); continue
  romof[a['name']]=a.get('romof','')
  sf=a.get('sourcefile',''); fam=fam_of(sf,a.get('romof',''),a['name'])
  if sf.startswith('igs/'): srcs[sf]+=1
  chips=[c.get('name') for c in m.findall('chip') if c.get('type')=='audio' and c.get('name')!='Speaker']
  # keep it arcade: skip machines with a softlist or no coin slots? keep those with <input coins>
  inp=m.find('input'); coins=int(inp.get('coins','0')) if inp is not None else 0
  if coins==0 and fam=='regular': m.clear(); continue
  d=m.findtext('description') or a['name']; y=m.findtext('year') or ''; mf=m.findtext('manufacturer') or ''
  dr=m.find('driver'); st=dr.get('status') if dr is not None else ''
  sound=m.find('sound'); ch=int(sound.get('channels','0')) if sound is not None else 0
  e=[d,y,mf,fam,a.get('cloneof',''),chips]
  if st=='preliminary': e.append(1)
  if ch==0: e.append('nosound') 
  dk=[x.get('name') for x in m.findall('disk') if x.get('status')!='nodump']
  if dk: e.append({'disk':dk})
  out[a['name']]=e; cnt[fam]+=1
  m.clear()
def root(n):
  for _ in range(5):
    if not romof.get(n): break
    n=romof[n]
  return n
for n,e in out.items():
  if 'Yamaha AICA' in e[5] and e[3]=='regular' and root(n)!='naomi': e.append({'bios':root(n)})
print(cnt, len(out)); print(srcs.most_common(20))
js=json.dumps(out,separators=(',',':'),ensure_ascii=False)
gzip.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'arcade', 'games.json.gz'),'wt',encoding='utf8').write(js)
print(len(js))
