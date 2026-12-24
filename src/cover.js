// 内联矢量封面。每次渲染用独立的 SVG 标识符，详情页和列表可同时出现。
let coverIndex=0;
const paints={
  film:["#08272c","#12726d","#52efbd","#ffc897"],
  slides:["#1e1a41","#633ca2","#c5acff","#ffb1cc"],
  notes:["#102744","#1e579a","#81d6ff","#96f7d4"],
  chart:["#072a27","#15695a","#63e6ae","#d5f58b"],
  code:["#152044","#3852ae","#96bbff","#91e8fc"],
  map:["#112344","#56509a","#aea9ff","#ffd390"],
  copy:["#391f32","#8c4150","#ffae97","#ffd592"]
};
function coverMotif(art,base,middle,light,sun,id){
  const lines=(n,start,left,w)=>Array.from({length:n},(_,i)=>'<rect x="'+left+'" y="'+(start+i*21)+'" rx="3" width="'+(w-(i%3)*14)+'" height="6" opacity="'+(.8-.09*i)+'"/>').join("");
  switch(art){
    case "film":
      return `<g transform="translate(29 38) scale(.916) rotate(-9 303 179)">
        <rect x="184" y="96" width="271" height="170" rx="15" fill="${base}" opacity=".7"/>
        <rect x="172" y="89" width="271" height="170" rx="15" fill="url(#face${id})" stroke="${light}" stroke-width="2"/>
        <rect x="172" y="90" width="271" height="32" fill="${base}"/>
        <g fill="#defff5">${[0,1,2,3,4].map(n=>'<path transform="translate('+(178+n*54)+' 92)" d="M0 0h26l17 28H17z"/>').join("")}</g>
        <g transform="translate(173 83) rotate(-11)"><rect width="270" y="-32" height="32" rx="4" fill="${base}" stroke="${light}"/>
        <g fill="${light}">${[0,1,2,3,4].map(n=>'<path transform="translate('+(3+n*54)+' -31)" d="M16 0h26L26 30H0z"/>').join("")}</g></g>
        <g fill="${base}"><circle cx="306" cy="189" r="48" opacity=".9"/><path fill="#e9fff8" d="M293 166q-3-2-3 3v40q0 4 4 2l34-19q5-3 0-6z"/></g>
        <path d="M191 230l15-28 24 13 31-52 41 51 31-23 30 11 26-41 33 48v31H191Z" fill="${base}" opacity=".15"/>
        <circle cx="395" cy="155" r="12" fill="${sun}"/></g>
        <g transform="translate(45 207) rotate(-15)"><rect width="110" height="63" rx="10" fill="${base}" stroke="${light}" />
        ${Array.from({length:18},(_,i)=>{const v=6+Math.abs(Math.cos(i*.54)*Math.sin(i*.22)*40);return '<rect x="'+(11+5*i)+'" y="'+(32-v/2)+'" width="2.6" height="'+v+'" rx="1" fill="'+light+'"/>'}).join("")}</g>
        <g transform="translate(438 181) rotate(12)"><rect width="115" height="77" rx="8" fill="${base}" stroke="${light}"/><circle cx="80" cy="24" r="12" fill="${sun}"/><path d="M7 67l36-39 22 24 13-8 29 23z" fill="${light}"/></g>`;
    case "notes":
    case "copy":
      return `<g transform="translate(190 32) rotate(-10 96 120)"><rect x="30" y="15" width="185" height="231" rx="17" fill="${base}" stroke="${light}" stroke-opacity=".5"/><rect width="185" height="227" rx="16" fill="url(#face${id})"/>
      <rect x="53" y="-8" width="78" height="28" rx="9" stroke="${light}" fill="${base}"/><g fill="${base}"><rect x="23" y="49" width="95" height="12" rx="6"/>${lines(5,85,25,132)}</g></g>
      ${art==="notes"?`<circle cx="401" cy="186" r="55" fill="${base}" stroke="${sun}" stroke-width="3"/><path d="M375 188l19 18 33-39" stroke="${sun}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`:
      `<g transform="translate(432 48) rotate(29)"><rect width="37" height="179" rx="6" fill="${sun}"/><path d="M0 177h37l-19 41z" fill="#ffefdf"/><path d="M9 198h18l-9 20z" fill="${base}"/><path d="M2 30h33" stroke="${base}" stroke-width="8"/></g>`}`;
    case "map":
      return `<g fill="none" stroke="${light}" opacity=".5">${[76,93,110,127].map(r=>'<circle cx="304" cy="146" r="'+r+'"/>').join("")}
      <ellipse cx="304" cy="146" rx="177" ry="65" transform="rotate(-22 304 146)" stroke="${sun}" stroke-width="2"/></g>
      <circle cx="304" cy="146" r="81" fill="url(#face${id})"/><path d="M302 166l-77-37 166-54-60 153-22-56 48-65z" fill="${base}"/>
      <circle cx="449" cy="67" r="19" fill="${sun}"/><circle cx="139" cy="179" r="11" fill="${light}"/>`;
    default:
      return `<g transform="rotate(-6 300 150)"><rect x="176" y="75" width="293" height="184" fill="${base}" stroke="${light}" opacity=".5" rx="13"/><rect x="154" y="51" width="293" height="184" fill="url(#face${id})" rx="12"/>
      <rect x="164" y="81" width="273" height="145" rx="7" fill="${base}"/>
      <g fill="${base}"><circle cx="174" cy="66" r="4"/><circle cx="187" cy="66" r="4"/><circle cx="200" cy="66" r="4"/></g>
      ${art==="chart"?`<g fill="${light}">${[33,66,55,85,109].map((h,i)=>'<rect x="'+(190+49*i)+'" y="'+(212-h)+'" width="28" height="'+h+'" rx="4"/>').join("")}</g><path d="M197 151l52-37 50 21 50-43 47-30" stroke="${sun}" fill="none" stroke-linecap="round" stroke-width="5"/>`:
      art==="code"?`<path d="M263 122l-39 31 39 32m71-63 39 31-39 32" stroke="${light}" fill="none" stroke-width="12" stroke-linejoin="round"/><path d="M285 205l29-104" stroke="${sun}" stroke-width="10"/>`:
      `<circle cx="235" cy="152" r="43" fill="none" stroke="${light}" stroke-width="22"/><path d="M235 109a43 43 0 0 1 43 43" stroke="${sun}" fill="none" stroke-width="22"/><g fill="${light}">${lines(4,117,314,96)}</g>`}</g>`;
  }
}
export function skillCover(item){
  const id=++coverIndex;
  const [base,mid,light,sun]=paints[item.art];
  const shape=coverMotif(item.art,base,mid,light,sun,id);
  return `<svg class="skillArt" aria-hidden="true" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid meet">
   <defs><radialGradient id="bg${id}" r=".59"><stop stop-color="${mid}"/><stop offset="1" stop-color="${base}" stop-opacity="0"/></radialGradient>
   <linearGradient id="face${id}" x2=".4" y2="1"><stop stop-color="#fffcf2"/><stop offset=".58" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
   <ellipse cx="300" cy="150" rx="308" ry="195" fill="url(#bg${id})"/>
   <g stroke="${light}" fill="none">${Array.from({length:10},(_,n)=>'<path opacity="'+(.09+n*.012)+'" d="M-100 '+(174+9*n)+' Q80 '+(45+10*n)+' 256 '+(182+8*n)+' T700 '+(130+9*n)+'"/>').join("")}</g>
   <g fill="${light}">${Array.from({length:42},(_,n)=>'<circle cx="'+((n*113)%582+10)+'" cy="'+((n*n*31)%270+12)+'" r="'+(n%3*.5+.55)+'" opacity=".5"/>').join("")}</g>
   ${shape}
   <g fill="${sun}"><path d="M107 52q0 28-24 28 24 0 24 28 0-28 24-28-24 0-24-28"/><path d="M488 88q0 20-18 20 18 0 18 20 0-20 18-20-18 0-18-20"/></g>
  </svg>`;
}
