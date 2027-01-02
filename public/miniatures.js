// Original SVG standees. Coordinates are local to the feet and 100 units tall.
// Only constant paths and palette values enter the markup, never player text.
(function(root){
 const ink='#111918',iron='#435052',steel='#89948d',bone='#f1dfb7',gold='#d7a556',leather='#704936';
 const path=(d,fill,stroke=ink,width=1.6)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
 const line=(d,color=ink,width=1.5)=>path(d,'none',color,width);
 const disc=(x,y,r,c,stroke=ink,w=1.4)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
 const mirror=body=>'<g transform="scale(-1 1)">'+body+'</g>';
 const both=body=>body+mirror(body);
 const spikes=(n,r)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+360*i/n+')">'+
   path('M-2 -'+r+'l2 -6 2 6Z',gold,ink,1)+'</g>').join('');
 function wheel(x,y,r){
   return '<g transform="translate('+x+' '+y+')">'+spikes(12,r)+disc(0,0,r,iron)+disc(0,0,r-3,ink,gold,1)+
     line('M0 -11V11M-11 0H11M-8 -8L8 8M8 -8L-8 8',steel,2)+disc(0,0,4,gold)+'</g>';
 }
 function shrine(cannon){
   const leg=path('M6 -36L18 -40 22 -9 28 -6 28 -1H7L8 -8Z',iron)+
     path('M8 -30H19L20 -16 13 -12 7 -17Z',steel)+disc(14,-30,6,leather)+disc(14,-30,3,gold)+
     line('M12 -21L13 -16M17 -22L18 -17M11 -8H22',ink,2);
   const stack=path('M15 -60V-86H23V-60Z',iron)+line('M14 -84H24M15 -78H23',gold,2);
   const shoulder=path('M13 -72L28 -69 35 -51 29 -40 17 -44Z','#506e5d')+
     path('M16 -70L28 -68 30 -60 17 -61Z','#91ad8c')+disc(25,-54,5,iron)+disc(25,-54,2,gold);
   const hammer=path('M-34 -63H-30V-14H-34Z',leather)+path('M-43 -62L-38 -73H-26L-21 -62 -25 -55H-39Z',steel)+
     path('M-36 -74H-29L-27 -54H-38Z',iron)+line('M-41 -59H-23',gold,3)+disc(-31,-39,6,iron);
   const gun=path('M21 -51L33 -55 47 -19 37 -14Z',iron)+line('M27 -47L39 -22',steel,4)+
     path('M31 -27L45 -33 49 -20 35 -15Z',leather)+line('M34 -23L46 -28',gold,2)+disc(42,-18,5,ink,steel,2);
   return both(leg+stack)+path('M-18 -65L0 -99 18 -65 16 -31 0 -24 -16 -31Z','#32483f')+
     both(shoulder)+path('M-15 -67L0 -92 15 -67 12 -38 0 -28 -12 -38Z',gold)+
     path('M-10 -66Q-9 -78 0 -82Q9 -78 10 -66V-43L0 -36 -10 -43Z',ink)+
     line('M-7 -61V-45M7 -61V-45M0 -58V-40',steel,2)+
     path('M-7 -68L-2 -75 6 -72 7 -65 0 -59 -6 -62Z',bone)+line('M-5 -68L0 -66 5 -68',ink,2)+
     both(line('M14 -33L17 -18',gold,2))+hammer+(cannon?gun:wheel(31,-37,14));
 }
 function art(m){
   const has=k=>m.kit?.includes(k),a=m.side==='A',heavy=has('Reinforced Armour');
   const leader=has('Polearm')||has('Sacrificial Blade'),veil=has('Flail / Scourge')||has('War-Cross');
   const cloth=a?'#42685a':'#913e32',light=a?'#9ec0a1':'#ed8d6e',dark=a?'#243d35':'#552823';
   const face=a?bone:'#c99866';
   const variant=Number(m.id?.slice(1))||0;
   const badge=[
     'M-26 -53L-19 -46 -12 -53 -19 -34Z',
     'M-22 -55H-16V-48H-12V-43H-16V-33H-22V-43H-26V-48H-22Z',
     'M-26 -45L-19 -54 -12 -45 -19 -35Z'
   ][variant%3];
   if(m.modelId==='md_anchoriteshrine_saintmethodius'||m.role==='Anchorite Shrine')return shrine(has('Auto Cannon'));
   const boots=both(path('M4 -38L14 -36 18 -7 23 -5 23 -1H7L6 -10Z',iron)+
     line('M8 -18L16 -19M9 -12L17 -13',leather,3)+line('M10 -6H17',steel));
   const coat=path('M-17 -62L16 -65 13 -49 25 -19 10 -21 3 -16 -5 -22 -24 -18 -14 -47Z',dark)+
     path('M-12 -51L10 -50 15 -28 4 -19 -2 -25 -17 -22Z',cloth)+line('M-8 -40L-13 -26M6 -39L10 -27',light,2);
   const body=path('M-20 -68L-9 -77H8L19 -66 12 -43 -12 -43Z',heavy?iron:cloth)+
     path('M-16 -66L-8 -72 2 -67 -8 -51 -13 -54Z',heavy?steel:light)+
     line('M-13 -68L11 -46',ink,7)+line('M-13 -68L11 -46',leather,4)+
     path('M-15 -49H15V-42H-15Z',leather)+path('M-3 -49H4V-42H-3Z',gold)+
     both(path('M5 -47H13V-38H5Z',leather)+line('M7 -44H11',gold));
   const arm=path('M12 -69Q22 -72 24 -58L21 -43 13 -49Z',iron)+
     path('M11 -69Q17 -78 24 -66L26 -60 15 -57Z',heavy?steel:cloth)+line('M15 -59L25 -62',gold,2);
   const head=path('M-10 -86L0 -94 10 -86 8 -73 0 -67 -8 -73Z',iron)+
     path('M-8 -84L7 -85 6 -75 0 -70 -6 -75Z',face)+line('M-7 -81L0 -79 7 -81',ink,3)+
     path('M-4 -76L0 -79 4 -76 3 -70H-3Z',iron)+line('M0 -76V-71',steel);
   const hood=path('M-16 -69L-12 -88 -2 -99 10 -92 16 -67 7 -73 7 -84 -4 -87 -9 -79 -7 -72Z',veil?bone:cloth)+
      line('M-12 -76L-8 -89 -2 -94',veil?gold:light,2);
   const helm=path('M-12 -84Q-12 -96 0 -96Q12 -96 12 -84L16 -82 -15 -82Z',iron)+
     path('M-10 -86Q-7 -95 1 -94L-2 -86Z',steel,'none')+line('M-13 -83H13',leader?gold:steel,2)+
     (leader?path('M-3 -99H3L4 -86 0 -83 -4 -86Z',gold):'');
   const back=leader?disc(0,-80,17,'none',gold,2)+both(line('M9 -94L12 -99M14 -90L20 -94',gold,2)):'';
   const shield=path('M-33 -58L-19 -65 -6 -58 -8 -31 -19 -21 -31 -31Z',iron)+
     path('M-30 -55L-19 -61 -10 -55 -12 -34 -19 -26 -28 -34Z',cloth,gold,1.5)+
     path(leader&&a?'M-19 -56L-13 -45 -19 -32 -25 -45Z':badge,bone)+disc(-19,-45,3,gold);
   let weapon='';
   if(has('Submachine Gun')&&!a)weapon=
     path('M15 -39L18 -63 24 -66 23 -40 29 -26 20 -24Z',leather)+
     path('M17 -72H26V-44H16ZM18 -88H24V-72H18ZM24 -63L36 -65V-58H24Z',iron)+
     line('M20 -86V-49M24 -70H29',steel,2)+disc(21,-54,4,leather);
   else if(has('Polearm'))weapon=path('M19 -82L26 -81 22 -4 18 -4Z',leather)+
     path('M22 -78L18 -88 25 -100 29 -86 25 -78Z',steel)+line('M19 -77H29',gold,3);
   else if(has('Flail / Scourge'))weapon=line('M16 -37L26 -72',leather,5)+
     line('M26 -72Q42 -74 37 -47',steel,2)+disc(37,-43,6,iron,gold,2);
   else if(has('War-Cross'))weapon=path('M18 -80H26V-69H34V-61H26V-27H18V-61H10V-69H18Z',gold)+line('M22 -76V-41',bone,2);
   else if(heavy&&!leader)weapon=path('M18 -32L23 -87H27L22 -31Z',leather)+
     path('M22 -82L39 -89Q33 -79 39 -69L23 -73Z',steel)+line('M35 -84V-74',bone,2);
   else if(has('Trench Shield'))weapon=path('M14 -60L19 -79H25L23 -60 26 -36 18 -31Z',iron)+
     line('M21 -65V-48',steel,3)+path('M23 -57L32 -52 31 -47 22 -50Z',leather);
   else weapon='<g transform="rotate(-24 0 -53)">'+path('M-29 -57H8V-60H31V-49H7L-15 -46 -29 -49Z',leather)+
     line('M-8 -56H31',steel,4)+path(has('Punt Gun')?'M27 -60H45V-52H27Z':'M24 -60L34 -65V-48L24 -52Z',iron)+'</g>';
   const mark=!leader&&variant%2===0?line('M-5 -91L0 -94 5 -91',gold,2):'';
   const plate=!a&&has('Standard Armour')?path('M-11 -69L0 -64 11 -69 9 -55 1 -50 -10 -55Z',steel)+
     line('M-7 -63L0 -60 7 -63',iron,2):'';
   const mask=!a&&!heavy&&!has('Standard Armour')?path('M-11 -78L0 -73 10 -78 7 -67 0 -62 -9 -71Z',dark)+line('M-7 -73L1 -69',light):'';
   const horns=has('Infernal Brand')||has('Sacrificial Blade')?
     both(path('M7 -87Q19 -88 21 -99Q23 -80 10 -80Z',bone)+line('M14 -88L17 -84',leather,2)):'';
   const respirator=both(disc(5,-79,3.6,ink,steel,1)+disc(5,-79,1.6,a?'#efca77':'#ff6943',ink,.4))+
     path('M-5 -75L0 -78 5 -75 4 -68 -4 -68Z',iron)+disc(0,-69,4.1,ink,steel,1.4)+line('M-2 -69H2',steel,1);
   const reliquary=a&&veil?line('M0 -60V-47M-4 -56H4',gold,3):'';
   return back+boots+coat+body+plate+both(arm)+head+(veil||has('Polearm')||has('Blunderbuss')?hood:helm)+mark+mask+horns+respirator+reliquary+
     (has('Trench Shield')?shield:heavy?mirror(weapon):disc(-16,-50,5,leather))+weapon+disc(19,-49,5,leather)+line('M17 -51H21',gold);
 }
 const images=/*MODEL_IMAGES*/null;
 function miniature(m,portrait=false){
   const url=(portrait&&images?.portraits[m.modelId])||images?.miniatures[m.modelId];
   if(typeof url==='string')return '<image href="'+url+'" x="-50" y="-100" width="100" height="100" preserveAspectRatio="xMidYMax meet"/>';
   const body=art(m);
   const leftHanded=['a5','a9','b3','b5','b8'].includes(m.id);
   return '<g stroke-linejoin="round" stroke-linecap="round">'+(leftHanded?mirror(body):body)+'</g>';
 }
 if(typeof module==='object')module.exports=miniature;
 else root.miniature=miniature;
})(globalThis);
