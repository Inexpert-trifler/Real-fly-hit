import {environment} from './atmosphere.js';
import {lens} from './lens.js';
import {upscale} from './upscale.js';
const sin=Math.sin,cos=Math.cos,PI=Math.PI;
const sub=(a,b)=>a.map((v,i)=>v-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{let n=Math.hypot(...a)||1;return a.map(v=>v/n)},dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export function rgb(s){if(Array.isArray(s))return s;return [1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255)}
export class Mesh{
 constructor(){this.v=[]}
 tri(a,b,c,col,mat=0){let n=norm(cross(sub(b,a),sub(c,a))),k=rgb(col);for(let p of [a,b,c])this.v.push(...p,...n,...k,mat,0,0)}
 quad(a,b,c,d,col,mat=0){this.tri(a,b,c,col,mat);this.tri(a,c,d,col,mat)}
 box(x,y,z,w,h,d,col,mat=0){let a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2,t=y+h;
 this.quad([a,y,r],[b,y,r],[b,t,r],[a,t,r],col,mat);this.quad([b,y,l],[a,y,l],[a,t,l],[b,t,l],col,mat);
 this.quad([a,y,l],[a,y,r],[a,t,r],[a,t,l],col,mat);this.quad([b,y,r],[b,y,l],[b,t,l],[b,t,r],col,mat);
 this.quad([a,t,r],[b,t,r],[b,t,l],[a,t,l],col,mat);
 if(mat===7)this.quad([a,y,r],[b,y,r],[b,y,l],[a,y,l],col,mat)}
}
export function plane(index){
 let m=new Mesh(),color=['#53d9ff','#ff8269','#f6c466','#a7ed80','#b79aff','#ff6fbc'][index],body='#d6e3ea',dark='#18364b';
 let widths=[1, .82,1.8,1.1,1.05,.9],w=widths[index];
 let rings=[[-5,.05],[-4.2,.46],[-2.8,.66],[0,.72],[2.6,.45],[4,.12]];
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<12;i++){
 let pt=(r,k)=>[Math.cos(k*PI/6)*r[1]*w,Math.sin(k*PI/6)*r[1]*.85,r[0]];
 m.quad(pt(rings[j],i),pt(rings[j],i+1),pt(rings[j+1],i+1),pt(rings[j+1],i),j===3?color:body)}
 // Swept wings with a thin lower surface
 function wing(sign,span,root,tip,yy,c){let a=[sign*.35,yy,root],b=[sign*span,yy-.1,tip],d=[sign*.35,yy,root+2.1],e=[sign*span,yy-.1,tip+.65];
 m.quad(a,b,e,d,c);m.quad([a[0],yy-.12,a[2]],[d[0],yy-.12,d[2]],[e[0],yy-.22,e[2]],[b[0],yy-.22,b[2]],body);m.quad(b,e,[e[0],yy-.22,e[2]],[b[0],yy-.22,b[2]],color)}
 for(let s of [-1,1]){
 wing(s,[5.8,4.7,7,5.1,5.4,6.1][index],-1.7,1.05,0,body);
 wing(s,2,2.3,3.45,.2,color);
 if(index!==3)m.box(s*2,-.55,.2,.58,.55,1.7,dark);
 }
 m.tri([0,.25,2],[0,2,3.4],[0,.2,3.9],color);m.tri([.03,.25,3.9],[.03,2,3.4],[.03,.25,2],color);
 // Canopy
 for(let i=0;i<8;i++){let p=(z,r,k)=>[Math.cos(k*PI/8)*r,Math.sin(k*PI/8)*r*.65+.38,z];
 m.quad(p(-3.65,.18,i),p(-3.65,.18,i+1),p(-1.7,.51,i+1),p(-1.7,.51,i),dark)}
 if(index===3||index===2){
 let engines=index===3?[0]:[-3.8,3.8];
 for(let x of engines){let z=index===3?-5.2:-.8;m.box(x,0,z,2.7,.09,.12,color);m.box(x,-1.25,z,.09,2.6,.12,dark)}
 }
 if(index===2||index===4){
 for(let s of [-1,1])for(let z=-1.5;z<2.1;z+=.52){
 let x=s*(index===2?1.19:.69);m.box(x,.15,z,.035,.24,.27,dark)
 }
 }
 if(index===5||index===1){
 for(let s of [-1,1]){
 m.tri([s*.9,.15,1.8],[s*1.45,1.75,3.3],[s*.9,.2,3.9],color)
 m.tri([s*1.45,1.75,3.3],[s*1.45,1.75,3.6],[s*.9,.2,3.9],body)
 }
 }
 return m
}
export function ring(active=true){let m=new Mesh();for(let i=0;i<48;i++)for(let j=0;j<8;j++){
 let p=(a,b)=>{let t=a*PI*2/48,u=b*PI*2/8,r=87+Math.cos(u)*(active?4:2);return [Math.cos(t)*r,Math.sin(t)*r,Math.sin(u)*2.5]};
 m.quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),active?(i%12<10?'#ffb016':'#fff7d2'):'#62ecff',6)
 }return m}
const mul=(a,b)=>{let o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
function perspective(aspect,fov=PI/3){let f=1/Math.tan(fov/2),n=1.2,far=32000;return [f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0]}
function view(eye,target,up=[0,1,0]){let z=norm(sub(eye,target)),x=norm(cross(up,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]}
export function transform(x=0,y=0,z=0,h=0,p=0,r=0){
 let f=[Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p)],right=[Math.cos(h),0,Math.sin(h)],up=norm(cross(right,f));
 let R=right.map((v,i)=>v*Math.cos(r)+up[i]*Math.sin(r)),U=up.map((v,i)=>v*Math.cos(r)-right[i]*Math.sin(r));
 return [...R,0,...U,0,...f.map(v=>-v),0,x,y,z,1]
}
export class Renderer{
 constructor(canvas,low=false){this.low=low;this.resScale=1;this.canvas=canvas;let gl=this.gl=canvas.getContext('webgl',{antialias:true,alpha:true});if(!gl)throw Error('WebGL is unavailable');
 let vs=`attribute vec4 aSite;attribute vec3 aPos;attribute vec3 aNormal;attribute vec3 aColor;attribute float aMat;attribute vec2 aUV;varying vec2 vUV;varying vec3 localPos;uniform mat4 uVP;uniform mat4 uModel;varying vec3 vPos;varying vec3 vNormal;varying vec3 vColor;varying float vMat;void main(){vec4 p=uModel*vec4(aPos,1.);if(aSite.w>0.){
  float angle=fract(dot(aSite.xz,vec2(.0743,.0337)))*6.283;
  mat2 rot=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  p.xz=rot*p.xz;p.xyz=p.xyz*aSite.w+aSite.xyz;
 }vPos=p.xyz;vNormal=mat3(uModel)*aNormal;vColor=aColor;if(aSite.w>0.)vColor*=.78+.35*fract(aSite.x*.191);vMat=aMat;localPos=aPos;vUV=aUV;gl_Position=uVP*p;}`;
 let fs=(gl.getExtension('OES_standard_derivatives')?'#extension GL_OES_standard_derivatives : enable\n#define FLAT_NORMALS\n':'')+(low?'#define LITE\n':'')+`precision highp float;
varying vec3 vPos,vNormal,vColor;
varying float vMat;
varying vec2 vUV;varying vec3 localPos;
uniform sampler2D uTexture,uNormal,uShadow,uDistrict,uCoast;
uniform float uTextured,uTime;
uniform vec3 uEye,uSun;uniform float uDay,uReflect;
uniform vec4 uJet;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
${environment}
void main(){
 vec3 n=normalize(vNormal),eye=normalize(uEye-vPos),sun=normalize(uSun);
 float d=length(vPos-uEye),emission=0.;
 vec3 c=vColor;
 if(vMat>6.5&&vMat<7.5){gl_FragColor=vec4(skyColor(-eye,sun),1.);return;}
 bool sea=vMat>2.5&&vMat<3.5;
 if(sea){
  c=ocean(eye,sun);
 }else if(vMat>7.5){
  if(dot(eye,n)<0.)n=-n;
  if(vMat<8.5){
   float a=atan(localPos.y,localPos.x);
   vec2 q=vec2(a*100.,localPos.z*.84);
   float grille=min(abs(sin(q.x+q.y)),abs(sin(q.x-q.y)));
   float detail=1.-smoothstep(200.,535.,d);
   #ifdef FLAT_NORMALS
   detail*=1.-smoothstep(.88,2.25,length(fwidth(q)));
   #endif
   if(grille>mix(1.,.43,detail))discard;
   float rib=abs(sin(a*6.));
   float seam=1.-smoothstep(.076,.12,rib);
   float shade=mix(.76,.91+.16*smoothstep(0.,.34,grille),detail);
   c=c*shade+vec3(.075,.095,.13)*(1.-detail);
   c*=1.-.18*seam;
   c+=.09*smoothstep(.92,.99,cos(localPos.z*.069));
  }else if(vMat>9.5&&vMat<10.5){
   c=mix(vec3(.035,.055,.09),vec3(.98),mod(floor(localPos.x/11.)+floor(localPos.y/11.),2.));
  }else if(vMat>11.5&&vMat<12.5){emission=1.;}
  else if(vMat>12.5&&vMat<13.5){
   float rock=noise(vPos.xz*.014+vPos.y*.008)*.5+noise(vPos.zx*.057)*.34;
   float scree=noise(vPos.xz*.0028+vPos.y*.002);
   float snow=smoothstep(930.,1210.,vPos.y+rock*285.+scree*126.)*smoothstep(.52,.92,n.y);
   #ifndef LITE
   vec2 uv=vPos.xz*.051+vPos.y*.043;
   float lichen=noise(uv*4.1);
   n=normalize(n+.21*vec3(rock-.39,0.,lichen-.5));
   rock+=.21*lichen+.39*scree-.29;
   #endif
   c=mix(vec3(.415,.37,.33),mix(vec3(.045,.195,.13),vec3(.47,.57,.235),scree),smoothstep(.62,.94,n.y));
   float strata=noise(vec2(vPos.x*.006+vPos.z*.003,vPos.y*.064+rock));
   c*=.76+.36*rock+.17*strata;
   c=mix(c,vec3(.86,.92,.97),snow);
   c=mix(vec3(.78,.69,.46),c,smoothstep(-14.,7.,vPos.y+rock*7.))*(.64+.74*rock);
  }else if(vMat>13.5){
   c=vec3(.22,.255,.315)+.066*(noise(vPos.xz*2.)-.5)*(1.-smoothstep(90.,470.,d));
   c+=.056*smoothstep(49.,63.,abs(localPos.x));
   c+=vec3(.03,.58,.64)*step(.81,fract((localPos.z-abs(localPos.x)*.65)*.019))*step(abs(localPos.x),25.);
  }
  if(emission<.5)c=vMat<11.5?surface(c,n,eye,sun,.24,.41):c*(.56+.57*max(0.,dot(n,sun)));
 }else{
  if(vMat>5.5){gl_FragColor=vec4(vColor,1.);return;}
  if(vMat>1.5&&vMat<2.5){
   vec3 albedo=texture2D(uTexture,vUV).rgb;
   albedo=mix(vec3(dot(albedo,vec3(.299,.587,.114))),albedo,1.28);
   #ifndef LITE
   vec3 bump=texture2D(uNormal,vUV).rgb*2.-1.;
   n=normalize(n+vec3(bump.x,0.,bump.y)*.24);
   #endif
   float greenery=smoothstep(.01,.11,albedo.g-albedo.b)*smoothstep(.43,.85,n.y);
   albedo*=mix(vec3(1.03,1.04,1.06),vec3(.83,1.03,.78),greenery);
   float detail=noise(vPos.xz*.09)-.5;
   albedo*=1.+detail*.16*(1.-smoothstep(500.,2300.,d));
   c*=albedo;
   // Use the island atlas for broad terrain features, adding relief at
   // aircraft scale without projecting city streets onto remote slopes.
   float wild=smoothstep(115.,315.,vPos.y);
   if(wild>0.&&vMat<2.1){
    float ravine=noise(vPos.xz*.0055+.015*vPos.y);
    float grove=noise(vPos.zx*.056+.35*ravine);
    float alpine=smoothstep(.64,.94,n.y+ravine*.13-.065);
    vec3 stone=mix(vec3(.29,.265,.245),vec3(.64,.58,.51),ravine);
    vec3 forest=mix(vec3(.063,.20,.135),vec3(.51,.58,.26),ravine);
    vec3 relief=mix(stone,forest,alpine)*(.8+.33*grove+.27*detail);
    c=mix(c,relief*vColor,wild*.69);
   }
   // Reintroduce street-scale detail on the flat southern districts.
   float urban=(1.-smoothstep(3000.,4150.,length((vPos.xz-vec2(790.,-2220.))*vec2(1.,1.53))))*(1.-smoothstep(90.,210.,vPos.y));
   if(urban>.001&&n.y>.55&&vMat<2.1&&d<3400.){
    vec2 pixel=mat2(.866,.5,-.5,.866)*vPos.xz;
    vec2 block=vec2(115.,163.);
    vec2 cell=mod(pixel+block*.5,block)-block*.5;
    float edge=min(abs(cell.x),abs(cell.y));
    float along=abs(cell.x)<abs(cell.y)?pixel.y:pixel.x;
    float variation=hash(floor(pixel/vec2(21.,28.)));
    vec3 pavement=mix(vec3(.49,.50,.49),vec3(.72,.68,.60),variation);
    vec3 lawn=vec3(.33,.43,.23)*(.86+.32*noise(pixel*.08));
    vec3 lot=mix(pavement,lawn,smoothstep(.035,.14,albedo.g-albedo.b));
    float curb=1.-smoothstep(8.,8.7,edge);
    float asphalt=1.-smoothstep(6.,6.6,edge);
    lot=mix(lot,vec3(.73,.71,.66),curb);
    vec3 road=vec3(.225,.244,.26)+.04*detail;
    float junction=max(abs(cell.x),abs(cell.y));
    float through=smoothstep(7.4,8.,junction);
    float mark=(1.-smoothstep(.055,.14,abs(edge-.15)))*through;
    float close=1.-smoothstep(150.,590.,d);
    #ifndef LITE
    road+=.045*close*(hash(floor(pixel*6.))-.5);
    road-=.035*close*(1.-smoothstep(.08,.41,abs(mod(edge,3.)-.9)));
    float crosswalk=step(7.6,junction)*step(junction,10.3)*step(.43,fract(edge*.96));
    road+=vec3(.49)*crosswalk*close;
    road+=vec3(.54)*step(11.,junction)*step(junction,11.35)*close;
    lot*=1.-.16*step(.954,fract(along/2.))*close;
    #endif
    road+=mark*vec3(.53,.40,.17)*close;
    road+=vec3(.48)*close*through*(1.-smoothstep(.08,.31,abs(edge-3.)))*step(.64,fract(along*.13));
    road+=vec3(.5)*close*through*(1.-smoothstep(.1,.31,abs(edge-5.8)));
    lot=mix(lot,road,asphalt);
    float weight=urban*smoothstep(.61,.93,n.y)*(1.-smoothstep(1550.,3400.,d));
    c=mix(c,lot*vColor,weight*(.64+.34*curb));
   }
   if(vPos.y< -12.)c=mix(c,vec3(.74,.68,.54)*(.94+.09*detail),smoothstep(12.,18.,-vPos.y));
   c*=1.-.34*texture2D(uShadow,(vPos.xz+vec2(6505.,14005.))/vec2(12000.,16000.)).r;

   #ifdef FLAT_NORMALS
   vec3 face=normalize(cross(dFdx(vPos),dFdy(vPos)));
   if(vPos.z> -4400.&&vPos.y> -9.&&vPos.y<430.&&vPos.x> -1500.){
    if(abs(face.y)<.48){
     n=face;
     float tint=hash(floor(vec2(dot(n.xz,vPos.xz)*.15,atan(n.x,n.z)*16.)));
     c=mix(c,mix(vec3(.28,.42,.52),vec3(.91,.79,.62),tint)*vColor,.68);
    }else if(vMat>2.1){
     vec2 roof=mat2(.866,.5,-.5,.866)*vPos.xz;
     vec2 grid=fract(roof/18.);
     float unit=step(.66,grid.x)*step(.63,grid.y)*step(.43,hash(floor(roof/18.)));
     float panel=step(.975,max(grid.x,grid.y));
     float type=hash(vec2(floor(vPos.y*.4),floor(vPos.y*.12)));
     vec3 roofColor=mix(vec3(.34,.37,.39),vec3(.83,.8,.73),type);
     if(face.y<.985&&vPos.y<75.)roofColor=vec3(.62,.33,.22);
     c=mix(c,roofColor*vColor,.94);
     c*=1.-(.25*unit+.09*panel)*(1.-smoothstep(450.,1500.,d));
    }
   }
   #endif
  }else if(vMat>4.5){
   if(n.y<0.)n=-n;
   float leaves=noise(vPos.xz*2.2+vPos.y*.67);
   c*=.77+.53*leaves;
  }else if(vMat>3.5){
   c*=.96+.09*noise(vPos.xz*1.9)+.045*noise(vPos.xz*.15);
  }else if(uTextured>.5)c*=texture2D(uTexture,fract(vUV)).rgb;
  if(vMat>.5&&vMat<2.5&&abs(n.y)<.48&&vPos.y<550.&&vPos.z> -4450.){
   vec2 wall=normalize(vec2(n.z,-n.x));
   vec2 uv=vec2(dot(vPos.xz,wall),vPos.y)/vec2(3.35,3.6);
   vec2 cell=fract(uv);
   float style=hash(floor(vec2(dot(vPos.xz,n.xz)*.12,atan(n.z,n.x)*8.)));
   float curtain=step(1.16,vMat)*(1.-step(1.5,vMat));
   float tower=max(curtain,step(.52,style)*step(32.,vPos.y));
   float inset=mix(.13,.036,tower);
   float win=step(inset,cell.x)*step(cell.x,1.-inset)*step(.17,cell.y)*step(cell.y,.91);
   float blind=hash(floor(uv));
   float reflection=pow(1.-max(0.,dot(eye,n)),3.);
   vec3 glass=mix(vec3(.095,.18,.22),vec3(.38,.54,.64),.58*blind+.26*cell.y);
   glass+=reflection*.23+vec3(.17,.15,.1)*step(.91,blind);
   emission=win*step(.64,blind)*(1.-uDay)*.94;
   emission=mix(emission,step(.68,hash(floor(uv/vec2(4.,2.))))*.48*(1.-uDay),smoothstep(440.,1020.,d));
   glass=mix(glass,mix(vec3(1.,.71,.34),vec3(.75,.9,1.),step(.8,blind)),emission);
   glass+=.16*pow(max(0.,dot(reflect(-eye,n),sun)),24.);
   vec3 frame=mix(vec3(.78,.73,.65),vec3(.34,.4,.44),style);
   frame*=.77+.23*step(.11,cell.y);
   vec3 facade=mix(frame,glass,win);
   facade*=1.-.33*step(.87,cell.y)*step(cell.y,.94);
   facade+=vec3(.11)*step(.974,cell.y);
   // Suppress sub-pixel window patterns before they shimmer in a banking turn.
   float farWall=smoothstep(305.,1160.,d);
   #ifdef FLAT_NORMALS
   farWall=max(farWall,smoothstep(.22,.71,max(fwidth(uv.x),fwidth(uv.y))));
   #endif
   // Keep larger structural bands and reflected sky readable beyond individual windows.
   vec3 distant=mix(frame,vec3(.18,.32,.43),.48+.34*style);
   float bands=smoothstep(.7,.9,cos(uv.y*1.047));
   float mullions=smoothstep(.67,.95,cos(uv.x*1.256));
   distant*=1.-(.14*bands+.1*mullions)*(1.-smoothstep(1100.,2500.,d));
   distant+=vec3(.10,.14,.17)*smoothstep(35.,350.,vPos.y);
   if(curtain>.5){
    vec3 ray=reflect(-eye,n);
    float skyline=smoothstep(-.15,.60,ray.y+.1*sin(ray.x*19.+ray.z*14.));
    vec3 reflected=mix(vec3(.115,.205,.265),vec3(.51,.745,.875),skyline);
    reflected+=.11*noise(ray.xz*5.+ray.y*3.5)+.17*reflection;
    float panel=mix(.79+.15*blind,.865,farWall);
    vec3 curtainGlass=mix(reflected,c,.34)*panel;
    float mullion=1.-smoothstep(.027,.065,min(cell.x,1.-cell.x));
    float sill=1.-smoothstep(.07,.18,min(cell.y,1.-cell.y));
    curtainGlass=mix(curtainGlass,frame*.68,(.7*mullion+.28*sill)*(1.-farWall));
    curtainGlass*=1.-.15*bands*(1.-smoothstep(760.,2100.,d));
    curtainGlass+=vec3(.42,.33,.22)*pow(max(0.,dot(ray,sun)),48.);
    c=mix(curtainGlass,glass,emission);
   }else c=mix(c,mix(facade,distant,farWall),.88);
  }
  float light=max(dot(n,sun),0.);
  #ifndef LITE
  // Trace toward the current sun through a compact district height atlas.
  if(vPos.y<420.&&vPos.z> -4100.&&vPos.z<950.&&abs(vPos.x)<1110.&&d<2600.){
   vec3 start=vPos+n*4.;
   float shade=0.;
   for(int i=1;i<=9;i++){
    float stepNo=float(i);
    vec3 p=start+sun*stepNo*stepNo*5.;
    vec2 tex=(p.xz+vec2(1280.,4100.))/vec2(2560.,5120.);
    float top=texture2D(uDistrict,tex).r*510.;
    if(top>1.&&p.y<top&&min(tex.x,tex.y)>0.&&max(tex.x,tex.y)<1.){shade=1.;break;}
   }
   light*=1.-.9*shade;
   c*=1.-.16*shade;
  }
  #endif
  vec3 base=c;
  c*=vec3(.59,.66,.73)+light*vec3(.59,.53,.44);
  if(vMat<.5&&(uTextured>.5||vMat>.15)){
   if(dot(n,eye)<0.)n=-n;
   float rough=clamp(.30+.19*base.r,.27,.58);
   c=surface(base,n,eye,sun,.52,rough);
  }
  // Contact shadow under the fuselage and wings on approach and departure.
  float agl=uJet.y-vPos.y;
  if(agl>0.&&agl<75.&&d<180.&&uTextured<.5){
   vec2 delta=vPos.xz-uJet.xz+sun.xz*(agl/sun.y);
   float a=cos(uJet.w),b=sin(uJet.w);
   vec2 q=mat2(a,-b,b,a)*delta;
   float blob=min(length(q*vec2(.88,.20)),length((q-vec2(0.,.55))*vec2(.24,.79)));
   c*=1.-.56*(1.-smoothstep(.62,1.2+agl*.04,blob))*(1.-agl/75.);
  }
 }
 c*=mix(mix(vec3(.22,.31,.49),vec3(1.),uDay),vec3(1.25),emission);
 float fog=1.-exp(-d*.000134-d*d*.000000007);
 #ifdef LITE
 fog=max(fog,smoothstep(4450.,7350.,d));
 #endif
 vec3 haze=mix(vec3(.69,.83,.94),vec3(.99,.89,.73),pow(max(0.,dot(-eye,sun)),4.));
 haze=mix(vec3(.095,.15,.265),haze,uDay);
 haze=mix(haze,vec3(1.,.57,.32),.54*(1.-abs(2.*uDay-1.)));
 gl_FragColor=vec4(mix(c,haze,fog),sea?1.-uReflect*.5:1.);
}
`;
 let shader=(type,src)=>{let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
 let pr=this.pr=gl.createProgram();gl.attachShader(pr,shader(gl.VERTEX_SHADER,vs));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
 gl.vertexAttrib4f(gl.getAttribLocation(pr,'aSite'),0,0,0,0);this.attrs=['aPos','aNormal','aColor','aMat','aUV'].map(n=>gl.getAttribLocation(pr,n));this.uni=Object.fromEntries(['uCoast','uDistrict','uSun','uDay','uReflect','uVP','uModel','uEye','uJet','uTexture','uTextured','uNormal','uTime','uShadow'].map(n=>[n,gl.getUniformLocation(pr,n)]));gl.enable(gl.DEPTH_TEST);const sky=new Mesh();sky.box(0,-17000,0,34000,34000,34000,'#ffffff',7);
 this.lens=low?null:lens(gl);this.sky=this.upload(sky);this.white=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.white);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 }
 upload(m){let gl=this.gl,b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.v),gl.STATIC_DRAW);return {b,count:m.v.length/12}}
 begin(eye,target,up,fov,jet){let gl=this.gl,c=this.canvas,dpr=Math.min(devicePixelRatio||1,this.low?1:1.75)*this.resScale,scale=Math.min(dpr,Math.sqrt((this.low?1152000:3500000)/Math.max(1,c.clientWidth*c.clientHeight))),w=Math.max(1,Math.round(c.clientWidth*scale)),h=Math.max(1,Math.round(c.clientHeight*scale));if(c.width!==w||c.height!==h){c.width=w;c.height=h}this.composite=this.resScale>.72&&this.lens?.start(w,h);
 this.fov=fov||PI/3;this.jet=jet;this.view=view(eye,target,up);
 const time=this.clock??performance.now()/1000;
 const phase=this.light==='night'?PI:this.light==='day'?0:this.light==='sunset'?PI/2:time*.009;
 this.day=Math.max(0,Math.min(1,.5+cos(phase)*.83));
 this.sun=[-.84*cos(phase*.8),.1+.77*Math.abs(cos(phase)),.41+sin(phase*.8)*.68];
 gl.uniform3fv(this.uni.uSun,this.sun);gl.uniform1f(this.uni.uDay,this.day);
 gl.uniform1f(this.uni.uReflect,this.composite?1:0);gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);this.vp=mul(perspective(w/h,fov),this.view);this.updatePlanes();gl.uniformMatrix4fv(this.uni.uVP,false,this.vp);gl.uniform3fv(this.uni.uEye,eye);gl.uniform4f(this.uni.uJet,jet?.x||0,jet?.y??5000,jet?.z||0,jet?.h||0);this.eye=eye;gl.uniform1f(this.uni.uTime,performance.now()/1000);gl.uniform1i(this.uni.uNormal,1);gl.uniform1i(this.uni.uCoast,4);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.coast||this.white);gl.uniform1i(this.uni.uDistrict,3);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.district||this.white);gl.uniform1i(this.uni.uShadow,2);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.shadow||this.white);gl.activeTexture(gl.TEXTURE0)}
 end(){if(this.composite)this.lens.end(this,this.fov,this.jet,this.view)}
 drawSky(){this.draw(this.sky,transform(...this.eye))}
 visible({x,y,z,radius}){
  const planes=this.planes;
  for(let i=0;i<24;i+=4)if(planes[i]*x+planes[i+1]*y+planes[i+2]*z+planes[i+3]<-radius)return false;
  return true
 }
 updatePlanes(){
  const m=this.vp,p=this.planes??=new Float32Array(24);
  let i=0;
  for(const k of [0,1,2])for(const sign of [-1,1]){
   const a=m[3]+sign*m[k],b=m[7]+sign*m[k+4],c=m[11]+sign*m[k+8];
   const len=Math.hypot(a,b,c);
   p[i++]=a/len;p[i++]=b/len;p[i++]=c/len;p[i++]=(m[15]+sign*m[12+k])/len
  }
  return true
 }
 project(x,y,z){
  const m=this.vp,w=m[3]*x+m[7]*y+m[11]*z+m[15];
  if(w<=0)return null;
  return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w,(m[1]*x+m[5]*y+m[9]*z+m[13])/w,w]
 }
 uploadIndexed(vertices,indices){let gl=this.gl,b=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);return {b,ib,count:indices.length}}
 setDistrict(bytes){
  if(this.low)return;
  const gl=this.gl;
  this.district=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.district);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,512,1024,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,bytes);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 }
 setCoast(bytes){
  const gl=this.gl;
  this.coast=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.coast);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,1600,1600,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,bytes);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 }
 setShadows(bytes){
  const gl=this.gl;
  this.shadow=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.shadow);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,1200,1600,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,bytes);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 }
 texture(bitmap,mipmap=false,isNormal=false){let gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);if(mipmap||(!this.low&&!(bitmap.width&(bitmap.width-1))&&!(bitmap.height&(bitmap.height-1)))){if(mipmap&&!this.low)t=upscale(gl,t,bitmap.width,bitmap.height,isNormal);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const ext=gl.getExtension("EXT_texture_filter_anisotropic");if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))}return t}
 draw(mesh,model=transform(),instances=null){if(mesh.parts){for(let part of mesh.parts)this.draw(part,model);return}let gl=this.gl;gl.uniform1f(this.uni.uTextured,mesh.texture?1:0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mesh.normal||this.white);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,mesh.texture||this.white);gl.uniform1i(this.uni.uTexture,0);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);let off=0;[3,3,3,1,2].forEach((size,i)=>{gl.enableVertexAttribArray(this.attrs[i]);gl.vertexAttribPointer(this.attrs[i],size,gl.FLOAT,false,48,off*4);off+=size});gl.uniformMatrix4fv(this.uni.uModel,false,model);if(instances)instances.ext.drawArraysInstancedANGLE(gl.TRIANGLES,0,mesh.count,instances.count);else if(mesh.ib){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ib);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0)}else gl.drawArrays(gl.TRIANGLES,0,mesh.count)}
}
