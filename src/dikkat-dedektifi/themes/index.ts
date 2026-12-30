export const themeCatalog = [
 {id:'gold',name:'Altın Dedektif',tagline:'Her ayrıntı bir altın ipucu.',place:'ALTIN İPUÇLARI AKADEMİSİ',motif:'Mühürler, harita çizgileri ve altın bir büyüteç.',colors:['#172C35','#176B62','#F4B942','#FFF0D5']},
 {id:'mystery',name:'Gizemli Macera',tagline:'Gizem, cesur gözleri sever.',place:'GİZEMLİ DOSYALAR KULÜBÜ',motif:'Gizli kapılar, mor sis ve amber kristaller.',colors:['#25163D','#7435B5','#F49B36','#FFE4BB']},
 {id:'tropical',name:'Tropik Keşif',tagline:'Yeni bir keşfe yelken aç.',place:'TROPİK KEŞİF ÜSSÜ',motif:'Mercan kıyıları, dalgalar ve tropik yapraklar.',colors:['#064E50','#079C95','#FF7954','#FFE8C7']},
 {id:'night',name:'Gece Operasyonu',tagline:'Karanlıkta bile ipucunu bul.',place:'GECE OPERASYON MERKEZİ',motif:'Yıldız atlası, kobalt radar ve görev arması.',colors:['#101C35','#254CB5','#F5B83D','#F8E7C9']},
 {id:'treasure',name:'Kayıp Hazine',tagline:'En büyük hazine, dikkatin.',place:'KAYIP HAZİNE ROTASI',motif:'Eskitilmiş parşömen, bakır köşeler ve hazine sandığı.',colors:['#47251E','#B64D2C','#E9A13B','#FFF0CE']},
 {id:'forest',name:'Orman Kaşifi',tagline:'Doğanın sakladığı ayrıntıları keşfet.',place:'ORMAN KAŞİFLERİ BİRLİĞİ',motif:'Ağaç halkaları, yaprak mühürleri ve keşif pusulası.',colors:['#173D2C','#438A48','#EAC34F','#F5EBD4']},
] as const;
export type ThemeId=typeof themeCatalog[number]['id'];
export function resolveTheme(id:string):ThemeId {const aliases:Record<string,ThemeId>={detective:'gold',space:'night',lab:'mystery',ocean:'tropical',neon:'mystery',focus:'gold'};return themeCatalog.some(t=>t.id===id)?id as ThemeId:aliases[id]||'gold';}
export const getTheme=(id:string)=>themeCatalog.find(t=>t.id===resolveTheme(id))!;
