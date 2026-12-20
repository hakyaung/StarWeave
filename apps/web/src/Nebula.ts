import * as T from 'three'

// The density field is illustrative and is expressed in the local coordinates of a unit sphere.
export function nebulaVolume(low: boolean) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    uniforms: { phase: { value: 0 } },
    vertexShader: `
 varying vec3 point;
 varying vec3 eye;
 void main(){
   point=position;
   eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 varying vec3 point;
 varying vec3 eye;
 uniform float phase;
 float hash(vec3 p){
   p=fract(p*.1031);
   p+=dot(p,p.yzx+33.33);
   return fract((p.x+p.y)*p.z);
 }
 float noise(vec3 p){
   vec3 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   vec2 k=vec2(0.,1.);
   return mix(
    mix(mix(hash(i),hash(i+k.yxx),f.x),mix(hash(i+k.xyx),hash(i+k.yyx),f.x),f.y),
    mix(mix(hash(i+k.xxy),hash(i+k.yxy),f.x),mix(hash(i+k.xyy),hash(i+1.),f.x),f.y),
    f.z);
 }
 void main(){
   vec3 ray=normalize(point-eye);
   float b=dot(eye,ray);
   float root=sqrt(max(0.,b*b-dot(eye,eye)+1.));
   float start=max(0.,-b-root);
   const int count=${low ? 15 : 32};
   float ds=(-b+root-start)/float(count);
   vec3 color=vec3(0.);
   float transmission=1.;
   for(int i=0;i<count;i++){
     vec3 p=eye+ray*(start+ds*(float(i)+.5));
     vec3 q=p*3.5+vec3(0.,0.,.03*sin(phase));
     float n=noise(q)+.5*noise(2.3*q)+.25*noise(5.7*q);
     float density=clamp((n-.81)*4.,0.,1.)*(1.-smoothstep(.22,1.,length(p)));
     float alpha=1.-exp(-density*ds*3.5);
     vec3 emit=mix(vec3(.16,.38,1.),vec3(.96,.18,.49),smoothstep(-.7,.5,p.x+p.y));
     color+=transmission*alpha*emit;
     transmission*=1.-alpha;
   }
   gl_FragColor=vec4(color,1.-transmission);
 }`,
  })
  return new T.Mesh(new T.SphereGeometry(1, 48, 32), material)
}
