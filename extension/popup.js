const APP_ORIGIN = "https://studypilotf.lovable.app";
const API = globalThis.STUDYPILOT_CONFIG;
const DEFAULT_BLOCKED = ["youtube.com","instagram.com","facebook.com","reddit.com","x.com","twitter.com","netflix.com","tiktok.com","snapchat.com","primevideo.com","hotstar.com","twitch.tv","discord.com"];
const $ = (selector) => document.querySelector(selector);
let session = null;
let profile = null;
let timer = null;
let selectedMinutes = 25;
let saveLocked = false;

function toast(message){const node=$("#toast");node.textContent=message;node.classList.add("show");setTimeout(()=>node.classList.remove("show"),1800)}
function show(id){document.querySelectorAll(".view").forEach((view)=>view.classList.add("hidden"));$(id).classList.remove("hidden")}
function cleanHost(value){return String(value||"").trim().toLowerCase().replace(/^https?:\/\//,"").replace(/^www\./,"").replace(/\/.*$/,"")}
function format(seconds){const n=Math.max(0,Math.floor(seconds));return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map((v)=>String(v).padStart(2,"0")).join(":")}
function currentSeconds(){return timer?timer.base+(timer.startedAt?(Date.now()-timer.startedAt)/1000:0):0}
function authHeaders(extra={}){return {...extra,apikey:API.publishableKey,Authorization:`Bearer ${session.access_token}`}}

async function api(path, options={}){
  const response=await fetch(`${API.url}${path}`,{...options,headers:authHeaders({"Content-Type":"application/json",...(options.headers||{})})});
  if(response.status===401&&session?.refresh_token){await refreshSession();return api(path,options)}
  const text=await response.text();const body=text?JSON.parse(text):null;if(!response.ok)throw new Error(body?.message||body?.error_description||"Request failed");return body
}
async function saveSession(next){session=next;await chrome.storage.local.set({authSession:next})}
async function refreshSession(){const response=await fetch(`${API.url}/auth/v1/token?grant_type=refresh_token`,{method:"POST",headers:{apikey:API.publishableKey,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:session.refresh_token})});if(!response.ok)throw new Error("Your session expired. Sign in again.");await saveSession(await response.json())}
async function login(email,password){const response=await fetch(`${API.url}/auth/v1/token?grant_type=password`,{method:"POST",headers:{apikey:API.publishableKey,"Content-Type":"application/json"},body:JSON.stringify({email,password})});const body=await response.json();if(!response.ok)throw new Error(body.error_description||body.msg||"Sign in failed");await saveSession(body)}
async function loadProfile(){const rows=await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=id,name,email,subjects,planner_prefs,timer_state`);profile=rows[0];if(!profile)throw new Error("StudyPilot profile not found");timer=profile.timer_state?.countUp||null;await syncSettingsFromProfile();paintApp()}
async function patchProfile(patch){await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(patch)})}

async function syncSettingsFromProfile(){const prefs=profile.planner_prefs&&typeof profile.planner_prefs==="object"?profile.planner_prefs:{};const blockedSites=Array.isArray(prefs.blockedSites)?prefs.blockedSites:DEFAULT_BLOCKED;const focusMode=["off","pause","subtract"].includes(prefs.distractionMode)?prefs.distractionMode:"pause";const dailyLimits=prefs.dailySiteLimits&&typeof prefs.dailySiteLimits==="object"?prefs.dailySiteLimits:{};await chrome.storage.local.set({blockedSites,focusMode,dailyLimits})}
function subjects(){return Array.isArray(profile?.subjects)&&profile.subjects.length?profile.subjects:["Study"]}
function paintApp(){show("#appView");$("#identity").textContent=profile.name||session.user.email;const select=$("#subject");select.innerHTML="";subjects().forEach((name)=>{const option=document.createElement("option");option.value=name;option.textContent=name;select.appendChild(option)});if(timer?.subject)select.value=timer.subject;paintTimer();paintNuclear()}
function paintTimer(){$("#clock").textContent=format(currentSeconds());$("#timerStart").disabled=Boolean(timer?.startedAt);$("#timerPause").disabled=!timer?.startedAt;$("#timerSave").disabled=!timer||saveLocked}
async function persistTimer(){const timerState={...(profile.timer_state||{}),countUp:timer};profile.timer_state=timerState;await patchProfile({timer_state:timerState})}
async function startTimer(){const subject=$("#subject").value||"Study";if(timer&&timer.subject!==subject&&currentSeconds()>=5)await saveTimer();timer={subject,base:timer?.subject===subject?timer.base:0,startedAt:Date.now(),firstStartedAt:timer?.subject===subject?timer.firstStartedAt:Date.now()};paintTimer();await persistTimer();toast("Timer started")}
async function pauseTimer(){if(!timer?.startedAt)return;timer={...timer,base:currentSeconds(),startedAt:null};paintTimer();await persistTimer();toast("Timer paused")}
async function resetTimer(){timer=null;paintTimer();await persistTimer();toast("Timer reset")}
async function saveTimer(){if(!timer||saveLocked)return;saveLocked=true;const seconds=Math.round(currentSeconds());const finished=timer;timer=null;paintTimer();try{await persistTimer();if(seconds>=5){const now=new Date();await api("/rest/v1/study_sessions",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({user_id:session.user.id,subject:finished.subject,mode:"countup",seconds,day:now.toLocaleDateString("en-CA"),started_at:new Date(finished.firstStartedAt).toISOString(),ended_at:now.toISOString()})})}toast("Study time saved")}catch(error){timer=finished;paintTimer();toast(error.message)}finally{saveLocked=false;paintTimer()}}

async function nuclearStatus(){return new Promise((resolve)=>chrome.runtime.sendMessage({type:"nuclear.status"},resolve))}
async function paintNuclear(){const status=await nuclearStatus();const active=status?.active;$("#durationRow").classList.toggle("hidden",active);$("#nuclearStart").classList.toggle("hidden",active);$("#nuclearStatus").textContent=active?"Locked":"Ready";$("#nuclearTitle").textContent=active?format(Math.ceil((status.until-Date.now())/1000)):"Lock distractions";$("#nuclearCopy").textContent=active?"Distracting sites are blocked. This session cannot be stopped from StudyPilot.":"Choose a duration. Once started, the session cannot be stopped inside StudyPilot."}
function chosenMinutes(){return Math.min(1440,Math.max(1,Number($("#customMinutes").value)||selectedMinutes))}
async function startNuclear(){const result=await new Promise((resolve)=>chrome.runtime.sendMessage({type:"nuclear.start",minutes:chosenMinutes()},resolve));if(!result?.ok){toast(result?.reason==="permission"?"Site-blocking permission is required":"Could not start Nuclear Mode");return}$("#warningDialog").close();toast("Nuclear Mode started");paintNuclear()}

async function paintSettings(){const state=await chrome.storage.local.get({blockedSites:DEFAULT_BLOCKED,focusMode:"pause",dailyLimits:{}});$("#focusMode").value=state.focusMode;const list=$("#siteList");list.innerHTML="";state.blockedSites.forEach((host)=>{const chip=document.createElement("span");chip.className="site";chip.append(host);const remove=document.createElement("button");remove.textContent="×";remove.title=`Remove ${host}`;remove.onclick=async()=>{await chrome.storage.local.set({blockedSites:state.blockedSites.filter((site)=>site!==host)});paintSettings()};chip.append(remove);list.append(chip)});const limits=$("#limitList");limits.innerHTML="";Object.entries(state.dailyLimits).forEach(([host,minutes])=>{const row=document.createElement("div");row.className="limit";const name=document.createElement("strong");name.textContent=host;const amount=document.createElement("span");amount.textContent=Number(minutes)>=60?`${Math.floor(Number(minutes)/60)}h ${Number(minutes)%60}m`:`${minutes} min`;const remove=document.createElement("button");remove.textContent="×";remove.title=`Remove ${host} limit`;remove.onclick=async()=>{const next={...state.dailyLimits};delete next[host];await chrome.storage.local.set({dailyLimits:next});paintSettings()};row.append(name,amount,remove);limits.append(row)})}
async function saveSettings(){const state=await chrome.storage.local.get({blockedSites:DEFAULT_BLOCKED,focusMode:"pause",dailyLimits:{}});if(Object.keys(state.dailyLimits).length){const allowed=await chrome.permissions.request({origins:["<all_urls>"]});if(!allowed){toast("Site access is needed for daily limits");return}}const prefs={...(profile.planner_prefs||{}),blockedSites:state.blockedSites,distractionMode:$("#focusMode").value,autoPauseDistractions:$("#focusMode").value!=="off",dailySiteLimits:state.dailyLimits};await chrome.storage.local.set({focusMode:$("#focusMode").value});await patchProfile({planner_prefs:prefs});profile.planner_prefs=prefs;chrome.runtime.sendMessage({type:"settings.changed"});show("#appView");toast("Focus settings saved")}

async function boot(){
  const stored=await chrome.storage.local.get("authSession");session=stored.authSession||null;
  if(session){try{if((session.expires_at||0)*1000<Date.now()+30_000)await refreshSession();await loadProfile()}catch{session=null;await chrome.storage.local.remove("authSession");show("#loginView")}}else show("#loginView");
  setInterval(()=>{paintTimer();paintNuclear()},1000);
}

$("#loginForm").addEventListener("submit",async(event)=>{event.preventDefault();$("#loginError").textContent="";$("#loginButton").disabled=true;try{await login($("#email").value,$("#password").value);await loadProfile()}catch(error){$("#loginError").textContent=error.message}finally{$("#loginButton").disabled=false}});
$("#openHome").onclick=()=>chrome.tabs.create({url:`${APP_ORIGIN}/#get-started`});
$("#settingsButton").onclick=()=>{if(!session){toast("Sign in first");return}show("#settingsView");paintSettings()};
$(".back").onclick=()=>show("#appView");
$("#timerStart").onclick=()=>startTimer().catch((error)=>toast(error.message));
$("#timerPause").onclick=()=>pauseTimer().catch((error)=>toast(error.message));
$("#timerSave").onclick=()=>saveTimer().catch((error)=>toast(error.message));
$("#timerReset").onclick=()=>resetTimer().catch((error)=>toast(error.message));
document.querySelectorAll("[data-path]").forEach((button)=>button.onclick=()=>chrome.tabs.create({url:APP_ORIGIN+button.dataset.path}));
document.querySelectorAll(".duration").forEach((button)=>button.onclick=()=>{document.querySelectorAll(".duration").forEach((node)=>node.classList.remove("active"));button.classList.add("active");selectedMinutes=Number(button.dataset.minutes);$("#customMinutes").value=""});
$("#customMinutes").oninput=()=>document.querySelectorAll(".duration").forEach((node)=>node.classList.remove("active"));
$("#nuclearStart").onclick=()=>{$("#warningText").textContent=`Your distracting sites will be locked for ${chosenMinutes()} minutes. You cannot end this session from StudyPilot.`;$("#warningDialog").showModal()};
$("#warningCancel").onclick=()=>$("#warningDialog").close();$("#warningConfirm").onclick=startNuclear;
$("#siteAdd").onclick=async()=>{const host=cleanHost($("#siteInput").value);if(!host)return;const state=await chrome.storage.local.get({blockedSites:DEFAULT_BLOCKED});await chrome.storage.local.set({blockedSites:[...new Set([...state.blockedSites,host])]});$("#siteInput").value="";paintSettings()};
$("#limitAdd").onclick=async()=>{const host=cleanHost($("#limitSite").value);const minutes=Math.min(1440,Math.max(1,Math.round(Number($("#limitMinutes").value)||0)));if(!host||!minutes)return;const state=await chrome.storage.local.get({dailyLimits:{}});await chrome.storage.local.set({dailyLimits:{...state.dailyLimits,[host]:minutes}});$("#limitSite").value="";$("#limitMinutes").value="";paintSettings()};
$("#settingsSave").onclick=()=>saveSettings().catch((error)=>toast(error.message));
$("#signOut").onclick=async()=>{await chrome.storage.local.remove("authSession");session=null;profile=null;timer=null;$("#identity").textContent="Focus extension";show("#loginView")};
boot().catch((error)=>{show("#loginView");$("#loginError").textContent=error.message});