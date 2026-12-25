// One GPU pass per atlas. Reconstruct fine edges from neighboring texels before mip generation.
export function upscale(gl,source,width,height,isNormal){
 const w=width*2,h=height*2;
 if(Math.max(w,h)>gl.getParameter(gl.MAX_TEXTURE_SIZE))return source;
 const old=gl.getParameter(gl.CURRENT_PROGRAM),fb=gl.createFramebuffer(),out=gl.createTexture();
 const program=gl.createProgram(),buffer=gl.createBuffer();
 let ok=false,loc=-1;
 try{
  for(const [kind,src] of [[gl.VERTEX_SHADER,`attribute vec2 pos;varying vec2 uv;
   void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}`],
   [gl.FRAGMENT_SHADER,`precision highp float;varying vec2 uv;uniform sampler2D atlas;uniform vec2 pixel;
   void main(){
    vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
    vec3 c=texture2D(atlas,uv).rgb;
    vec3 a=texture2D(atlas,uv-x).rgb,b=texture2D(atlas,uv+x).rgb;
    vec3 e=texture2D(atlas,uv-y).rgb,f=texture2D(atlas,uv+y).rgb;
    vec3 lo=min(min(a,b),min(e,f)),hi=max(max(a,b),max(e,f));
    vec3 sharpened=c+.57*(c-(a+b+e+f)*.25);
    vec3 result=clamp(sharpened,min(c,lo)-.025,max(c,hi)+.025);
    ${isNormal?'result=normalize(result*2.-1.)*.5+.5;':''}
    gl_FragColor=vec4(result,1.);
   }`]]){
   const shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader);
   gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return source;
  gl.bindTexture(gl.TEXTURE_2D,out);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return source;
  gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D,source);gl.viewport(0,0,w,h);
  gl.uniform2f(gl.getUniformLocation(program,'pixel'),1/width,1/height);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  loc=gl.getAttribLocation(program,'pos');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.drawArrays(gl.TRIANGLES,0,3);ok=true;return out
 }finally{
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(old);
  if(loc>=0)gl.disableVertexAttribArray(loc);
  gl.deleteFramebuffer(fb);gl.deleteBuffer(buffer);gl.deleteProgram(program);
  gl.deleteTexture(ok?source:out);gl.bindTexture(gl.TEXTURE_2D,ok?out:source)
 }
}
