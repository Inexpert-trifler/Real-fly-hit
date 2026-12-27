// Optional single-pass compositor. Geometry still renders directly on devices
// without depth textures. The alpha channel marks reflective water.
const fragment=`precision highp float;
varying vec2 uv;
uniform sampler2D image,depth;
uniform vec2 pixel,solar,projection;
uniform vec3 up,jet;
uniform float speed,flare,vapor;
float zAt(vec2 p){return 1.2/(1.-texture2D(depth,p).x*.9999625);}
vec3 ray(vec2 p){return vec3((p*2.-1.)*projection,1.);}
float rand(vec3 p){return fract(sin(dot(p,vec3(12.45,41.93,91.32)))*4124.42);}
void main(){
 vec4 src=texture2D(image,uv);
 vec3 c=src.rgb;
 // Subpixel edge smoothing for rails, window grids and mesh wires.
 vec3 a=texture2D(image,uv+vec2(pixel.x,0.)).rgb;
 vec3 b=texture2D(image,uv-vec2(pixel.x,0.)).rgb;
 vec3 d=texture2D(image,uv+vec2(0.,pixel.y)).rgb;
 vec3 e=texture2D(image,uv-vec2(0.,pixel.y)).rgb;
 vec3 mean=(a+b+d+e)*.25;
 float edge=smoothstep(.12,.49,length(c-mean));
 c=mix(c,mean,edge*.43);
 float z=zAt(uv);
 vec3 P=ray(uv)*z;
 if(src.a<.8&&z<4600.){
  vec3 R=reflect(normalize(P),normalize(up+vec3(.016*cos(uv.y*720.),.017*sin(uv.y*420.),.01)));
  for(int i=1;i<=12;i++){
   float t=float(i);
   vec3 Q=P+R*t*t*max(1.,z*.006);
   vec2 q=(Q.xy/(Q.z*projection)+1.)*.5;
   if(Q.z<1.||min(q.x,q.y)<0.||max(q.x,q.y)>1.)break;
   float diff=Q.z-zAt(q);
   if(diff>0.&&diff<max(12.,Q.z*.11)){
    vec4 r=texture2D(image,q);
    if(r.a>.9)c=mix(c,r.rgb,.32*(1.-t/14.));
    break;
   }
  }
 }else if(z<740.){
  float ao=0.;
  for(int i=0;i<6;i++){
   float a=float(i)*2.4;
   float dz=z-zAt(uv+vec2(sin(a),cos(a))*pixel*(3.+float(i)));
   ao+=smoothstep(.015,.055,dz/z)*(1.-smoothstep(.075,.2,dz/z));
  }
  c*=1.-.034*ao;
 }
 if(speed>.01){
  vec2 offset=uv-.5;
  float amount=speed*smoothstep(.21,.72,length(offset));
  vec3 sum=vec3(0.);
  for(int i=1;i<=4;i++)sum+=texture2D(image,uv-offset*.008*amount*float(i)).rgb;
  c=mix(c,sum*.25,amount*.71);
 }
 if(flare>.01){
  vec2 delta=solar-uv;
  float shafts=0.;
  for(int i=0;i<9;i++){
   vec2 q=uv+delta*(.1*float(i)+.04);
   shafts+=step(12500.,zAt(q));
  }
  float line=exp(-abs(delta.y)*380.-abs(delta.x)*3.);
  c+=flare*(.008*shafts*max(0.,1.-length(delta)*1.6)*vec3(1.,.8,.51)+vec3(.24,.44,.62)*line*step(9000.,zAt(solar)));
 }
 // Integrate two ellipsoidal condensation volumes over the wing roots.
 if(vapor>.01&&abs(uv.x-.5)<.41){
  vec3 dir=normalize(P);
  float nearJet=dot(jet,dir);
  if(nearJet>0.&&nearJet<length(P)+5.&&length(dir*nearJet-jet)<7.){
   float optical=0.;
   for(int i=0;i<9;i++){
    float t=nearJet-4.+float(i);
    vec3 q=dir*t-jet;
    q.x=abs(q.x)-2.2;
    float density=max(0.,1.-length(q*vec3(.39,1.55,.33)));
    optical+=step(t,length(P))*density*(.14+.06*rand(floor(q*8.)));
   }
   c=mix(c,vec3(.92,.97,1.),min(.6,optical*vapor));
  }
 }
 c=clamp((c-.45)*1.04+.45,0.,1.);
 c*=1.-.13*dot(uv-.5,uv-.5);
 gl_FragColor=vec4(c,1.);
}`;
export function lens(gl){
 if(!gl.getExtension('WEBGL_depth_texture'))return;
 const pr=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,'attribute vec2 pos;varying vec2 uv;void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}'],[gl.FRAGMENT_SHADER,fragment]]){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn(gl.getShaderInfoLog(s));return}
  gl.attachShader(pr,s)
 }
 gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return;
 const buffer=gl.createBuffer(),attr=gl.getAttribLocation(pr,'pos');
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const fb=gl.createFramebuffer(),rgb=gl.createTexture(),depth=gl.createTexture();
 const u=Object.fromEntries('image depth pixel solar projection up jet speed flare vapor'.split(' ').map(k=>[k,gl.getUniformLocation(pr,k)]));
 let w,h,ok=false;
 return {
  start(W,H){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
   if(w!==W||h!==H){
    w=W;h=H;
    for(const tex of [rgb,depth]){
     gl.bindTexture(gl.TEXTURE_2D,tex);
     const format=tex===rgb?gl.RGBA:gl.DEPTH_COMPONENT;
     gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format,tex===rgb?gl.UNSIGNED_BYTE:gl.UNSIGNED_INT,null);
     for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,gl.CLAMP_TO_EDGE);
     for(const a of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,a,tex===rgb?gl.LINEAR:gl.NEAREST);
     gl.framebufferTexture2D(gl.FRAMEBUFFER,tex===rgb?gl.COLOR_ATTACHMENT0:gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0)
    }
    ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
   }
   if(!ok)gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   return ok
  },
  end(renderer,fov,jet,view){
   const s=renderer.sun,p=renderer.project(...renderer.eye.map((v,i)=>v+s[i]*9000));
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(pr);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,rgb);gl.uniform1i(u.image,0);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);gl.uniform1i(u.depth,1);
   const k=Math.tan(fov/2);
   gl.uniform2f(u.pixel,1/w,1/h);gl.uniform2f(u.projection,k*w/h,k);
   gl.uniform3f(u.up,view[4],view[5],-view[6]);
   const q=jet&&renderer.project(jet.x,jet.y,jet.z);
   if(q)gl.uniform3f(u.jet,q[0]*q[2]*k*w/h,q[1]*q[2]*k,q[2]);
   gl.uniform1f(u.vapor,q&&jet.view<2?Math.min(1,Math.max(0,(jet.load-3)/3)):0);
   gl.uniform1f(u.speed,Math.max(0,Math.min(1,((jet?.v||0)-155)/130)));
   gl.uniform1f(u.flare,p&&Math.max(Math.abs(p[0]),Math.abs(p[1]))<1?renderer.day:0);
   if(p)gl.uniform2f(u.solar,.5+p[0]*.5,.5+p[1]*.5);
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(attr);
   gl.activeTexture(gl.TEXTURE0);gl.enable(gl.DEPTH_TEST);gl.useProgram(renderer.pr)
  }
 }
}
