import {icon} from "./icons.js";
import {getSkills,skillSearch} from "./skill-data.js";
import {skillCover} from "./cover.js";
import {zipSkills} from "./skill-zip.js";

export function startShop({request,storage,toast,esc,native}){
  const $=s=>document.querySelector(s);
  const view=$("#marketView"),sheet=$("#skillSheet"),reels=$("#reels"),query=$("#query");
  const $nav=$("#marketNav");
  const nav=[["discover","discover","发现"],["search","search","搜索"],["shelf","shelf","工具箱"],["mine","clock","我的"],["trending","flame","万星热榜"]];
  const navHtml=()=>nav.map(([key,s,label])=>`<a href="#${key}" data-nav="${key}">${icon(s)}<span>${label}</span>${key==="shelf"&&saved.size?`<b>${saved.size}</b>`:""}</a>`).join("");
  const arr=k=>{const a=storage.get("s/"+k,[]);return Array.isArray(a)?a:[]};
  const saved=new Set(arr("saved").filter(x=>typeof x==="string"));
  let groups=arr("groups").filter(g=>g&&typeof g.name==="string"&&Array.isArray(g.ids));
  let seen=arr("seen"),downloads=arr("downloads").filter(x=>x&&typeof x.key==="string");
  let rows=[],items=new Map(),visible=[],selected=new Set(),ready,page="",slot=0,group=-1;
  let filter="全部",direct=false,historyTab="浏览记录",active=true,shared=[],lastPage="",atReel=0;
  const isFile=location.protocol==="file:";
  const dataId=item=>item.pack?.sha256 || item.ref;
  const keyList=list=>[...new Set(list)].map(id=>items.get(id)).filter(Boolean);
  const asHref=location.href.split("#")[0];
  const saveLocal=(k,v)=>storage.set("s/"+k,v);
  function notice(text){
    const pop=sheet.open?sheet:reels.open?reels:null;
    if(!pop)return toast(text);
    const feedback=pop.querySelector(".sFeedback");
    if(!feedback)return;
    feedback.textContent=text;feedback.hidden=false;
    clearTimeout(pop.hideNote);pop.hideNote=setTimeout(()=>feedback.hidden=true,2600);
  }
  function navState(){
    $nav.innerHTML=navHtml();
    $nav.querySelector(`[data-nav="${page==="shared"?"shelf":page}"]`)?.setAttribute("aria-current","page");
  }
  function saveButton(item,full=false){
    const on=saved.has(item.key);
    return `<button class="sSave ${full?"secondary":""}" data-heart="${item.key}" aria-pressed="${on}" aria-label="${on?"移出工具箱":"收藏到工具箱"} · ${esc(item.title)}" title="${on?"移出工具箱":"收藏到工具箱"}">${icon("bookmark")}${full?on?"已收藏":"收藏":""}</button>`;
  }
  const ext=(url,content,cls="",extra="")=>`<a href="${esc(url)}" class="${cls}" target="_blank" rel="noopener noreferrer" ${extra}>${content}</a>`;
  function primary(item){
    if(item.pack)return `<button class="getPack" data-get="${item.key}">${icon("download")}下载 Skill</button>`;
    if(item.zip)return ext(item.zip,icon("download")+"作者 ZIP","getPack",`data-authorzip="${item.key}"`);
    return ext(item.url,icon("external")+"查看目录","getPack light");
  }
  const origin=item=>item.pack?"集市原创":item.author;
  const tag=item=>item.pack?"独立 ZIP":item.zip?"作者 ZIP":item.hasScripts?"含脚本":"原仓库";
  function tile(item){
    const mark=page==="shelf"&&!!item.pack;
    const old=downloads.find(d=>d.key===item.key);
    const changed=old && old.ref!==dataId(item) && old.ref!=="main";
    return `<article class="sTile art-${item.art}" data-sid="${item.key}">
      <div class="sPreview">
        <button class="artButton" data-open="${item.key}" aria-label="查看${esc(item.title)}详情">${skillCover(item)}</button>
        <span class="sCategory">${esc(item.group)}</span>${saveButton(item)}
      </div>
      <div class="sContent"><h2><button data-open="${item.key}">${esc(item.title)}</button></h2>
      <p>${esc(item.desc)}</p>
      ${item.guide.scenes.length?`<button class="sceneLink" data-open="${item.key}"><span>比如</span><span>${esc(item.guide.scenes[0])}</span>${icon("arrow")}</button>`:""}
      <div class="sFoot"><span>${mark?`<label class="sCheck"><input type="checkbox" data-select="${item.key}" ${selected.has(item.key)?"checked":""}>打包</label>`:
        `${origin(item)}<i>·</i>${changed?"有更新":tag(item)}`}</span>${primary(item)}</div></div>
    </article>`;
  }
  const closeBtn=`<button data-dismiss-skill aria-label="关闭详情">${icon("close")}</button>`;
  function guidePreview(item){
    const g=item.guide;
    return `<div class="example reelGuide">
      ${g.scenes.length?`<small>适合这样的需求</small><p>${esc(g.scenes[0])}</p>`:""}
      <small class="reelInput">${g.auto?"建议准备":"需要准备"}</small><p class="reelInput">${esc(g.input)}</p>
      <small>${g.auto?"可以这样问":"能得到什么"}</small><p>${esc(g.output)}</p>
    </div>`;
  }
  function authorNote(item){
    const p=item.profile;
    if(!p)return "";
    const zh=[p.summaryZh,p.usageZh].filter(Boolean);
    return `<details class="authorNote"${p.revised?" open":""}>
      <summary>${p.revised?"作者说明已更新 · 请以最新原文为准":"作者说明 · 自动同步"}${zh.length?" · 译文供参考":""}</summary>
      ${zh.length?`<p>${esc(zh.join(" "))}</p><small>原文</small>`:""}
      <p>${esc([p.summary,p.usage].filter(Boolean).join(" "))}</p>
    </details>`;
  }
  function guideDetail(item){
    const g=item.guide;
    return `<section class="sGuide">
      ${g.scenes.length?`<h3>${g.auto?"作者补充说明":"适合哪些场景"}</h3>
      <ul>${g.scenes.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>`:""}
      <dl class="guideFacts"><dt>${g.auto?"建议准备":"需要准备"}</dt><dd>${esc(g.input)}</dd>
        <dt>${g.auto?"可以追问":"能得到"}</dt><dd>${esc(g.output)}</dd>
        <dt>使用提醒</dt><dd>${esc(g.limit)}</dd></dl>
      <div class="example"><div class="exampleHead"><small>试试这样问</small>
        <button data-copy-prompt="${item.key}" aria-label="复制示例提问">复制示例</button></div>
        <p>${esc(item.prompt)}</p>
        ${item.example?`<small>输出片段</small><p>${esc(item.example)}</p>`:""}</div>
      ${item.profile?.revised?"":authorNote(item)}
    </section>`;
  }
  const feedBtn=()=>`<button class="sBrowse secondary" data-swipe>${icon("stack")}刷一刷</button>`;
  const num=n=>String(n).padStart(2,"0");
  function heroItem(){
    const item=rows[slot];
    if(!item)return "";
    return `<div class="feature art-${item.art}">
      <button class="featureArt" data-open="${item.key}" aria-label="查看精选 Skill 示例">${skillCover(item)}</button>
      <div class="featureCopy">
      <div class="featureLabel"><i></i>精选推荐<span></span>${num(slot+1)} / ${num(Math.min(10,rows.length))}</div>
      <h1><button data-open="${item.key}">${esc(item.title)}</button></h1>
      <p>${esc(item.desc)}</p>
      <div class="sActions">${primary(item)}${saveButton(item,true)}<button class="moreExample" data-open="${item.key}">看详情 ${icon("arrow")}</button></div>
      </div>
      <div class="heroControls"><button data-step="-1" aria-label="上一个精选">${icon("left")}</button><button data-step="1" aria-label="下一个精选">${icon("right")}</button></div>
    </div>`;
  }
  function step(n){
    const max=Math.min(10,rows.length);slot=(slot+n+max)%max;
    collection();
    $("#spot").querySelector('[data-step="'+n+'"]')?.focus({preventScroll:true});
  }
  function filterSection(){
    const cats=["全部",...new Set(rows.map(x=>x.group))];
    return `<div class="sFilters"><div class="kind">${cats.map(c=>`<button data-kind="${c}" aria-pressed="${filter===c}">${c}</button>`).join("")}</div>
       <label class="sCheck"><input type="checkbox" id="onlyZip" ${direct?"checked":""}>只看可直接下载</label></div>`;
  }
  const titleLine=(t,p,side="")=>`<div class="sHeading"><div><h1>${esc(t)}</h1><p>${esc(p)}</p></div>${side}</div>`;
  const srcMsg="第三方 Skill 由作者维护，下载和访问原仓库需要联网。";
  function collection(){
    let html="",empty="",list=rows,fromDiscovery=page==="discover"||page==="search";
    if(fromDiscovery){
      const q=query.value.trim();
      if(page==="discover"&&!q&&filter==="全部"&&!direct)html+='<section id="spot" aria-label="精选推荐">'+heroItem()+'</section>';
      else if(!q)html+=titleLine("想让 AI 帮你做什么？","输入需求、Skill 名称或作者")+
        '<div class="suggest">'+["给产品拍宣传片","整理会议记录","帮我写周报","检查 Excel 表格","优化简历"].map(x=>`<button class="secondary" data-example="${x}">${x}</button>`).join("")+'</div>';
      list=skillSearch(rows,q).filter(x=>(filter==="全部"||x.group===filter)&&(!direct||x.pack||x.zip));
      html+=`<div class="sListHead"><h2>${q?"搜索结果":"发现 Skill"}<span>${list.length}</span></h2>${list.length?feedBtn():""}</div>`+filterSection();
      empty='没找到匹配的 Skill。换个说法，或试试「短视频」「简历」。<button class="secondary" data-clear-filter>查看全部</button>';
    }else if(page==="shelf"){
      const names=["全部收藏",...groups.map(g=>g.name)];
      const currentGroup=groups[group];
      list=keyList(currentGroup?currentGroup.ids.filter(id=>saved.has(id)):[...saved].reverse());
      selected=new Set([...selected].filter(id=>list.some(x=>x.key===id&&x.pack)));
      html+=titleLine("我的工具箱","收藏喜欢的技能，按用途组合，随时打包。",list.length?feedBtn():"")+
        `<div class="kind kits">${names.map((x,i)=>`<button data-kit="${i-1}" aria-pressed="${group===i-1}">${esc(x)}</button>`).join("")}</div>`;
      if(list.length){
        html+=`<div class="bulk">
          <div class="sActions" id="batch"></div><div class="sActions">
          <button data-share-list class="secondary">${icon("share")}分享清单</button>
          ${currentGroup?'<button class="secondary" data-delete-kit>删除分组</button>':""}</div>
        </div>
        <div class="kitBuild"><form id="makeKit"><input maxlength="24" placeholder="分组名，如短视频制作" required aria-label="分组名"><button>将选中项存为分组</button></form><small>仅原创包支持合并下载，作者原包请单独获取。</small></div>`;
      }
      empty='还没有收藏。点 Skill 右上角的书签，就能放进工具箱。<a class="secondary" href="#discover">去发现</a>';
    }else if(page==="shared"){
      list=keyList(shared);
      html+=titleLine("分享的 Skill 清单","共 "+list.length+" 项，收藏后可在自己的工具箱里打包。",
        list.length?'<button class="getPack" data-accept>全部收藏</button>':"");
      empty='这个清单里没有当前可用的 Skill。<a href="#discover">去发现</a>';
    }else{
      list=keyList(historyTab==="浏览记录"?seen:downloads.map(x=>x.key));
      html+=titleLine("我的记录","浏览和下载请求仅在当前设备保存。",list.length?'<button class="secondary" data-erase>清空当前记录</button>':"")+
        `<div class="kind kits">${["浏览记录","下载记录"].map(t=>`<button data-historytab="${t}" aria-pressed="${t===historyTab}">${t}</button>`).join("")}</div>`;
      if(historyTab==="下载记录")html+='<p class="sHint">记录已发起的下载，保存结果以浏览器为准。</p>';
      empty='这里还没有记录。<a class="secondary" href="#discover">去发现</a>';
    }
    visible=list;
    // 保持刷一刷的自然顺序，让推荐位下方优先展示其他技能。
    const gridItems=list.slice();
    if(page==="discover"&&!query.value.trim()&&filter==="全部"&&!direct&&list.length>3&&slot<3){
      gridItems.splice(6,0,...gridItems.splice(slot,1));
    }
    view.innerHTML=html+(list.length?`<section class="sGrid" aria-label="Skill 列表">${gridItems.map(tile).join("")}</section>`:
      `<div class="noResults">${empty}</div>`);
    if($("#batch"))batch();
    const hasPacks=rows.some(x=>x.pack);
    if(!hasPacks||!rows.some(x=>x.url))view.insertAdjacentHTML("afterbegin",`<p class="sHint" role="status">${!hasPacks?"本地技能包":"第三方目录"}加载失败。<button data-load>重新加载</button></p>`);
  }
  function batch(){
    const count=visible.filter(x=>x.pack).length;
    $("#batch").innerHTML=count?`<label class="sCheck"><input type="checkbox" id="allPacks" ${count===selected.size?"checked":""}>全选原创</label>
      <button class="getPack" data-bundle ${selected.size?"":"disabled"}>${icon("download")}打包下载（${selected.size}）</button>`:"<span>此清单仅含第三方技能</span>";
    if($("#makeKit"))$("#makeKit").hidden=!count;
  }
  function mark(item){
    seen=[item.key,...seen.filter(x=>x!==item.key)].slice(0,100);saveLocal("seen",seen);
  }
  function drawDetail(item){
    const p=item.pack;
    const install= p?`<h3>下载后怎么用</h3>
        <p>解压后保留 <code>${item.id}</code> 整个文件夹，内含说明和参考示例。手机上也可以下载，再传到使用 AI 的电脑。</p>
        <p>以 Codex 为例，将文件夹放入项目的 <code>.agents/skills/</code> 目录，打开该项目后输入 <code>$${item.id}</code> 并附上你的材料。</p>
        <details><summary>包内文件和校验信息</summary><pre>${esc(Object.keys(p.files).join("\n"))}\n\nSHA-256\n${esc(p.sha256)}</pre></details>
        <details><summary>阅读 SKILL.md</summary><pre>${esc(p.files["SKILL.md"])}</pre></details>`:
      `<h3>获取方式</h3><p>${item.zip?"作者提供了独立 ZIP，点击按钮即可从 GitHub 获取。":"暂未确认作者提供单独安装包。可查看技能目录，或下载整个仓库并查找对应文件夹。"}${item.hasScripts?" 此目录含脚本。":""}请先阅读作者的许可、依赖和安装说明。</p>
      <p class="sHint">${esc(item.repo)} · ${item.ref==="main"?"默认分支":esc(item.ref.slice(0,9))}${item.count?` · ${item.count} 个文件`:""}</p>
      <div class="sActions">${item.zip?ext(item.url,"查看目录","secondary"):""}${ext(item.repoZip,icon("download")+"下载整个仓库 ZIP","secondary")}</div>`;
    sheet.innerHTML=`<div class="sTop"><span>${origin(item)}　/　${esc(item.group)}</span>${closeBtn}</div>
      <div class="sDetail"><h2 id="skillTitle">${esc(item.title)}</h2><p>${esc(item.guide.ability)}</p>
        ${item.profile?.revised?authorNote(item):""}
        <div class="sHint">${p?`独立 ZIP · ${(p.size/1024).toFixed(1)} KB · MIT · 纯文本，无附带脚本`:srcMsg}</div>
        <div class="sActions">${primary(item)}${saveButton(item,true)}<button class="secondary" data-share-one="${item.key}">${icon("share")}分享</button></div>
        ${guideDetail(item)}${install}</div><div class="sFeedback" role="status" hidden></div>`;
    if(!sheet.open)sheet.showModal();
    sheet.scrollTop=0;
  }
  function openDetail(key){
    if(!items.has(key))return;
    history.pushState({skill:true,back:location.hash},"","#skill="+key);
    mark(items.get(key));drawDetail(items.get(key));
  }
  function closeSheet(){
    if(history.state?.skill){history.back();return}
    history.replaceState(null,"","#discover");sheet.close();navigate(true);
  }
  function drawReel(n){
    atReel=(n+visible.length)%visible.length;
    const item=visible[atReel];
    mark(item);
    reels.innerHTML=`<div class="sTop"><span>刷一刷　${atReel+1} / ${visible.length}</span><button data-end aria-label="退出刷一刷">${icon("close")}</button></div>
      <div class="reelBody">
        <div class="reelPreview art-${item.art}">${skillCover(item)}</div>
        <div class="sDetail">
          <div class="sHint">${item.group}　·　${origin(item)}　·　${tag(item)}</div>
          <h2>${esc(item.title)}</h2><p class="reelDesc">${esc(item.desc)}</p>
          <div class="sActions">${primary(item)}${saveButton(item,true)}<button class="secondary" data-peek="${item.key}">详情</button></div>
          ${guidePreview(item)}
        </div>
      </div>
      <div class="stepper"><button class="secondary" data-reel="-1">${icon("left")}上一个</button><span>上下滑动切换</span><button class="secondary" data-reel="1">下一个${icon("right")}</button></div>
      <div class="sFeedback" role="status" hidden></div>`;
    if(!reels.open)reels.showModal();
    reels.querySelector(".reelBody").scrollTop=0;
  }
  let point=null,locked=0;
  function startTouch(e){const t=e.touches[0];point=t?[t.clientX,t.clientY]:null}
  function endTouch(e){
    if(!point||!e.changedTouches[0])return;
    const dx=point[0]-e.changedTouches[0].clientX,dy=point[1]-e.changedTouches[0].clientY;
    point=null;
    if(reels.open&&Math.abs(dy)>50&&Math.abs(dy)>Math.abs(dx)){
      const p=reels.querySelector(".reelBody");
      if(dy>0?p.scrollHeight-p.clientHeight-p.scrollTop<3:p.scrollTop<3)drawReel(Math.sign(dy));
    }else if(e.target.closest("#spot")&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))step(Math.sign(dx));
  }
  for (const node of [view,reels]){
    node.addEventListener("touchstart",startTouch,{passive:true});
    node.addEventListener("touchend",endTouch,{passive:true});
  }
  reels.addEventListener("keydown",e=>{
    if(["ArrowDown","ArrowUp","ArrowLeft","ArrowRight"].includes(e.key)){
      e.preventDefault();drawReel(atReel+(/Up|Left/.test(e.key)?-1:1));
    }
  });
  reels.addEventListener("wheel",e=>{
    const p=reels.querySelector(".reelBody");
    if(!p||Math.abs(e.deltaY)<14||performance.now()<locked)return;
    if(e.deltaY>0?p.scrollHeight-p.clientHeight-p.scrollTop<3:p.scrollTop<3){
      e.preventDefault();locked=performance.now()+500;drawReel(atReel+Math.sign(e.deltaY));
    }
  },{passive:false});
  function record(list){
    const keys=new Set(list.map(x=>x.key));
    downloads=[...list.map(x=>({key:x.key,ref:dataId(x)})),...downloads.filter(x=>!keys.has(x.key))].slice(0,100);
    saveLocal("downloads",downloads);
  }
  function download(list){
    if(!list.length||list.some(x=>!x?.pack))return notice("请选择可合并的原创 Skill");
    try{
      const filename=list.length===1?list[0].id+".zip":"skill-toolbox.zip";
      const bytes=zipSkills(list.map(x=>x.pack));
      const obj=URL.createObjectURL(new Blob([bytes],{type:"application/zip"}));
      const a=document.createElement("a");a.href=obj;a.download=filename;
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(obj),60000);
      record(list);notice("已发起下载 · "+filename);
    }catch{notice("没有生成完整下载包，请刷新后再试")}
  }
  async function share(list){
    const code="skills:"+list.map(x=>x.key).join(",");
    const txt=isFile?code:(native?"https://chen8-hub.github.io/github-explorer-app/":asHref)+"#kit="+code.slice(7);
    try{await navigator.clipboard.writeText(txt);notice(isFile?"清单码已复制，粘贴到集市搜索框即可打开":"清单链接已复制")}
    catch{window.prompt(isFile?"复制清单码，粘贴到集市搜索框即可打开":"复制清单链接",txt)}
  }
  async function copyPrompt(key){
    const text=items.get(key)?.prompt;
    if(!text)return;
    try{await navigator.clipboard.writeText(text);notice("示例已复制，替换成自己的材料就能提问")}
    catch{window.prompt("复制这段示例提问",text)}
  }
  function keep(){
    const ok=saveLocal("saved",[...saved])&&saveLocal("groups",groups);
    navState();return ok;
  }
  function toggle(key){
    const item=items.get(key);if(!item)return;
    const on=!saved.has(key);
    if(on)saved.add(key);
    else{
      saved.delete(key);selected.delete(key);
      for(const g of groups)g.ids=g.ids.filter(x=>x!==key);
      const currentGroup=groups[group];
      groups=groups.filter(g=>g.ids.length);
      group=groups.indexOf(currentGroup);
    }
    const ok=keep();
    if(page!=="shelf"||!reels.open)collection();
    for(const b of document.querySelectorAll("#skillSheet [data-heart],#reels [data-heart]")) {
      if(b.dataset.heart===key)b.outerHTML=saveButton(item,true);
    }
    notice(!ok?"本机没有保存权限，本次更改仅在当前页面生效":on?"已收藏到工具箱":"已从工具箱移除");
  }
  function act(e){
    const el=e.target.closest("button,a");
    if(!el){
      const tile=e.target.closest(".sTile");
      if(tile&&!e.target.closest("input,label")&&!window.getSelection()?.toString())openDetail(tile.dataset.sid);
      return;
    }
    const d=el.dataset;
    if(d.open)openDetail(d.open);
    else if(d.peek){reels.close();openDetail(d.peek)}
    else if(d.heart)toggle(d.heart);
    else if(d.step)step(+d.step);
    else if(d.get)download([items.get(d.get)]);
    else if(d.authorzip)record([items.get(d.authorzip)]);
    else if(d.kind){filter=d.kind;collection()}
    else if(d.shareOne)share([items.get(d.shareOne)]);
    else if(d.copyPrompt)copyPrompt(d.copyPrompt);
    else if(d.example){query.value=d.example;findSkills()}
    else if(d.kit){group=+d.kit;selected.clear();collection()}
    else if(d.reel)drawReel(atReel+Number(d.reel));
    else if(d.historytab){historyTab=d.historytab;collection()}
    else if("swipe" in d)drawReel(0);
    else if("end" in d)reels.close();
    else if("shareList" in d)share(visible);
    else if("dismissSkill" in d)closeSheet();
    else if("bundle" in d)download(keyList([...selected]));
    else if("accept" in d){
      for(const x of visible)saved.add(x.key);
      group=-1;notice(keep()?"已加入我的工具箱":"本次收藏仅在当前页面生效");location.hash="shelf";
    }else if("deleteKit" in d&&groups[group]&&confirm("删除这个分组？其中的收藏会保留。")){
      groups.splice(group,1);group=-1;keep();collection();
    }else if("clearFilter" in d){filter="全部";direct=false;query.value="";collection()}
    else if("erase" in d&&confirm("确定清空"+historyTab+"？")){
      if(historyTab==="浏览记录"){seen=[];saveLocal("seen",seen)}
      else{downloads=[];saveLocal("downloads",downloads)}
      collection();
    }else if("load" in d){ready=null;navigate(true)}
  }
  for(const node of [view,sheet,reels])node.addEventListener("click",act);
  for(const modal of [sheet,reels])modal.addEventListener("click",e=>{
    const r=modal.getBoundingClientRect();
    if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){
      if(modal===sheet)closeSheet();else modal.close();
    }
  });
  reels.addEventListener("close",()=>{if(active&&["shelf","mine"].includes(page))collection()});
  sheet.addEventListener("cancel",e=>{e.preventDefault();closeSheet()});
  view.addEventListener("change",e=>{
    const field=e.target;
    if(field.id==="onlyZip"){direct=field.checked;collection()}
    if(field.id==="allPacks"){selected=new Set(field.checked?visible.filter(x=>x.pack).map(x=>x.key):[]);collection()}
    if(field.dataset.select){
      if(field.checked)selected.add(field.dataset.select);else selected.delete(field.dataset.select);
      batch();
    }
  });
  view.addEventListener("submit",e=>{
    if(e.target.id!=="makeKit")return;
    e.preventDefault();
    const name=e.target.querySelector("input").value.trim();
    if(!selected.size)return notice("请先勾选要分组的原创技能");
    if(!name||name==="全部收藏"||groups.some(x=>x.name===name))return notice("请输入新的分组名");
    groups.push({name,ids:[...selected]});group=groups.length-1;
    const ok=keep();collection();notice(ok?"分组已保存":"本次分组仅在当前页面生效");
  });
  function findSkills(){
    if(query.value.startsWith("skills:")){
      const keys=keyList(query.value.slice(7).trim().split(","));
      if(keys.length){query.value="";location.hash="kit="+keys.map(x=>x.key).join(",");return}
    }
    if(page!=="search"&&page!=="discover"){location.hash="search";return}
    collection();window.scrollTo(0,0);
  }
  $("#skillSearch").onsubmit=e=>{e.preventDefault();findSkills()};
  query.oninput=e=>{if(!e.isComposing)findSkills()};
  query.addEventListener("paste",e=>{
    const text=e.clipboardData?.getData("text/plain").trim();
    if(text?.startsWith("skills:")&&text.length<=40000){
      e.preventDefault();query.value=text;findSkills();
    }
  });
  query.addEventListener("compositionend",findSkills);
  $nav.addEventListener("click",e=>{
    const tab=e.target.closest("a")?.dataset.nav;
    if(tab==="discover"){query.value="";direct=false;filter="全部";slot=0;if(page==="discover"){collection();window.scrollTo(0,0)}}
    if(tab==="search")query.focus();
  });
  async function load(){
    const [packs,sources]=await Promise.all(["packs/index.json","data/skill-sources.json"].map(url=>request(url).catch(()=>null)));
    rows=getSkills(packs,sources);
    items=new Map(rows.map(x=>[x.key,x]));
    if(native)refreshSources(packs);
  }
  async function refreshSources(packs){
    // 安装版先用随包目录；只刷新公开数据，不更新本地可执行文件。
    try{
      const remote=await request("https://chen8-hub.github.io/github-explorer-app/data/skill-sources.json");
      const fresh=getSkills(packs,remote);
      if(!fresh.some(x=>x.url)||fresh.length!==fresh.filter(x=>x.pack).length+remote.sources.length)return;
      if(sheet.open||reels.open)return;
      rows=fresh;items=new Map(rows.map(x=>[x.key,x]));
      if(active&&page)collection();
    }catch{}
  }
  async function navigate(enabled){
    active=enabled;
    if(!enabled){sheet.close();reels.close();lastPage="";window.scrollTo(0,0);return}
    const hash=location.hash.slice(1);
    const id=hash.startsWith("skill=")?hash.slice(6):"";
    if(!id)sheet.close();
    if(reels.open)reels.close();
    ready??=load();await ready;
    if(!active||hash!==location.hash.slice(1))return;
    if(id&&items.has(id)){
      if(!page){page="discover";navState();collection()}
      mark(items.get(id));drawDetail(items.get(id));return;
    }
    if(id)notice("此 Skill 已不在当前目录中");
    page=hash.startsWith("kit=")?"shared":["shelf","search","mine"].includes(hash)?hash:"discover";
    if(page==="shared")shared=hash.slice(4).split(",").slice(0,500);
    if(!["discover","search"].includes(page))query.value="";
    if(page!==lastPage){
      selected.clear();filter="全部";direct=false;
      window.scrollTo(0,0);lastPage=page;
    }
    navState();collection();
    if(page==="search")query.focus({preventScroll:true});
  }
  return {navigate};
}
