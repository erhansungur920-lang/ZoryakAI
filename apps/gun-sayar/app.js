'use strict';
const $=s=>document.querySelector(s);
const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
const fixed=(name,month,day,category,icon,note='',yearly=true)=>({id:name.toLowerCase().replace(/[^a-z0-9]/g,''),name,month,day,category,icon,note,yearly});
const events=[
fixed('Yılbaşı',1,1,'eglence','🎆','Yeni yılın ilk günü'),
fixed('Sevgililer Günü',2,14,'eglence','❤'),fixed('Dünya Kadınlar Günü',3,8,'eglence','🌷'),
fixed('Çanakkale Zaferi',3,18,'resmi','🇹🇷'),fixed('Nevruz',3,21,'eglence','🌱'),
fixed('23 Nisan Ulusal Egemenlik ve Çocuk Bayramı',4,23,'resmi','🎈'),
fixed('1 Mayıs Emek ve Dayanışma Günü',5,1,'resmi','✊'),fixed('Anneler Günü',5,10,'eglence','💐','Her yıl mayıs ayının ikinci pazarı',false),
fixed('19 Mayıs Atatürk’ü Anma Gençlik ve Spor Bayramı',5,19,'resmi','🇹🇷'),
fixed('Babalar Günü',6,21,'eglence','👔','Her yıl haziran ayının üçüncü pazarı',false),
fixed('15 Temmuz Demokrasi ve Millî Birlik Günü',7,15,'resmi','🇹🇷'),
fixed('30 Ağustos Zafer Bayramı',8,30,'resmi','🇹🇷'),
fixed('Dünya Hayvanları Koruma Günü',10,4,'eglence','🐾'),
fixed('Cumhuriyet Bayramı',10,29,'resmi','🇹🇷'),
fixed('Cadılar Bayramı',10,31,'eglence','🎃'),fixed('Atatürk’ü Anma Günü',11,10,'resmi','🇹🇷'),
fixed('Öğretmenler Günü',11,24,'resmi','📚'),fixed('Dünya AIDS Günü',12,1,'eglence','🎗'),
fixed('Noel',12,25,'eglence','🎄'),fixed('Yılbaşı Gecesi',12,31,'eglence','✨')
];
const religious2027=[
['Miraç Kandili','2027-01-04'],['Berat Kandili','2027-01-22'],['Ramazan Başlangıcı','2027-02-08'],['Kadir Gecesi','2027-03-05'],['Ramazan Bayramı Arifesi','2027-03-08'],['Ramazan Bayramı 1. Gün','2027-03-09'],['Ramazan Bayramı 2. Gün','2027-03-10'],['Ramazan Bayramı 3. Gün','2027-03-11'],['Kurban Bayramı Arifesi','2027-05-15'],['Kurban Bayramı 1. Gün','2027-05-16'],['Kurban Bayramı 2. Gün','2027-05-17'],['Kurban Bayramı 3. Gün','2027-05-18'],['Kurban Bayramı 4. Gün','2027-05-19'],['Hicri Yılbaşı','2027-06-06'],['Aşure Günü','2027-06-15'],['Mevlid Kandili','2027-08-13'],['Üç Ayların Başlangıcı','2027-11-29'],['Regaib Kandili','2027-12-02'],['Miraç Kandili','2027-12-24']
].map(([name,date])=>({id:'dini-'+date+'-'+name.toLowerCase().replace(/[^a-z0-9]/g,''),name,personalDate:date,category:'dini',icon:'☾',yearly:false,note:'2027 dinî günler takvimi'}));
\nconst easter=(y)=>{const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;return new Date(y,month-1,day)};
function nthWeekday(y,m,weekday,n){const d=new Date(y,m,1);return new Date(y,m,1+((weekday-d.getDay()+7)%7)+(n-1)*7)}
function dateFor(ev,y){if(ev.personalDate){const d=new Date(ev.personalDate+'T00:00:00');return d}if(ev.yearly===false&&ev.id==='annelergünü')return nthWeekday(y,4,0,2);if(ev.yearly===false&&ev.id==='babalargünü')return nthWeekday(y,5,0,3);return new Date(y,ev.month-1,ev.day)}
function upcoming(ev){const t=today(),y=t.getFullYear();let d=dateFor(ev,y);if(d<t)d=dateFor(ev,y+1);return d}
function allEvents(){let custom=[];try{custom=JSON.parse(localStorage.getItem('gunsayar.custom')||'[]')}catch{}return [...events,...religious2027,...custom]}
function parts(target){let ms=Math.max(0,target.getTime()-Date.now());let sec=Math.floor(ms/1000);return {days:Math.floor(sec/86400),hours:Math.floor(sec%86400/3600),minutes:Math.floor(sec%3600/60),seconds:sec%60}}
function pad(n){return String(n).padStart(2,'0')}
function fmt(d){return new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric'}).format(d)}
let filter='all',query='',cache=[];
function render(){const list=allEvents().map(e=>({...e,target:upcoming(e)})).sort((a,b)=>a.target-b.target);cache=list;const shown=list.filter(e=>(filter==='all'||e.category===filter)&&e.name.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));const next=list[0];if(next){$('#featuredName').textContent=next.name;$('#featuredDate').textContent=fmt(next.target);$('#featuredNote').textContent=next.note||'Beklediğin özel güne kalan süre';updateHero(next.target)}$('#eventCount').textContent=shown.length+' etkinlik';$('#listTitle').textContent=filter==='all'?'Yaklaşan özel günler':({resmi:'Resmî günler',dini:'Dini bayramlar',eglence:'Eğlence & dünya',personal:'Kişisel tarihlerim'}[filter]);const grid=$('#eventGrid');grid.replaceChildren();if(!shown.length){grid.innerHTML='<div class="empty">Bu aramada tarih bulunamadı.</div>';return}for(const e of shown){const p=parts(e.target),card=document.createElement('article');card.className='event-card';const tag={resmi:'RESMÎ',dini:'DİNİ',eglence:'DÜNYA',personal:'KİŞİSEL'}[e.category]||'ÖZEL';card.innerHTML='<div class="event-top"><span class="event-icon">'+(e.icon||'★')+'</span><span class="tag">'+tag+'</span></div><h3></h3><div class="event-date">'+fmt(e.target)+'</div><div class="event-timer"><span><b>'+p.days+'</b> gün</span><span><b>'+pad(p.hours)+'</b> sa</span><span><b>'+pad(p.minutes)+'</b> dk</span><span><b>'+pad(p.seconds)+'</b> sn</span></div>';card.querySelector('h3').textContent=e.name;grid.append(card)}}
function updateHero(date){const p=parts(date),vals=[p.days,p.hours,p.minutes,p.seconds];$('#featuredCountdown').innerHTML=vals.map((v,i)=>'<div><b>'+ (i===0?v:pad(v))+'</b><small>'+['GÜN','SAAT','DAKİKA','SANİYE'][i]+'</small></div>').join('')}
function openModal(){$('#modal').classList.remove('hidden');$('#eventDate').min='2000-01-01';$('#eventDate').value=today().toISOString().slice(0,10)}
$('#addBtn').addEventListener('click',openModal);$('#closeModal').addEventListener('click',()=>$('#modal').classList.add('hidden'));$('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))$('#modal').classList.add('hidden')});
$('#eventForm').addEventListener('submit',e=>{e.preventDefault();const name=$('#eventName').value.trim(),date=$('#eventDate').value;if(!name||!date)return;const custom=JSON.parse(localStorage.getItem('gunsayar.custom')||'[]');custom.push({id:'custom-'+Date.now(),name,personalDate:date,category:$('#eventCategory').value,icon:'♡',yearly:false});localStorage.setItem('gunsayar.custom',JSON.stringify(custom));$('#eventForm').reset();$('#modal').classList.add('hidden');filter='personal';setNav();render()});
$('#search').addEventListener('input',e=>{query=e.target.value;render()});
function setNav(){$$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.filter===filter))}const $$=s=>[...document.querySelectorAll(s)];
$$('.nav').forEach(n=>n.addEventListener('click',()=>{filter=n.dataset.filter;setNav();render()}));
$('#themeBtn').addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='light'?'dark':'light';document.documentElement.dataset.theme=next;localStorage.setItem('gunsayar.theme',next)});
document.documentElement.dataset.theme=localStorage.getItem('gunsayar.theme')||'dark';
$('#todayDate').textContent=fmt(today());$('#todayDate').setAttribute('aria-label','Bugünün tarihi');render();setInterval(()=>{render();$('#todayDate').textContent=fmt(today())},1000);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
