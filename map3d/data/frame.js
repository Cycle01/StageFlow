const j=require('./osm_raw.json'); const aff=require('./img_affine.json');
const nodes=new Map(); for(const e of j.elements) if(e.type==='node') nodes.set(e.id,e);
const {lat0,lon0,kx,ky}=aff; const th=Math.atan2(aff.ay[0],aff.ax[0]); const c=Math.cos(th), s=Math.sin(th);
const toUV=(la,lo)=>{const e=(lo-lon0)*kx, n=(la-lat0)*ky; return [e*c+n*s, e*s-n*c];}; // u right, v down (image-aligned)
const ways=j.elements.filter(e=>e.type==='way'&&e.tags);
const pick=(f)=>ways.filter(w=>f(w.tags));
const ext=(ws)=>{let a=[1e9,1e9,-1e9,-1e9];for(const w of ws)for(const id of w.nodes){const n=nodes.get(id);if(!n)continue;const[u,v]=toUV(n.lat,n.lon);a=[Math.min(a[0],u),Math.min(a[1],v),Math.max(a[2],u),Math.max(a[3],v)]}return a.map(x=>Math.round(x));};
const show=(name,ws)=>console.log(name.padEnd(22),ws.length,JSON.stringify(ext(ws)));
console.log('rotation deg',(th*180/Math.PI).toFixed(1));
show('venue',pick(t=>t.amenity==='events_venue'));
show('camping',pick(t=>t.tourism==='camp_site'));
show('gardens',pick(t=>t.leisure==='garden'));
show('pedestrian',pick(t=>t.highway==='pedestrian'));
show('Henri Coanda',pick(t=>t.name==='Strada Henri Coandă'));
show('Emil Costinescu',pick(t=>t.name==='Strada Emil Costinescu'));
show('Nibiru parking',pick(t=>t.operator==='Nibiru Parking'));
show('railway main',pick(t=>t.railway==='rail'&&!t.service));
show('platform',pick(t=>t.railway==='platform'));
show('beach',pick(t=>t.natural==='beach'));
show('buildings',pick(t=>t.building));
show('barrier',pick(t=>t.barrier));
const v=pick(t=>t.amenity==='events_venue')[0]; console.log('venue tags',JSON.stringify(v.tags));
// entity sanity: Arena, Central stage, Lidl in uv
for(const [n,la,lo] of [['Arena',43.963524,28.643019],['Central',43.964993,28.646189],['Lidl',43.96447,28.64658],['Planets',43.9646,28.6417],['Camping',43.967944,28.644767]]) console.log(n,toUV(la,lo).map(Math.round));
