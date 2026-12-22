// 使用固定种子的夜空和山脊曲线，构建时生成装饰图，不加载第三方资源。
export function skyline() {
  let seed=22;
  function random(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  const star = (x,y,r)=>`<g transform="translate(${x} ${y}) scale(${r})"><circle r="4" fill="url(#halo)"/><path fill="#bcffe9" d="M0 -1 Q.08 -.1 .85 0 Q.08 .1 0 1 Q-.08 .1 -.85 0 Q-.08 -.1 0 -1"/></g>`;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 160" fill="none">
  <defs>
  <radialGradient id="halo"><stop stop-color="#75f9ce" stop-opacity=".48"/><stop offset="1" stop-color="#48e8ba" stop-opacity="0"/></radialGradient>
  <linearGradient id="lines"><stop stop-color="#218e85" stop-opacity="0"/><stop offset=".48" stop-color="#2fa792"/><stop offset=".72" stop-color="#72e9bc"/><stop offset="1" stop-color="#169887"/></linearGradient>
  <linearGradient id="land" x2="0" y2="1"><stop stop-color="#0c2929"/><stop offset="1" stop-color="#0c141a"/></linearGradient>
  </defs>
  <ellipse cx="570" cy="120" rx="305" ry="123" fill="url(#halo)" opacity=".31"/>`;
  for(let i=0;i<138;i++) svg+=`<circle cx="${Math.round(800*random())}" cy="${Math.round(146*random())}" r="${(random()*.96+.24).toFixed(1)}" opacity="${(random()*.56+.19).toFixed(2)}" fill="#a9ffe4"/>`;
  const ridges=[
    [[0,142],[125,120],[210,77],[324,105],[448,51],[521,81],[610,33],[741,95],[800,73]],
    [[0,137],[170,145],[247,112],[317,85],[399,118],[455,90],[575,44],[685,119],[800,62]],
    [[0,150],[184,131],[277,152],[417,104],[525,137],[653,83],[730,111],[800,92]]
  ];
  for (const [k,points] of ridges.entries()){
    function profile(j){
      let d="M";
      for(let x=0;x<=800;x+=5){
        const xx=x+j*1.45;
        const i=points.findIndex(p=>p[0]>xx);
        const [x0,y0]=points[i===-1 ? points.length-2 : i-1];
        const [x1,y1]=points[i===-1 ? points.length-1 : i];
        const y=y0+(xx-x0)/(x1-x0)*(y1-y0)+Math.sin(xx*.07+k)*2+Math.sin(xx*.21)*1.3+Math.sin(xx*.48)*1.25;
        d+=x+" "+Math.round(y+(174-y)*j/24)+" ";
      }
      return d;
    }
    svg+='<path d="'+profile(0)+'V170H0Z" fill="url(#land)"/>';
    for(let j=0;j<24;j++) svg+='<path d="'+profile(j)+'" stroke="url(#lines)" stroke-width="'+(j===0?1.4:.8)+'" opacity="'+((k===0?.39:.87)*(1-j/28)).toFixed(2)+'"/>';
  }
  svg+=star(575,40,15)+star(290,49,5)+star(414,25,4)+star(731,29,6)+star(502,65,3)+star(112,88,4);
  return svg+"</svg>";
}
