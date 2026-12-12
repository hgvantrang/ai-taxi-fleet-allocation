const api = location.hostname === "hgvantrang.github.io" ? "https://fleetiq-manhattan-planner.hgvantrang.workers.dev" : "";
const $=id=>document.getElementById(id);
const show=(id,text)=>{$(id).textContent=text;};
const element=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
const fmt=(n,d=0)=>Number.isFinite(n)?n.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}):"â€”";
const time=s=>new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(new Date(s));
let request=0;
function clearPlan() {
  for(const id of ["zones","working","sources","answer"]) $(id).replaceChildren();
  show("period","New York operating time Â· 8 selected taxi zones");
  $("cards").replaceChildren();
  for(const label of ["Available fleet","Allocated","Reserve","Uncovered need"]) {
    const card=element("div","");card.className="card";card.append(element("span",label),element("b","â€”"));$("cards").append(card);
  }
  $("empty").hidden=false;
}
function render(d) {
  show("period",time(d.target_hour)+" to "+time(d.weather.valid_until));
  const ok=d.status==="ready",rehearsal=d.mode==="rehearsal";
  show("status",[rehearsal?"Rehearsal Â· fictional resource scenario":"Live sheet Â· fictional resources",ok?"Ready for manager review":d.warnings.join(" ")].join(" | "));
  $("status").classList.toggle("warn",!ok||rehearsal);
  show("sources",d.source.type+" Â· fleet retrieved "+time(d.source.retrieved_at)+". Open-Meteo retrieved "+time(d.weather.retrieved_at)+
    ". Interval total "+fmt(d.weather.precipitation_mm,2)+" mm; rain "+fmt(d.weather.rain_mm,2)+" mm; snow "+fmt(d.weather.snowfall_cm,2)+" cm. Policy "+d.policy_version+" Â· "+d.summary_version+
    ". M1 uses zone, weekday and hour. Supported rain compares a separate dry-baseline workload with M1. Share and utilization are scenario inputs. Minimums and locks precede priority, relative unmet need and zone ID. Google publication may lag edits. Decision "+d.decision_id+".");
  if(d.totals) {
    const k=["available","allocated","reserve","shortage"];
    [...$("cards").querySelectorAll("b")].forEach((el,i)=>el.textContent=fmt(d.totals[k[i]]));
    $("sources").append(" Fleet requirement "+fmt(d.totals.required)+". Coverage "+(d.totals.coverage===null?"N/A":fmt(d.totals.coverage*100,1)+"%")+".");
  }
  $("empty").hidden=d.zones.length>0;
  function working(z) {
    show("working",z.name+" Â· "+z.key+" [TLC, WX, FLEET, POLICY]. M1 market "+fmt(z.market_trips,1)+
      " pickups Ã— "+fmt(z.market_share*100,1)+"% share = "+fmt(z.company_trips,1)+" company trips; "+fmt(z.duration,1)+
      " minutes per trip at "+fmt(z.utilization*100,1)+"% utilization. Baseline "+z.base_required+" vehicles. Dry market "+fmt(z.dry_market_trips,1)+
      ", rain factor "+fmt(z.weather_factor,3)+", contingency "+fmt(z.wet_required)+" vehicles. P50 / P75 / P90: "+z.thresholds.map(v=>fmt(v,1)).join(" / ")+
      " ("+z.support+" training hours). Actual / effective stock "+z.current_actual+" / "+z.current+
      "; effective precipitation "+fmt(z.effective_rain_mm,2)+" mm. Bounds "+z.min+"â€“"+z.max+", priority "+z.priority+
      (z.locked?", no transfer out":"")+(z.closed?", closed":"")+". Fleet status: "+(z.fleet_status||"manual review")+".");
  }
  for(const z of d.zones){
    const tr=document.createElement("tr"), name=element("td",""),btn=element("button",z.name);
    btn.className="link";btn.onclick=()=>working(z);name.append(btn);tr.append(name);
    for(const v of [z.demand_level,z.current,z.required,z.allocated,z.transfer,z.shortage]) tr.append(element("td",v??"â€”"));
    $("zones").append(tr);
  }
  if(d.zones.length) working(d.zones[0]);
}
async function ask(question){
  const scenario=$("mode").value==="scenario"&&Boolean(api);
  $("rehearsal-panel").hidden=!scenario;
  const rehearsal=scenario&&$("use-overrides").checked?{zone:161,rain:$("rain-input").valueAsNumber,vehicles:$("stock-input").valueAsNumber}:undefined;
  const seq=++request;clearPlan();show("ai-state","Awaiting response");show("status","Fetching fleet configuration and next-hour weatherâ€¦");
  try{
    const resp=await fetch(api+"/api/ask",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,mode:$("mode").value,rehearsal})});
    const data=await resp.json();
    if(seq!==request)return;
    if(!resp.ok)throw Error(data.error||"Source unavailable.");
    render(data.decision); show("ai-state",data.ai_status==="available"?"Workers AI ? verified rationale":"AI "+data.ai_status+" ? deterministic evidence"); show("answer",data.answer);
  }catch(e){if(seq!==request)return;show("ai-state","AI unavailable");show("status","Manual review Â· "+e.message);$("status").classList.add("warn");show("empty","Allocation unavailable until both sources are valid.");}
}
$("apply-rehearsal").onclick=()=>ask("Rehearse next hour allocation");
$("refresh").onsubmit=e=>{e.preventDefault();ask("Next hour allocation");};
$("mode").onchange=()=>ask("Next hour allocation");
$("ask").onsubmit=e=>{e.preventDefault();ask($("question").value);};
try {
  const res=await fetch("data/historical-summary.json");if(!res.ok)throw Error("Historical summary unavailable.");
  const summary=await res.json();
  for(const r of summary.historical_insights){const opt=element("option",r.question);opt.value=r.id;$("insights").append(opt);}
  const insight=()=>{const r=summary.historical_insights.find(i=>i.id===$("insights").value);show("finding",r.finding);show("limit",r.limitation+" ["+r.id+", TLC]");};
  $("insights").onchange=()=>{insight();const selected=$("insights").selectedOptions[0];$("question").value=selected.textContent;ask(selected.value);};insight();
}catch(e){show("limit",e.message);}
if(api){try{const health=await (await fetch(api+"/api/health",{cache:"no-store"})).json();if(!health.sheet_configured)$("mode").value="scenario";}catch{}}
ask("Next hour allocation");
