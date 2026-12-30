import type { Category, Pair } from '../../types';
function pairs(list:string[], svg=false):Pair[]{return list.map<Pair>((p,i)=>{const [a,b,c]=p.split('/');return {id:`${svg?'svg':'text'}-${i}`,base:a,targets:[b,c||list[(i+1)%list.length].split('/')[1]],difficulty:1+Math.floor(i/5)};}).filter(p=>p.base!==p.targets[0]);}
// All text word pairs are meaningful Turkish words; invented strings belong to letter groups.
export const categories:Category[]=[
 {id:'letters',name:'Harfler',description:'Küçük farklar, büyük keşifler.',icon:'Aa',color:'#9072ef',pairs:pairs(['b/d/p','p/q/b','M/N/H','E/F/P','O/Q/C','C/G/O','U/V/Y','m/n/h','P/R/B','H/N/M','B/R/P','D/O/Q','I/İ/L','S/Ş/C','c/ç/e','u/ü/v','o/ö/e','s/ş/z','i/ı/l','a/e/o','h/n/m','K/R/X','T/İ/I','V/Y/U'])},
 {id:'numbers',name:'Rakamlar',description:'Sayıların arasındaki ipuçlarını izle.',icon:'12',color:'#38a3f4',pairs:pairs(['6/9/8','3/8/9','2/7/1','5/6/9','8/9/6','1/7/2','9/6/8','8/3/5','7/2/1','6/5/8','9/8/3','7/1/2','0/8/6','3/5/8','2/3/7','4/1/7','5/3/6','0/6/9','8/6/0','9/3/8','1/4/7','6/0/8'])},
 {id:'mixed-text',name:'Harf & Rakam',description:'Bir harf mi, bir rakam mı?',icon:'B8',color:'#f0b342',pairs:pairs(['8/B/R','6/G/9','5/S/3','2/Z/7','0/O/Q','1/I/L','9/g/q','4/A/H','B/8/3','G/6/C','S/5/8','Z/2/7','O/0/Q','I/1/l','g/9/q','A/4/R','3/B/8','7/T/1','0/D/O','1/l/I','6/b/G','9/q/g','5/s/S','2/z/Z'])},
 {id:'number-groups',name:'Sayı Grupları',description:'Sıralamayı dikkatle takip et.',icon:'23',color:'#ed8b70',pairs:pairs(['23/32/22','69/96/99','88/89/98','168/186/163','369/396/366','121/112/122','2026/2062/2028','5689/5698/5688','12/21/11','36/63/38','56/65/66','78/87/77','123/132/122','242/224/244','585/558/588','616/661/611','808/880/888','919/991/911','1234/1243/1324','2525/2552/2255','7878/7887/7788','1001/1010/1100'])},
 {id:'letter-groups',name:'Harf Grupları',description:'Harflerin yerinde bir sır saklı.',icon:'AB',color:'#c67dda',pairs:pairs(['AB/BA/AA','bd/db/bb','MN/NM/MM','EF/FE/EE','pq/qp/pp','ABC/ACB/ABB','KLM/KML/KLL','bdp/dbp/bpd','CD/DC/CC','UV/VU/VV','PR/RP/PP','HN/NH/HH','OP/PO/OO','BC/CB/BB','DE/ED/DD','KL/LK/KK','ST/TS/SS','XY/YX/XX','mnp/nmp/mpn','pqb/qpb/pbq','RST/RTS/RSS','ABC/ABĊ/ACB'])},
 {id:'words',name:'Kelimeler',description:'Tanıdık kelimelerdeki ayrıntıları bul.',icon:'ab',color:'#49b6a0',pairs:pairs(['kalem/kelam/kalın','kitap/hitap/hesap','masa/kasa/tasa','çiçek/çilek/çizik','kedi/keçi/kişi','balık/kalın/salık','kapı/yapı/takı','taş/kaş/yaş','dal/bal/sal','kol/yol/bol','gül/gün/güz','kar/nar/dar','el/il/al','kale/lale/hale','sarı/yarı/karı','kuru/kuyu/kuzu','dere/deve/dene','yaz/kaz/az','tel/sel/gel','kır/kir/kar','çatı/katı/batı','su/bu/şu','kanat/sanat/kalas','orman/ortam/oran'])},
 {id:'symbols',name:'Semboller',description:'Çizgilerde gizlenen ayrıntılar.',icon:'⊕',color:'#8c9de9',pairs:pairs(['plus/cross/dot','ring/dot/broken','star/star4/star6','equal/unequal/lines','lines/broken/equal','diamond/square/rect'],true)},
 {id:'shapes',name:'Geometrik Şekiller',description:'Her şekil bir ipucu taşır.',icon:'◇',color:'#45b6d0',pairs:pairs(['square/rect/diamond','circle/oval/ring','triangle/pentagon/hexagon','pentagon/hexagon/triangle','diamond/square/rect','broken/square/rect'],true)},
 {id:'arrows',name:'Oklar & Yönler',description:'Doğru yönü gözünden kaçırma.',icon:'↗',color:'#b0bd63',pairs:pairs(['right/left/up','up/down/right','ne/nw/se','se/sw/ne','left/right/down','down/up/left','nw/ne/sw','sw/se/nw'],true)},
 {id:'objects',name:'Görsel Nesneler',description:'İfadeler ve minik ayrıntılar.',icon:'☺',color:'#ef9bb1',pairs:pairs(['smile/neutral/sad','eyes-left/eyes-right/eyes-up','cat-left/cat-right/cat-dot','box/box-dot/box-line','leaf-left/leaf-right/leaf-dot'],true)},
];
export const getCategory=(id:string)=>categories.find(c=>c.id===id)||categories[2];
export const modes=[
 {id:'count',name:'Kaç Tane Var?',description:'Gözlerinle tara, gizli karakterleri say.',icon:'scan',color:'#8d70ec',tag:'GÖRSEL TARAMA'},
 {id:'mark',name:'Bul ve İşaretle',description:'İpuçlarını bul, tek tek işaretle.',icon:'target',color:'#32bca5',tag:'SEÇİCİ DİKKAT'},
 {id:'odd',name:'Tek Farklıyı Yakala',description:'Bir tanesi farklı. Ne kadar hızlısın?',icon:'zap',color:'#edb34b',tag:'HIZ & ODAK'},
 {id:'double',name:'Çift Hedef',description:'İki hedef, iki farklı dedektiflik görevi.',icon:'copy',color:'#5aa8e8',tag:'BÖLÜNMÜŞ DİKKAT'},
 {id:'memory',name:'Hafıza Dedektifi',description:'İncele, aklında tut, gizemi çöz.',icon:'brain',color:'#cf85bf',tag:'GÖRSEL HAFIZA'},
] as const;
