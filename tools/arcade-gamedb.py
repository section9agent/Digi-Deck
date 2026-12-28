# Builds assets/arcade/games.json.gz from 'mame -listxml > mame.xml'. Usage: python3 tools/arcade-gamedb.py mame.xml
import sys, os, re
import xml.etree.ElementTree as ET, json, gzip, collections
romof={}  # name -> romof, to find a NAOMI game's BIOS (naomi2, naomigd, segasp...)
fam_of=lambda sf,romof,name: (sf[5:-4] if sf in ('sega/model1.cpp','sega/model2.cpp','sega/model3.cpp') else 'neogeo' if sf.startswith('neogeo/') else 'igs' if sf in('igs/pgm.cpp','igs/pgm3.cpp') else 'pgm2' if sf=='igs/pgm2.cpp' else 'cps1' if sf=='capcom/cps1.cpp' else 'cps2' if sf=='capcom/cps2.cpp' else 'cps3' if sf=='capcom/cps3.cpp' else 'f3' if sf=='taito/taito_f3.cpp' else 'ms32' if sf=='jaleco/ms32.cpp' else 'atomiswave' if (sf=='sega/dc_atomiswave.cpp' or romof=='awbios') else 'regular')
out={}; cnt=collections.Counter(); srcs=collections.Counter()
# What a game's board is made of: {'hw': [MAME's driver, [[processor, clock, how many, 's' for one that drives the sound]...], [[sound chip,
# clock, how many]...]]}. The small controllers around them (inputs, coins, protection, links between cabinets, DMA) are left out.
SOUND=re.compile(r'audio|sound|snd|(^|:)jsa|dcs|cvsd|adpcm|^pcm\d?$|ssio|dsbz80|dsb2|tcs:|cage|^sg:|csd:|melody|speech|music|tpsound|taito_zoom|qs1000|^dm01|n7751|ks0164|usbsnd|^c7[056]$|^mn10200$',re.I)
HELP=re.compile(r'mcu|prot|(^|:)iocpu|comm|billcpu|:mie$|dimmcpu|(^|:)pic|security|dma|cia_|laserdisc|ldv|coin|hopper|gmen|adder|c6[58]mcu|scudsp|bsmt|ioboard|:esp$|bios|^iop$|^rsp$|^vu[01]|gif|network|drmath|exio|denver|matrix|asic65|vif|memp3|^beast$|^simutrek',re.I)
SMALL=re.compile(r'PIC1[26]C|68705|DS5002|DMA|CIA|VIF|GIF|VU[01]$|Signal Processor|Netlist|TMP90PH44|MCU|^Intel 87|Pioneer|Laserdisc|MB88\d\d$',re.I)
ONLY_SOUND=re.compile(r'POKEY|TMS57002|SWP30|DSPV|GEW')      # (MAME runs these as processors too, but they are sound chips; the PC Engine's and the NES's processors really are both)
NAMCO_SND=('namco/namcos10','namco/namcos11','namco/namcos12','namco/namcos22','namco/namcos23','namco/namconb1','namco/namcofl','namco/namcona1','namco/namcond1')      # (their sound is driven by the second, small processor)
def hardware(m,sf):
  drv=sf[:-4] if sf.endswith('.cpp') else sf; aud=[(c.get('tag'),c.get('name'),int(c.get('clock') or 0)) for c in m.findall('chip') if c.get('type')=='audio' and c.get('name')!='Speaker']
  at={t for t,_,_ in aud}; cpus=collections.OrderedDict(); snd=collections.OrderedDict()
  for c in m.findall('chip'):
    t,n,k=c.get('tag'),c.get('name'),int(c.get('clock') or 0)
    if c.get('type')!='cpu' or (t in at and ONLY_SOUND.search(n)) or re.search(r'iomcu|(^|:)iocpu|drivecpu',t): continue
    main=t.split(':')[-1] in ('maincpu','main_cpu'); s=not main and (bool(SOUND.search(t)) or (drv in NAMCO_SND and re.search(r'M377|H8/3',n) is not None))
    if not main and not s and (HELP.search(t) or SMALL.search(n)) and not (drv in ('igs/pgm','igs/pgm3') and n.startswith('ARM7')): continue      # (the PolyGame Master's ARM7, in its cartridge, runs part of the game)
    if s and SMALL.search(n) and not re.search(r'MB88',n): continue
    cpus[(n,k,s)]=cpus.get((n,k,s),0)+1
  for t,n,k in aud: snd[(n,k)]=snd.get((n,k),0)+1
  # (the main processor first, those that drive the sound last)
  first=next(((c.get('name'),int(c.get('clock') or 0)) for c in m.findall('chip') if c.get('type')=='cpu' and c.get('tag').split(':')[-1] in ('maincpu','main_cpu')),None)
  order=sorted(cpus.items(),key=lambda e:(e[0][2],(e[0][0],e[0][1])!=first))
  return [drv,[[n,k,q]+(['s'] if s else []) for (n,k,s),q in order],[[n,k,q] for (n,k),q in snd.items()]]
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
  e.append({'hw':hardware(m,sf)})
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
