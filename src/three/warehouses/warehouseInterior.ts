import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';


type Slab = [centerX: number, centerZ: number, width: number, depth: number];

const names: Record<string, string> = {
  warehouse: 'Gudang utama', warehouse_main: 'Gudang utama',
  warehouse_nw: 'Gudang barat laut', warehouse_sw: 'Gudang barat daya',
  warehouse_ne: 'Gudang timur laut', warehouse_red: 'Gudang merah',
};

export function createInterior(building: THREE.Object3D, zone: string) {
  const slabs: Slab[] = building.userData.floorPlan;
  const [cx, cz, width, depth] = slabs[0];
  const room = new THREE.Group();
  room.position.y = building.userData.floorY;
  room.name = 'Warehouse cutaway';

  // Batch repeated details so even a full warehouse only needs a few draw calls.
  const boxGeo = new THREE.BoxGeometry();
  const bagGeo = new RoundedBoxGeometry(1, 1, 1, 1, .24);
  const wheelGeo = new THREE.CylinderGeometry(.5, .5, 1, 16).rotateZ(Math.PI / 2);
  const material = new THREE.MeshLambertMaterial({ color: 0xc5c5c5 });
  const batches = new Map<THREE.BufferGeometry, { matrix: THREE.Matrix4; color: THREE.Color }[]>();
  function part(color: number, x: number, y: number, z: number, w: number, h: number, d: number, geo: THREE.BufferGeometry = boxGeo) {
    if (!batches.has(geo)) batches.set(geo, []);
    batches.get(geo)!.push({ matrix: new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z), color: new THREE.Color(color) });
  }
  const ink = 0x24364a, blue = zone === 'warehouse_red' ? 0xaf4937 : 0x19557e;
  const yellow = 0xffbb28, white = 0xfff5dc;
  // Camera looks from the southwest. Leave the two near walls open.
  function wall(x: number, z: number, length: number, east: boolean) {
    function strip(along: number, y: number, inset: number, w: number, h: number, d: number, color: number) {
      if (east) part(color, x-inset, y, z+along, d,h,w);
      else part(color, x+along, y, z+inset, w,h,d);
    }
    strip(0,1.85,0,length,3.7,.2,0xc4d1d6);
    strip(0,.62,.025,length,1.24,.22,blue);
    strip(0,1.28,.04,length,.09,.23,yellow);
    strip(0,3.74,0,length+.12,.14,.32,ink);
    const bays = Math.max(1,Math.round(length/4));
    const step = length/bays;
    for (let i=0;i<=bays;i++) {
      const a = i*step-length/2;
      strip(a,1.85,.14,.15,3.7,.18,0x64788a);
      if (i === bays) break;
      strip(a+step/2,2.72,.12,step*.72,.91,.08,ink);
      for (const j of [-1,0,1]) strip(a+step/2+j*step*.22,2.72,.18,step*.2,.71,.05,0x86c9dc);
      strip(a+step/2,2.23,.2,step*.76,.08,.23,white);
    }
  }
  for (const [i,[x,z,w,d]] of slabs.entries()) {
    part(0x788698,x,-.27,z,w,.5,d);
    part(0xd9d7cc,x,-.02,z,w,.04,d);
    for (let j=2;j<w;j+=2) part(0xbcbeb9,x-w/2+j,.002,z,.024,.004,d);
    for (let j=2;j<d;j+=2) part(0xbcbeb9,x,.002,z-d/2+j,w,.004,.024);
    if (!i) wall(x,z-d/2,w,false);
    wall(x+w/2,z,d,true);
    // Safety markings around the perimeter and through the centre aisle.
    for (const side of [-1,1]) {
      part(yellow,x+side*(w/2-.55),.009,z,.1,.012,d-.7);
    }
    part(ink,x,-.28,z+d/2,w,.12,.03);
  }

  // Fire station on the back wall with twin extinguishers and a hose cabinet.
  const stationX = cx-width/2+1.55;
  const back = cz-depth/2;
  part(0xb73629,stationX,1.34,back+.24,1.25,1.45,.22);
  part(white,stationX,1.83,back+.36,.92,.19,.025);
  for (const side of [-1,1]) {
    const x = stationX+side*.28;
    part(ink,x,.54,back+.6,.41,1.03,.41,bagGeo);
    part(0xef482c,x,.57,back+.6,.42,.87,.42,bagGeo);
    part(white,x,.58,back+.82,.23,.28,.02);
    part(ink,x,1.14,back+.6,.31,.09,.09);
  }

  const meshes: THREE.InstancedMesh[] = [];
  function flush(parent: THREE.Object3D) {
    for (const [geo,items] of batches) {
      const mesh = new THREE.InstancedMesh(geo,material,items.length);
      items.forEach(({matrix,color},i) => { mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,color); });
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      meshes.push(mesh);
    }
    batches.clear();
  }
  flush(room);

  // Work in each wing's local coordinates. The long axis is the direction of travel.
  const lanes: THREE.Group[] = [];
  let count = 0;
  for (const [x,z,w,d] of slabs) {
    const length = Math.max(w,d), span = Math.min(w,d);
    if (span < 7) continue; // Keep the entrance vestibule clear.
    const wing = new THREE.Group();
    wing.position.set(x,0,z);
    if (w > d) wing.rotation.y = Math.PI/2;
    room.add(wing);

    const aisleCount = span >= 12 ? 2 : 1;
    const aisleWidth = 2.55;
    const rowWidth = (span-1.6-aisleCount*aisleWidth)/(aisleCount+1);
    const blocks = Math.max(2,Math.floor((length-1.8)/5.1));
    const pitch = (length-2.6+1.45)/blocks;
    const blockLength = pitch-1.45;
    const cols = Math.floor(rowWidth/.88);
    const rows = Math.floor(blockLength/.78);
    for (let i=0;i<=aisleCount;i++) {
      const u = -span/2+.8+rowWidth/2+i*(rowWidth+aisleWidth);
      for (let j=0;j<blocks;j++) {
        const v = (j-(blocks-1)/2)*pitch;
        const height = 5+(i+j)%3;
        const band = [0x127863,0x23558a,0xb46130][i];
        count++;
        part(0xaca89b,u,.02,v,rowWidth+.16,.02,blockLength+.16);
        part(0x89552d,u,.11,v,rowWidth,.16,blockLength);
        part(0xc48d51,u,.22,v,rowWidth,.07,blockLength);
        const bw = (rowWidth-.12)/cols, bd = (blockLength-.12)/rows;
        for (let k=0;k<height;k++) for (let a=0;a<cols;a++) for (let b=0;b<rows;b++) {
          // Interior bags are hidden behind the outer face of each stavel.
          if (k<height-1 && a>0 && a<cols-1 && b>0 && b<rows-1) continue;
          const bx = u+(a-(cols-1)/2)*bw, bz = v+(b-(rows-1)/2)*bd;
          const by = .41+k*.30;
          part(k%2 ? 0xe6cfaa : white,bx,by,bz,bw-.01,.32,bd-.01,bagGeo);
          if (k===height-1) part(band,bx,by+.16,bz,.12,.012,bd*.79);
          if (b===rows-1 || b===0) part(band,bx,by,bz,.12,.19,bd);
        }
      }
      if (i===aisleCount) break;
      const lane = new THREE.Group();
      lane.position.x = u+(rowWidth+aisleWidth)/2;
      lane.userData.length = length;
      wing.add(lane);
      lanes.push(lane);
      for (const side of [-1,1]) {
        for (let v=1;v<length-.8;v+=1.4)
          part(white,lane.position.x+side*1.09,.015,v-length/2,.085,.012,.9);
      }
    }
    flush(wing);
  }

  const movers = lanes.map((lane,index) => {
    const truck = new THREE.Group(), load = new THREE.Group(), forks = new THREE.Group();
    lane.add(truck,load);
    truck.add(forks);
    part(0x969590,0,.018,0,1.55,.02,2.45);
    part(yellow,0,.64,0,1.23,.85,1.94,bagGeo);
    part(ink,0,1.15,0,.68,.36,.43);
    part(ink,0,1.45,.25,.68,.74,.16);
    part(yellow,0,2.15,0,1.22,.13,1.52);
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        part(ink,side*.53,1.57,end*.64,.07,1.1,.07);
        part(0x202937,side*.62,.34,end*.65,.24,.65,.65,wheelGeo);
        part(0xc5cdd5,side*.75,.34,end*.65,.04,.29,.29,wheelGeo);
      }
      part(ink,side*.38,1.23,-1,.13,2.4,.15);
    }
    part(ink,0,2.38,-1,.91,.12,.16);

    flush(truck);
    for (const side of [-1,1]) part(ink,side*.32,.10,-1.69,.13,.075,1.12);
    flush(forks);
    for (const side of [-1,1]) part(0x754329,side*.54,.11,0,.1,.16,1.06);
    part(0xc18a4b,0,.22,0,1.24,.09,1.06);
    for (let h=0;h<3;h++) for (const side of [-1,1]) {
      part(white,side*.3,.4+h*.29,0,.59,.3,1,bagGeo);
      part(0x21836b,side*.3,.4+h*.29,0,.1,.31,.98,bagGeo);
    }
    flush(load);

    const length: number = lane.userData.length;
    const start = length/2-1.55, end = -length/2+3;
    const travel = (start-end)/1.9+1;
    const leg = travel+1.5;
    const ease = (t:number) => THREE.MathUtils.smoothstep(t,0,1);
    // Deliver, reverse empty, approach empty, then retrieve the same pallet.
    return (time:number) => {
      const cycle = (time + index*leg*.83) % (4*leg);
      const phase = Math.floor(cycle/leg), t = cycle%leg;
      const progress = ease(t/travel);
      truck.position.z = phase%2 ? end+(start-end)*progress : start+(end-start)*progress;
      const lift = ease((t-travel)/1.3);
      forks.position.y = .32 * [1-lift,0,lift,1][phase];
      load.position.set(0,forks.position.y,(phase===1 || phase===2 ? end : truck.position.z)-1.72);
    };
  });
  let time = 0;
  function update(dt:number) {
    time += Math.min(dt,.25);
    movers.forEach(move=>move(time));
  }
  update(0);
  // Isolate materials before fading. Other buildings share the original cladding.
  const shell = new Map<THREE.Material, THREE.Material>();
  const roof = new Map<THREE.Material, THREE.Material>();
  const parts: {
    object: THREE.Mesh;
    original: THREE.Material | THREE.Material[];
    faded: THREE.Material | THREE.Material[];
    casts: boolean;
    visible: boolean;
    order: number;
    isRoof: boolean;
  }[] = [];
  building.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const original = object.material;
    const casts = object.castShadow;
    const visible = object.visible;
    const isRoof = object.parent?.userData.isRoof;
    const copies = isRoof ? roof : shell;
    const clone = (source: THREE.Material) => {
      let copy = copies.get(source);
      if (!copy) {
        copy = source.clone();
        copy.transparent = true;
        copy.depthWrite = false;
        copies.set(source, copy);
      }
      return copy;
    };
    const faded = Array.isArray(original) ? original.map(clone) : clone(original);
    const order = object.renderOrder;
    parts.push({ object, original, faded, casts, visible, order, isRoof });
  });
  building.add(room);
  function reveal(progress: number) {
    const roofAlpha = 1 - THREE.MathUtils.smoothstep(progress, .18, .79);
    const wallAlpha = 1 - THREE.MathUtils.smoothstep(progress, .36, 1);
    roof.forEach((copy, source) => copy.opacity = source.opacity * roofAlpha);
    shell.forEach((copy, source) => copy.opacity = source.opacity * wallAlpha);
    for (const item of parts) {
      const alpha = item.isRoof ? roofAlpha : wallAlpha;
      item.object.visible = item.visible && alpha > 0;
      item.object.castShadow = item.casts && alpha === 1;
      item.object.material = alpha === 1 ? item.original : item.faded;
      item.object.renderOrder = alpha === 1 ? item.order : item.isRoof ? 3 : 2;
    }
    room.visible = progress > .18;
  }
  reveal(0);
  return {
    title: names[zone], count, update, reveal, room,
    dispose() {
      room.removeFromParent();
      reveal(0);
      roof.forEach(m => m.dispose());
      shell.forEach(m => m.dispose());
      meshes.forEach(m=>m.dispose());
      for(const geo of [boxGeo,bagGeo,wheelGeo]) geo.dispose();
      material.dispose();
    },
  };
}
