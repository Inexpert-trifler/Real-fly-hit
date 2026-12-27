// Shared lighting functions for the WebGL 1 material program.
export const environment=`
float cloudField(vec3 p){
 vec2 u=p.xz+vec2(.24,-.37)*p.y;
 float f=noise(u)*.57+noise(u*2.19+p.y*.72)*.27+noise(u*4.8-p.y)*.12;
 return smoothstep(.50,.74,f+.055*noise(u*10.)) * max(0.,1.-abs(p.y)*1.08);
}
vec3 skyColor(vec3 ray,vec3 sun){
 float altitude=max(ray.y,0.),solar=max(dot(ray,sun),0.);
 float sunset=1.-abs(uDay*2.-1.);
 vec3 horizon=mix(vec3(.095,.15,.265),vec3(.69,.83,.94),uDay);
 horizon=mix(horizon,vec3(1.,.53,.29),sunset*(.45+.55*solar));
 vec3 sky=mix(horizon,mix(vec3(.018,.033,.09),vec3(.036,.30,.655),uDay),1.-exp(-3.65*altitude));
 vec2 motion=vec2(uTime*.008,uTime*.001);
 float trans=1.;
 #ifndef LITE
 if(ray.y>.018){
  vec3 radiance=vec3(0.);
  float span=1./max(.025,ray.y);
  for(int i=0;i<8;i++){
   float h=float(i)*.25-.875;
   vec2 q=(uEye.xz+ray.xz*span*(2430.+h*240.-uEye.y))*.00041+motion;
   float den=cloudField(vec3(q.x,h,q.y));
   float opacity=1.-exp(-den*.51*min(span,2.1));
   vec3 light=mix(vec3(.64,.735,.805),vec3(1.04,1.01,.99),clamp(.68+.37*h-.29*den+.4*pow(solar,8.),0.,1.));
   radiance+=trans*opacity*light;trans*=1.-opacity;
   if(trans<.04)break;
  }
  sky=mix(sky,sky*trans+radiance*mix(vec3(.19,.25,.39),vec3(1.),uDay),smoothstep(.04,.22,altitude));
 }
 #else
 vec2 uv=ray.xz*2.6/(altitude+.075)+motion;
 float cloud=smoothstep(.48,.76,noise(uv)*.66+noise(uv*2.2)*.34)*smoothstep(.02,.19,altitude);
 sky=mix(sky,vec3(.88,.93,.99)*(.27+.73*uDay),cloud*.87);
 #endif
 float star=step(.9984,hash(floor(ray.xz/max(.1,ray.y)*530.)))*smoothstep(.08,.42,ray.y);
 sky+=star*(1.-smoothstep(.0,.35,uDay))*.68;
 sky+=mix(vec3(.47,.68,1.),vec3(1.,.8,.52),uDay)*trans*(.29*pow(solar,16.)+.63*pow(solar,420.)+smoothstep(.9997,.99995,solar));
 return sky;
}
vec3 ocean(vec3 eye,vec3 sun){
 vec2 slope=vec2(0.);
 // Deep water dispersion with a spread of wavelengths and directions.
 float dist=length(uEye-vPos);
 #ifdef LITE
 const int waves=4;
 #else
 const int waves=7;
 #endif
 for(int i=0;i<waves;i++){
  float k=.063*pow(1.87,float(i)),a=2.4*float(i);
  vec2 dir=normalize(vec2(.63+cos(a),sin(a)+.33));
  slope+=dir*cos(k*dot(vPos.xz,dir)+sqrt(9.81*k)*uTime+a)*(.043/(1.+.13*float(i)))*(1.-smoothstep(.65,3.,dist*.001*k));
 }
 vec2 q=vPos.xz*.016;
 float rip=noise(q+uTime*.09)+.35*noise(q*5.-uTime*.22);
 float fine=1.-smoothstep(200.,1700.,dist);
 vec3 waterN=normalize(vec3(slope.x+.085*(rip-.65)*fine,1.,slope.y+.08*(noise(q*3.)-.5)*fine));
 float gleam=pow(max(0.,dot(reflect(-eye,waterN),sun)),130.);
 vec2 uv=(vPos.xz+vec2(16010.,22010.))/32000.;
 float shelf=texture2D(uCoast,uv).r;
 vec3 sea=mix(vec3(.018,.205,.323),vec3(.01,.475,.565),.15*rip+.51*noise(q*.048));
 sea=mix(sea,vec3(.055,.675,.665),shelf*(.55+(.44*rip)));
 sea+=vec3(.42,.46,.41)*smoothstep(.88,.998,shelf+.044*sin(uTime+vPos.x*.11)+.08*(rip-.64));
 return mix(sea,vec3(.6,.8,.90),.70*pow(1.-max(eye.y,0.),4.))+gleam*vec3(1.,.91,.67);
}
// GGX / Smith microfacets with Schlick Fresnel. Use category defaults where
// the source format has no metalness or roughness maps.
vec3 surface(vec3 base,vec3 n,vec3 v,vec3 l,float metal,float rough){
 vec3 h=normalize(v+l);
 float nv=max(dot(n,v),.001),nl=max(dot(n,l),0.),nh=max(dot(n,h),0.);
 float a=rough*rough,a2=a*a,k=pow(rough+1.,2.)*.125;
 float dg=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)+1.e-6);
 float vis=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
 vec3 f0=mix(vec3(.04),base,metal);
 vec3 F=f0+(1.-f0)*pow(1.-max(0.,dot(v,h)),5.);
 vec3 r=reflect(-v,n);
 vec3 env=mix(vec3(.19,.22,.23),vec3(.54,.73,.95),smoothstep(-.28,.22,r.y));
 return base*(.57+.43*nl)*(1.-.35*metal)+min(vec3(.9),F*dg*vis*nl)+env*(f0+(1.-f0)*pow(1.-nv,4.))*.5;
}
`;
