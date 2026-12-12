// image px (official 3840x2016 map) <-> real lat/lng control points
const cp = [
 ['A Nibiru Arena',      2584,1620, 43.963524,28.643019],
 ['B Central Stage',     3208, 681, 43.964993,28.646189],
 ['G planets lawn ctr',  2125,1190, 43.9646,  28.6417],
 ['I Space Theater',     2870,1073, 43.9642,  28.6444],
 ['E Lidl store',        3340, 842, 43.96447, 28.64658],
 ['O Basketball BT',     2310, 822, 43.965412,28.643131],
 ['54 Book Zone',        2518, 782, 43.96535, 28.643866],
 ['56 Altos Bar',        2623, 885, 43.965015,28.644081],
 ['25 Bulevard Doner',   2920, 885, 43.964767,28.64516],
];
const lat0=43.9645, lon0=28.643, kx=Math.cos(lat0*Math.PI/180)*111320, ky=110574;
const toM=(la,lo)=>[(lo-lon0)*kx,(la-lat0)*ky];
function solve(A,b){const n=A[0].length;const M=A.map((r,i)=>[...r,b[i]]);// normal equations
 const N=[...Array(n)].map((_,i)=>[...Array(n+1)].map((_,j)=>A.reduce((s,r,k)=>s+r[i]*(j<n?r[j]:b[k]),0)));
 for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(N[r][i])>Math.abs(N[p][i]))p=r;[N[i],N[p]]=[N[p],N[i]];for(let r=0;r<n;r++)if(r!==i){const f=N[r][i]/N[i][i];for(let c=i;c<=n;c++)N[r][c]-=f*N[i][c]}}
 return N.map((r,i)=>r[n]/r[i]);}
const A=cp.map(c=>[c[1],c[2],1]);
const ax=solve(A,cp.map(c=>toM(c[3],c[4])[0])), ay=solve(A,cp.map(c=>toM(c[3],c[4])[1]));
let tot=0;for(const c of cp){const [mx,my]=toM(c[3],c[4]);const px=ax[0]*c[1]+ax[1]*c[2]+ax[2], py=ay[0]*c[1]+ay[1]*c[2]+ay[2];const e=Math.hypot(px-mx,py-my);tot+=e*e;console.log(c[0].padEnd(22),'err',e.toFixed(1),'m')}
console.log('RMS',Math.sqrt(tot/cp.length).toFixed(1),'m');
console.log('metres per px', Math.hypot(ax[0],ay[0]).toFixed(3), Math.hypot(ax[1],ay[1]).toFixed(3),'rotation deg',(Math.atan2(ay[0],ax[0])*180/Math.PI).toFixed(1));
require('fs').writeFileSync('img_affine.json',JSON.stringify({lat0,lon0,kx,ky,ax,ay,note:'metres east/north from (lat0,lon0) = ax|ay . [px,py,1] on harta-oficiala-2026-v2 3840x2016'},null,1));
