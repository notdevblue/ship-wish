import * as T from 'three';

// A real scene: the camera crosses a gantry built from meshes, not image layers.
globalThis.WishDock = function createDock(canvas) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ canvas, context });
  const scene = new T.Scene();
  scene.background = new T.Color(0x040913);
  const camera = new T.PerspectiveCamera(48, 1, .045, 290);
  scene.add(new T.HemisphereLight(0x98bded, 0x302319, 2.1));
  const sun = new T.DirectionalLight(0xffd2a0, 2.8);
  sun.position.set(7, 6, -18); scene.add(sun);
  const geometry = new T.BoxGeometry();
  const mat = (color, metalness = .3) => new T.MeshStandardMaterial({ color, metalness, roughness: .63 });
  const steel = mat(0x52647a), armor = mat(0x263140), black = mat(0x101927), trim = mat(0x9b7245), paint = mat(0xaf7c38);
  const amber = new T.MeshBasicMaterial({ color: 0xffae44 });
  const white = new T.MeshBasicMaterial({ color: 0xb8e4ff });
  const signal = new T.MeshBasicMaterial({ color: 0xffd386 });
  function box(x,y,z,w,h,d, m, group = scene) {
    const mesh = new T.Mesh(geometry,m); mesh.position.set(x,y,z);mesh.scale.set(w,h,d);group.add(mesh);return mesh;
  }
  function beam(a,b,w,m) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b), delta=end.clone().sub(start);
    const mid=start.addScaledVector(delta,.5);
    const obj=box(mid.x,mid.y,mid.z,w,delta.length(),w,m);
    obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  }
  for (const s of [-1,1]) {
    box(s*5,-.85,-13,1.18,1.25,31,steel);
    box(s*4.56,-.22,-13,.22,.13,31,trim);
    box(s*6.2,4,-13,.6,.53,30,armor);
    for(let z=2;z>=-28;z-=3.75) {
      box(s*5,-.18,z,1.12,.14,1.75,armor);
      box(s*4.42,-.09,z,.12,.075,.83,white);
      box(s*5.23,.35,z,.44,1.55,.71,steel);
      box(s*5.8,1.78,z,.52,4.6,.57,armor);
      beam([s*5.8,3.8,z],[s*5.8,-.5,z-3.75],.22,steel);
      box(s*6.04,3.35,z,.1,.33,.34,amber);
    }
  }
  for(const z of [-4.5,-13,-22,-28]) {
    box(0,4,z,12,.52,1.33,steel);
    box(0,3.66,z,10.4,.09,.2,white);
    box(0,3.29,z,2.85,.66,1.26,armor);
    box(0,3.03,z+.62,.95,.12,.095,signal);
    box(0,-2.1,z,10.75,.44,1.3,black);
  }
  const lock=new T.Group();lock.position.set(-2.7,-.7,-.42);scene.add(lock);
  box(0,0,0,2.5,.55,2.1,black,lock);
  box(0,.31,.12,2.28,.18,1.75,steel,lock);
  for(let j=0;j<8;j++) box(-.99+j*.28,.415,.7,.13,.028,.27,j%2?paint:black,lock).rotation.y=.48;
  const jaw=new T.Group();jaw.position.set(.2,.34,-.22);lock.add(jaw);
  box(.36,.32,0,1.37,.58,1.0,armor,jaw);
  box(.83,.49,0,.55,.31,1.02,steel,jaw);
  box(.77,.31,.515,.42,.062,.024,amber,jaw);
  box(.24,.67,0,1.25,.11,.2,trim,jaw);
  for(let i=0;i<5;i++) box(-.57+i*.24,.4,1,.11,.16,.075,steel,lock);
  const face=new T.PointLight(0xffab50,24,10,1.7);face.position.set(-2,1.1,1.4);scene.add(face);
  const blue=new T.PointLight(0x75b9ff,54,19,1.7);blue.position.set(1,2,-12);scene.add(blue);

  const planet=new T.Mesh(new T.SphereGeometry(31,48,32),new T.ShaderMaterial({vertexShader:`
    varying vec3 n; varying vec3 q; varying vec3 eye;
    void main(){q=normalize(position); n=normalize(normalMatrix*normal); vec4 pos=modelViewMatrix*vec4(position,1.);eye=-pos.xyz;gl_Position=projectionMatrix*pos;}`,
    fragmentShader:`
    varying vec3 n; varying vec3 q; varying vec3 eye;
    void main(){vec3 p=normalize(q); float day=smoothstep(-.24,.44,dot(p,normalize(vec3(-.4,.72,.3))));
    float rim=pow(1.-max(dot(normalize(n),normalize(eye)),0.),4.5);
    float folds=sin(p.x*18.+sin(p.z*17.)*2.4)+sin(p.y*44.+cos(p.x*27.)*2.3)*.48+sin(dot(p,vec3(73.,54.,48.)))*.16;
    float cloud=smoothstep(.34,1.28,folds); vec3 sea=mix(vec3(.012,.039,.082),vec3(.14,.32,.48),cloud);
    vec3 c=sea*(.18+.95*day)+vec3(.12,.46,.8)*rim*(.28+.62*day);gl_FragColor=vec4(c,1.);}` }));
  planet.position.set(21,-31,-57);scene.add(planet);
  let seed=527;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const stars=[];
  for(let i=0;i<720;i++) {const a=random()*Math.PI*2,b=random()*2-1,r=Math.sqrt(1-b*b)*160;stars.push(Math.cos(a)*r,b*160,Math.sin(a)*r);}
  const starGeo=new T.BufferGeometry(); starGeo.setAttribute('position',new T.Float32BufferAttribute(stars,3));
  scene.add(new T.Points(starGeo,new T.PointsMaterial({color:0x99b6cf,size:1.15,sizeAttenuation:false,transparent:true,opacity:.82})));
  const trace=new T.Group();scene.add(trace);
  for(let i=0;i<9;i++) box(0,0,-5-i*1.05,.037,.037,.92,signal,trace);

  const look=new T.Vector3();
  const clamp=T.MathUtils.clamp;
  const mix=T.MathUtils.lerp;
  const smooth=(a,b,t)=>{const p=clamp((t-a)/(b-a),0,1);return p*p*(3-2*p);};
  let w=0,h=0;
  function render(t, tier, color) {
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height) return;
    if(w!==width||h!==height) {
      w=width; h=height;
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,h>w?1.15:1.5,Math.sqrt(1400000/(w*h))));
      renderer.setSize(w,h,false); camera.aspect=w/h;
    }
    const tall=h>w;
    const rare=tier===5;
    const wideAt=rare?.62:.30;
    jaw.position.x=.2-.44*smooth(.07,.45,t);jaw.rotation.z=.56*smooth(.07,.45,t);
    signal.color.set(t<wideAt ? 0x586e83 : color);
    trace.visible=t>=wideAt;
    trace.position.set(.9,.8,-(t-wideAt)*17);
    if(t<wideAt) {
      const m=smooth(0,wideAt,t);
      camera.fov=tall?58:43;camera.position.set(mix(-1.20,-1.47,m),mix(.70,.56,m),mix(1.72,1.30,m));
      look.set(-2.28,-.19,-.18);
    } else if(t<1.37 || !rare) {
      const m=smooth(wideAt,rare?1.37:1.17,t);
      camera.fov=tall?75:51;camera.position.set(mix(tall?1:10.5,tall?.9:7.6,m),mix(7.2,4.8,m),mix(10.2,5.2,m));
      look.set(tall?1.8:1.4,-.9,-16.5);
    } else {
      const m=smooth(1.37,2.25,t);
      camera.fov=tall?72:64;camera.position.set(mix(3.3,.87,m),mix(3.03,3.41,m),mix(2.5,-11.7,m));
      look.set(mix(.5,.07,m),mix(2.9,3.76,m),mix(-9,-19,m));
    }
    camera.updateProjectionMatrix();camera.lookAt(look);renderer.render(scene,camera);
  }
  return {render, warm(tier,color) { render(0,tier,color); context.finish(); },
    healthy:()=>!context.isContextLost()};
};
