function L(o){const r=o*Math.PI/180,e=Math.sin(r);return{angle:r,intensity:e,footprint:1/e}}const z=[{id:"compare",type:"switch",label:"顯示直射比較線",default:!0},{id:"altitude",type:"range",label:"太陽高度角",unit:"°",min:15,max:90,step:1,default:90}],w={controls:z},C="http://www.w3.org/2000/svg",y=w.controls.find(o=>o.id==="altitude").default,v=w.controls.find(o=>o.id==="compare").default,E=(o,r)=>{const e=document.createElementNS(C,"svg");e.setAttribute("viewBox","0 0 540 340"),e.setAttribute("role","img"),e.setAttribute("aria-label","平行光照射水平地面的剖面，粗實線標示受光範圍，開啟比較時以虛線標示直射範圍。當前數值見觀察資訊。"),e.classList.add("sun-diagram"),o.append(e);let i=y,c=v;function f(){const{angle:a,intensity:s,footprint:l}=L(i),t=232,n=337,p=184,d=27,h=n-d*l,$=n+d*l,x=p*Math.cos(a),k=p*Math.sin(a),g=t-k,M=n-42*Math.cos(a),b=t-42*Math.sin(a),m=Math.round(s*100),H=[-1,-.5,0,.5,1].map(A=>{const u=n+A*d*l;return`<path d="M${u-x} ${g}L${u} ${t-1}" marker-end="url(#sun-ray-arrow)"/>`}).join("");e.innerHTML=`
      <defs>
        <marker id="sun-ray-arrow" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0 0L6 3 0 6z" fill="var(--target)"/>
        </marker>
      </defs>
      <path d="M26 ${t}H514V263H26z" fill="#1a3749"/>
      <path d="M26 ${t}H514" stroke="var(--reference)" opacity=".75" stroke-width="1.5"/>
      <path d="M${h-x} ${g}H${$-x}L${$} ${t}H${h}z" fill="var(--target)" opacity=".14"/>
      <g fill="none" stroke="var(--target)" stroke-width="1.8">${H}</g>
      <path d="M${n-42} ${t} A42 42 0 0 1 ${M} ${b}" fill="none" stroke="var(--reference)" stroke-width="1.5"/>
      <text x="${n-56}" y="${t-15}" text-anchor="end" fill="var(--reference)">${i}°</text>
      <path d="M${h} ${t}H${$}" stroke="var(--target)" stroke-width="5"/>
       ${c?`
         <path d="M${n-d} ${t+10}h${d*2}" stroke="var(--reference)" stroke-dasharray="5 4" stroke-width="2"/>
         <text x="${n-d-16}" y="${t+15}" text-anchor="end" fill="var(--reference)">直射比較線</text>
       `:""}
       <text x="${n}" y="${t+34}" text-anchor="middle" fill="var(--target)">受光範圍</text>
      <text x="36" y="38" fill="var(--target)">平行光束</text>
      <text x="501" y="${t+19}" text-anchor="end" fill="var(--reference)">水平地面</text>
      <text x="36" y="290" class="sun-label">受光面積　${l.toFixed(2)} 倍</text>
      <text x="36" y="317" class="sun-label">單位面積受光強度　${m}%</text>
      <rect x="316" y="304" width="178" height="12" fill="#375467" stroke="#7599aa"/>
      <rect x="316" y="304" width="${178*s}" height="12" fill="var(--target)"/>
    `,r.control("altitude",{value:i}),r.control("compare",{value:c}),r.summary(`高度角 ${i}°｜受光面積為直射的 ${l.toFixed(2)} 倍，單位面積受光強度為直射的 ${m}%。`,null)}return r.view("水平地面｜側面剖面"),f(),{handleControl(a,s){const l=c;a==="altitude"&&typeof s=="number"&&(i=s),a==="compare"&&typeof s=="boolean"&&(c=s),f(),a==="altitude"&&i<=45&&r.guideEvent?.("lower-angle"),a==="compare"&&c!==l&&r.guideEvent?.("compare")},reset(){i=y,c=v,f()},dispose(){e.remove()}}};export{E as mountLesson};
