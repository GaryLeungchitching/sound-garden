vquad="""
#version 330
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(2.*uv-1.,0.,1.);
}
"""
common="""
#version 330
in vec2 uv;
out vec4 frag;
uniform float time;
#define S(a,b,x) smoothstep(float(a),float(b),x)
#define T time
#define PI 3.14159265
float hash(vec2 v){
 vec3 a=fract(v.xyx*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float glow(float v){return exp(-max(0.,v));}
float sq(float v){return v*v;}
vec3 w=vec3(1.,.96,.89),warm=vec3(1.,.48,.19),iris=vec3(.46,.48,1.),blue=vec3(.34,.77,1.);
float pulse(vec2 p,float r,float k){return glow(abs(length(p)-r)*k);}
"""
field=common+"""
uniform sampler2D speech;
uniform float level,frequency;
uniform vec2 origin;
float noiseDust(vec2 x,float d){
 vec2 st=(x+vec2(sin(time*.66+d)*.058,.024*time)*(d*1.6+.2))*d;
 vec2 cell=floor(st);
 float val=hash(cell);
 vec2 f=fract(st)-.14-.72*vec2(val,hash(cell+1.2));
 float a=glow(length(f)*mix(56.,135.,val));
 return a*(.72+.61*sin(10.*val+time*1.74+d))*(.3+val);
}
vec3 sound(vec2 p,float strength,float speed,float t){
 vec3 sum=vec3(0.);
 float x=p.x;
 float env=pow(max(0.,1.-x*x),2.4);
 float theta=x*speed-t*4.1;
 vec3 a=mix(blue,vec3(.96,.65,1.),.42+x*.56);
 a=mix(a,warm,S(.05,.93,x));
 for(int i=0;i<11;i++){
  float f=float(i)-5.;
  float phi=theta+f*.035+.41*sin(x*5.+t-f*.16);
  float y=env*(sin(phi)+.29*sin(phi*1.99-t*.65)+.12*cos(phi*3.1+.46*t))*strength;
  y+=env*f*.017*strength*(.9+sin(x*9.+t));
  float dist=abs(p.y-y)/(1.+.22*env*speed*strength*abs(cos(phi)));
  sum+=(a+vec3(.1))*(glow(dist*795.)*.62+glow(dist*115.)*.069+glow(dist*20.)*.014)*(.46+.54*cos(f*.29))*(1.-S(.70,1.,abs(x)));
 }
 return sum;
}
void main(){
 vec2 p=(uv-.5)*vec2(1920.,1080.)/540.;
 vec2 o=origin/540.;
 float r=length(p-o);
 vec3 col=vec3(.002,.004,.011);
 float d=noiseDust(p,4.1)+noiseDust(p,7.3)+noiseDust(p,2.1)*.52;
 col+=d*mix(blue,warm,uv.x)*(.10+.4*S(3.8,5.4,T));
 if(T<4.85){
  float env=texture(speech,vec2(clamp((T-.21)/2.422,.0,1.),.5)).r;
  float tail=(1.-S(2.42,3.06,T));
  float k=tail*(.105+.24*env);
  float width=1.47-.35*S(2.45,2.97,T)-1.125*S(3.62,4.32,T);
  if(width>.001&&abs(p.x)<width)col+=sound(vec2(p.x/width,p.y),k,11.+env*7.,T)*S(0.,.29,T);
  col+=vec3(.038,.059,.1)*glow(length(p*vec2(.76,1.85))*2.6)*tail;
 }
 if(T>3.55&&T<14.){
  float seed=S(3.59,4.2,T)*(1.-S(4.85,5.64,T));
  col+=(warm*.4+w*.7)*(glow(r*31.)*2.+glow(r*4.)*.29+glow(abs(p.y-o.y)*317.+r*3.)*.28)*seed;
  float boom=(T-4.02)*.83;
  col+=warm*pulse(p-o,boom,70.)*.24*(1.-S(4.2,5.2,T));
  col+=vec3(.068,.074,.18)*glow(r*2.2)*S(4.,5.,T);
  col+=mix(vec3(.19,.057,.025),vec3(.15,.04,.17),S(8.85,10.7,T))*glow(r*r*1.68)*S(4.,6.,T);
  if(T>=7.&&T<11.){
    vec2 coord=vec2((p.x+.89)/.545,p.y+.253);
    if(abs(coord.x)<1.)col+=sound(coord,.045+.091*level,7.+frequency*11.,T)*.72;
  }
 }
 if(T>=26.){
  float v=S(26.,27.,T)*(1.-S(28.8,30.,T));
  col+=mix(blue,iris,uv.x)*glow(3.8*length(p-vec2(0,.32)))*.15*v;
 }
 frag=vec4(col,1.);
}
"""
dustVs="""
#version 330
in vec4 pos;
out vec4 tc;
uniform float time,scale;
uniform vec2 origin;
void main(){
 float a=pos.x*6.2832+time*.19;
 float r=pos.y;
 float life=fract(pos.w+time*.229);
 float bloom=smoothstep(4.06,5.8,time);
 float vel=.054+pos.z*.093;
 vec2 pt=vec2(cos(a),sin(a))*(r*scale*1.34+23.)*bloom;
 pt.y+=90.*life*pos.y;
 pt+=origin;
 float size=(2.+pos.z*5.)*(.56+.44*sin(time*3.+pos.x*173.))+.65;
 float lum=.22+.85*pos.z*pos.z;
 tc=vec4(mix(vec3(.6,.7,1.),vec3(1.,.72,.38),pos.w),lum*sin(life*3.14159)*bloom);
 gl_PointSize=size;
 gl_Position=vec4(pt/vec2(960.,540.),0.,1.);
}
"""
dustFs="""
#version 330
in vec4 tc;
out vec4 frag;
void main(){float r=length(gl_PointCoord-.5);frag=vec4(tc.rgb*tc.a*exp(-r*r*24.),0.);}
"""
blur=common+"""
uniform sampler2D pic;
uniform vec2 dir;
void main(){
 vec3 col=texture(pic,uv).rgb*.227027;
 for(float j=-1.;j<2.;j+=2.){
  col+=texture(pic,uv+dir*1.384615*j).rgb*.316216;
  col+=texture(pic,uv+dir*3.230769*j).rgb*.07027;
 }
 frag=vec4(col,1.);
}
"""
post=common+"""
uniform sampler2D pic,halo,veil;
void main(){
 vec3 src=texture(pic,uv).rgb;
 vec3 mid=texture(halo,uv).rgb;
 vec3 soft=texture(veil,uv).rgb;
 vec3 col=src+.19*mid*mid+.165*soft;
 col=1.07*(1.-exp(-col*1.36));
 if(T>=11.&&T<14.)col*=mix(.122,1.,S(.04,.57,uv.x));
 col*=1.-.23*dot(uv-.5,uv-.5);
 col+=.007*(hash(gl_FragCoord.xy+sin(T))-.5);
 frag=vec4(col,1.);
}
"""
