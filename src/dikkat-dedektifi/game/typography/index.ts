import type { Font } from '../../types';
export const fontFamilies:Record<Font,string>={standard:'"Nunito Sans"',rounded:'Nunito',mono:'"Roboto Mono"'};
export interface GlyphMetric {size:number; x:number; y:number; height:number; width:number}
export function fitGlyph(ascent:number,descent:number,width:number,visibleHeight=27,maxWidth=100):GlyphMetric{
 const scale=Math.min(visibleHeight/Math.max(1,ascent+descent),maxWidth/Math.max(1,width));
 return {size:100*scale,x:-width*scale/2,y:(ascent-descent)*scale/2,height:(ascent+descent)*scale,width:width*scale};
}
export function measureGlyph(text:string,font:Font,height:number,maxWidth:number):GlyphMetric{
 const ctx=document.createElement('canvas').getContext('2d')!;ctx.font=`700 100px ${fontFamilies[font]}`;
 const m=ctx.measureText(text);const metric=fitGlyph(m.actualBoundingBoxAscent,m.actualBoundingBoxDescent,m.actualBoundingBoxLeft+m.actualBoundingBoxRight,height,maxWidth);
 // Place the actual ink bounding box at the center, including overhangs.
 metric.x=(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)*metric.size/200;
 return metric;
}
export async function loadFonts(font:Font){await document.fonts.load(`700 30px ${fontFamilies[font]}`,'G6B80OŞİıçğüö');await document.fonts.ready;}
