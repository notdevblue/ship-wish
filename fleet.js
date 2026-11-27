const fleet=/* FLEET_DATA */ {};
const community=/* COMMUNITY_LOGO */ '';
const playable='flight-ready', planned='in-concept';
const stageName={[playable]:'플라이트 레디',[planned]:'컨셉'};
// RSI Spectrum IAE 2956 FAQ: quantity stock-limited hulls (not a live store feed).
const limited=new Set(['ship-28','ship-55','ship-170','ship-175','ship-149','ship-63']);
const usd=n=>n===null?'가격 미확인':`$${n.toLocaleString('en-US')}`;
function starsFor(price){return price===null?0:price>=300?5:price>=100?4:3}
function tierText(n){return n?'★'.repeat(n):'미분류'}
let active='ship-28';
for(const row of fleet.rows){
 const id=`ship-${row.id}`;
 items[id]={...row,tier:limited.has(id)?5:starsFor(row.price)};
 if(row.art)art[id]='/studies/star-citizen/'+row.art;
}
const normal=Object.keys(items).filter(id=>!limited.has(id));
const pool={ground:normal.filter(id=>items[id].kind==='ground'),tiers:[3,4,5,0].map(tier=>normal.filter(id=>items[id].kind==='ship'&&items[id].tier===tier))};
function fleetShip(forceFive){
 const r=forceFive ? .9 : Math.random(), index=r<.62?0:r<.87?1:r<.96?2:3;
 if(index!==2)return pick(pool.tiers[index]);
 const featured=state.guaranteed||Math.random()<.5;
 state.guaranteed=!featured;
 state.pity=0;
 return featured?active:pick(pool.tiers[2]);
}
function setBanner(featured){
 if(!limited.has(featured))return;
 active=featured;
 const row=items[featured];
 $('intro').textContent=`수량 한정 픽업 · ${stageName[row.status]}`;
 $('shipname').textContent=row.name;
 $('shipclass').textContent=`${tierText(row.tier)} · ${usd(row.price)}${row.price===null?'':' MSRP'}`;
 $('maker').textContent=`PICKUP / ${row.maker.toUpperCase()}`;
 $('hero').src=art[featured];
 $('hero').alt=row.name;
 $('pickup').value=featured;
 $('featured').replaceChildren();
 const cards=['ship-60','ship-58','ship-167'];
 for(const id of cards){
  const item=items[id], el=document.createElement('div');el.className='mini';
  const body=document.createElement('div'), label=document.createElement('b'), meta=document.createElement('span');
  label.textContent=item.name;meta.textContent=`${tierText(item.tier)} · ${usd(item.price)}`;
  body.append(label,meta);el.append(art[id]?image(id):document.createElement('span'),body);$('featured').append(el);
 }
}
function fleetList(){
 const query=$('fleet-filter').value.trim().toLowerCase();
 const status=$('fleet-status').value;
 const rows=fleet.rows.filter(row=>(!status||row.status===status)&&`${row.name} ${row.maker} ${row.role}`.toLowerCase().includes(query));
 $('fleet-count').textContent=`${rows.length} / ${fleet.rows.length}`;
 $('fleet-list').replaceChildren(...rows.map(row=>{
  const id=`ship-${row.id}`,item=items[id];
  const li=document.createElement('li'); li.dataset.status=row.status;
  const link=document.createElement('a');
  if(/^[a-z0-9-]+$/.test(row.slug)){link.href='https://api.star-citizen.wiki/api/shipmatrix/vehicles/'+row.slug;link.target='_blank';link.rel='noopener noreferrer';}
  link.textContent=row.name;
  const title=document.createElement('div'), desc=document.createElement('small'), grade=document.createElement('strong');
  desc.textContent=`${stageName[row.status]} · ${row.maker} · ${row.role}${limited.has(id)?' · 한정 픽업 전용':''}${row.art?'':' · 아트 미확인'}${row.kind==='equipment'?' · 추첨 제외':''}`;
  grade.textContent=`${tierText(item.tier)} · ${usd(row.price)}`;
  title.append(link,desc);li.append(art[id]?image(id):document.createElement('span'),title,grade);
  return li;
 }));
}
function decoratePhoto(img){
 const box=document.createElement('span');box.className='photo';box.append(img);
 const credit=document.createElement('span');credit.className='watermark';
 const logo=document.createElement('img');logo.src=community;logo.alt='Made by the Community';
 const text=document.createElement('small');text.textContent='© Cloud Imperium';credit.append(logo,text);box.append(credit);return box;
}
function initFleet(){
 for(const id of limited){const option=document.createElement('option');option.value=id;option.textContent=items[id].name;$('pickup').append(option)}
 $('pickup').onchange=event=>setBanner(event.target.value);
 $('fleet-filter').oninput=fleetList;$('fleet-status').onchange=fleetList;
 $('fleet-open').onclick=()=>{fleetList();$('fleet-dialog').showModal()};
 const credit=decoratePhoto($('hero'));credit.classList.add('hero-box');document.querySelector('.banner').prepend(credit);
 $('snapshot').textContent=fleet.date;
 setBanner(active);
}
