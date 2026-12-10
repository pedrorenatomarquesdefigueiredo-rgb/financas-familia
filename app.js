// Gestão Financeira Familiar — app multi-família (Firebase, plano gratuito)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, sendEmailVerification, signOut, updateProfile, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc,
  collection, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDCSEuvIl-DjhXtCYGDjQgVkQWE5GdtxoI",
  authDomain: "familia-marques-213d4.firebaseapp.com",
  projectId: "familia-marques-213d4",
  storageBucket: "familia-marques-213d4.firebasestorage.app",
  messagingSenderId: "139864308558",
  appId: "1:139864308558:web:f9d55392dc1379934abc1f"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app); auth.languageCode = "pt";
const db = initializeFirestore(app, { localCache: persistentLocalCache() });

// ---------- utilidades ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const brl = v => (Number(v)||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const dBR = s => s ? s.split("-").reverse().join("/") : "";
const hoje = () => new Date().toISOString().slice(0,10);
const addDias = (s,n) => { const d=new Date(s+"T12:00:00"); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
const addMeses = (s,n) => { const d=new Date(s+"T12:00:00"); const dia=d.getDate(); d.setDate(1); d.setMonth(d.getMonth()+n); const ult=new Date(d.getFullYear(),d.getMonth()+1,0).getDate(); d.setDate(Math.min(dia,ult)); return d.toISOString().slice(0,10); };
const num = v => { if (typeof v==="number") return v; v=String(v||"").trim().replace(/[R$\s]/g,""); if (v.includes(",")) v=v.replace(/\./g,"").replace(",","."); return parseFloat(v)||0; };
function toast(m){ const t=$("#toast"); t.textContent=m; t.classList.remove("hidden"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.add("hidden"),2600); }
function erroPt(e){ const c=e?.code||""; const m={
  "auth/invalid-credential":"E-mail ou senha incorretos.","auth/wrong-password":"Senha incorreta.","auth/user-not-found":"Usuário não encontrado.",
  "auth/email-already-in-use":"Este e-mail já tem cadastro. Use 'Entrar' ou 'Esqueci minha senha'.","auth/weak-password":"Senha fraca: use pelo menos 6 caracteres.",
  "auth/invalid-email":"E-mail inválido.","auth/too-many-requests":"Muitas tentativas. Aguarde alguns minutos.","auth/network-request-failed":"Sem internet.",
  "auth/requires-recent-login":"Por segurança, saia e entre de novo antes de trocar a senha.","permission-denied":"Sem permissão para isso."}; return m[c]||("Erro: "+(e?.message||e)); }

const CAT_DESP = ["Moradia","Contas de consumo","Mercado","Alimentação fora","Carro e transporte","Saúde","Filhos","Educação","Pet","Vestuário","Cuidados pessoais","Igreja e doações","Lazer e viagens","Presentes","Assinaturas","Trabalho e MEI","Clínica/Consultório","Dívidas e acordos","Cartão de crédito","Impostos e taxas","Imprevistos","Reserva e sonhos","Outros gastos"];
const CAT_REC = ["Salário","Atendimentos/Serviços","Freelas e plataformas","Bicos","Apps e pesquisas","13º e férias","Benefícios","Vendas","Rendimentos","Outras receitas"];
const FORMAS = ["Pix","Débito","Crédito","Dinheiro","Boleto","Transferência","Débito automático"];
const TIPOS_CONTA = ["Conta corrente","Poupança","Conta digital","Cartão de crédito","Dinheiro (carteira)","Investimento","Vale/benefício"];

// ---------- estado ----------
let U=null, perfil=null, FID=null, FAM=null;
const D = { lancamentos:[], contas:[], agenda:[], orcamento:[], sonhos:[], dividas:[], categorias:[] };
let unsubs=[]; let view="painel";
const col = c => collection(db,"familias",FID,c);
const ref = (c,id) => doc(db,"familias",FID,c,id);
function mesSel(){ return $("#mes").value || hoje().slice(0,7); }
function noMes(dt, m=mesSel()){ return (dt||"").slice(0,7)===m; }
function categorias(tipo){ const extra=D.categorias.filter(c=>c.tipo===tipo).map(c=>c.nome); return [...new Set([...(tipo==="Despesa"?CAT_DESP:CAT_REC),...extra])]; }
function membrosNomes(){ const i=FAM?.membrosInfo||{}; return ["Família",...Object.values(i).map(x=>x.nome), ...(FAM?.dependentes||[])]; }

// ---------- autenticação ----------
let modoAuth="login";
function telaAuth(m){ modoAuth=m; ["login","signup","reset"].forEach(x=>$("#f-"+x).classList.toggle("hidden",x!==m)); $("#auth-msg").textContent=""; }
document.querySelectorAll("[data-auth]").forEach(a=>a.onclick=e=>{e.preventDefault();telaAuth(a.dataset.auth);});
function msgAuth(t,err){ const m=$("#auth-msg"); m.textContent=t; m.classList.toggle("err",!!err); }
$("#f-login").onsubmit=async e=>{e.preventDefault(); try{ await signInWithEmailAndPassword(auth,$("#l-email").value.trim(),$("#l-pass").value);}catch(x){msgAuth(erroPt(x),1);} };
$("#f-signup").onsubmit=async e=>{e.preventDefault(); try{
  const c=await createUserWithEmailAndPassword(auth,$("#s-email").value.trim(),$("#s-pass").value);
  await updateProfile(c.user,{displayName:$("#s-name").value.trim()}); await sendEmailVerification(c.user);
}catch(x){msgAuth(erroPt(x),1);} };
$("#f-reset").onsubmit=async e=>{e.preventDefault(); try{ await sendPasswordResetEmail(auth,$("#r-email").value.trim()); msgAuth("Pronto! Enviamos um link para criar nova senha. Veja também a caixa de spam."); }catch(x){msgAuth(erroPt(x),1);} };
$("#btn-recheck").onclick=async()=>{ await auth.currentUser?.reload(); await auth.currentUser?.getIdToken(true); iniciar(auth.currentUser); };
$("#btn-resend").onclick=async()=>{ try{ await sendEmailVerification(auth.currentUser); toast("E-mail de confirmação reenviado."); }catch(x){toast(erroPt(x));} };
$("#btn-logout2").onclick=()=>signOut(auth);
$("#nav-sair").onclick=()=>signOut(auth);

function mostrar(id){ ["auth","wait","app"].forEach(x=>$("#"+x).classList.toggle("hidden",x!==id)); }
onAuthStateChanged(auth,u=>iniciar(u));

async function iniciar(u){
  unsubs.forEach(f=>f()); unsubs=[]; U=u; FID=null; FAM=null;
  if(!u){ mostrar("auth"); telaAuth("login"); return; }
  if(!u.emailVerified){ $("#wait-msg").innerHTML=`Enviamos um e-mail de confirmação para <b>${esc(u.email)}</b>. Abra o link (veja o spam também) e depois toque em "Já confirmei".`; mostrar("wait"); return; }
  const pr=doc(db,"usuarios",u.uid); let s=await getDoc(pr);
  if(!s.exists()){ await setDoc(pr,{nome:u.displayName||u.email.split("@")[0],email:u.email.toLowerCase(),familiaId:null,criadoEm:serverTimestamp()}); s=await getDoc(pr); }
  perfil=s.data();
  if(perfil.familiaId){ const f=await getDoc(doc(db,"familias",perfil.familiaId)).catch(()=>null); if(f&&f.exists()&&(f.data().membros||[]).includes(u.uid)){ FID=perfil.familiaId; } }
  if(!FID){ return telaSemFamilia(); }
  unsubs.push(onSnapshot(doc(db,"familias",FID),d=>{ FAM=d.data(); cabecalho(); }));
  for(const c of Object.keys(D)){ unsubs.push(onSnapshot(col(c),q=>{ D[c]=q.docs.map(x=>({id:x.id,...x.data()})); render(); })); }
  mostrar("app"); if(!$("#mes").value) $("#mes").value=hoje().slice(0,7); render();
}
function cabecalho(){ $("#fam-nome").textContent=FAM?.nome||""; document.title="Gestão Financeira Familiar · "+(FAM?.nome||""); }

async function telaSemFamilia(){
  mostrar("wait");
  let convite=null; try{ const c=await getDoc(doc(db,"convites",U.email.toLowerCase())); if(c.exists()) convite=c.data(); }catch(e){}
  $("#wait-msg").innerHTML = `<p>Olá, <b>${esc(perfil.nome)}</b>!</p>` +
   (convite?`<p>Você foi convidado(a) para a família <b>${esc(convite.nomeFamilia)}</b>.</p><button class="btn primary" id="aceitar">Entrar nessa família</button><hr>`:"") +
   `<p>Ou crie o espaço da sua família:</p><label style="text-align:left">Sobrenome da família (ex.: Cirilo Marques)<input id="nf-nome"></label><button class="btn primary" id="criar-fam">Criar minha família</button>`;
  $("#btn-recheck").classList.add("hidden"); $("#btn-resend").classList.add("hidden");
  if(convite) $("#aceitar").onclick=async()=>{ try{
    await updateDoc(doc(db,"familias",convite.familiaId),{membros:arrayUnion(U.uid),[`membrosInfo.${U.uid}`]:{nome:perfil.nome,email:U.email.toLowerCase(),papel:"membro"}});
    await updateDoc(doc(db,"usuarios",U.uid),{familiaId:convite.familiaId}); await deleteDoc(doc(db,"convites",U.email.toLowerCase())).catch(()=>{});
    restaurarBotoes(); iniciar(U);
  }catch(x){toast(erroPt(x));} };
  $("#criar-fam").onclick=async()=>{ const nome=$("#nf-nome").value.trim(); if(!nome) return toast("Digite o nome da família.");
    try{ const r=await addDoc(collection(db,"familias"),{nome,dono:U.uid,membros:[U.uid],membrosInfo:{[U.uid]:{nome:perfil.nome,email:U.email.toLowerCase(),papel:"administrador"}},dependentes:[],criadoEm:serverTimestamp()});
      await updateDoc(doc(db,"usuarios",U.uid),{familiaId:r.id}); restaurarBotoes(); iniciar(U); }catch(x){toast(erroPt(x));} };
}
function restaurarBotoes(){ $("#btn-recheck").classList.remove("hidden"); $("#btn-resend").classList.remove("hidden"); }

// ---------- navegação ----------
document.querySelectorAll("[data-view]").forEach(a=>a.onclick=()=>{ view=a.dataset.view; $("#nav").classList.remove("open"); render(); window.scrollTo(0,0); });
$("#menu-btn").onclick=()=>$("#nav").classList.toggle("open");
$("#mes").onchange=()=>render();
function render(){ if(!FID) return; document.querySelectorAll("[data-view]").forEach(a=>a.classList.toggle("active",a.dataset.view===view)); ( VIEWS[view]||VIEWS.painel )(); }

// ---------- modal genérico ----------
function abrirModal(html,onOpen){ $("#modal-body").innerHTML=html; $("#modal").classList.remove("hidden"); onOpen&&onOpen(); }
function fecharModal(){ $("#modal").classList.add("hidden"); }
$("#modal").onclick=e=>{ if(e.target.id==="modal") fecharModal(); };
const opts=(arr,sel)=>arr.map(o=>`<option ${o===sel?"selected":""}>${esc(o)}</option>`).join("");
const optsContas=sel=>`<option value="">—</option>`+D.contas.map(c=>`<option value="${c.id}" ${c.id===sel?"selected":""}>${esc(c.nome)}</option>`).join("");
const nomeConta=id=>D.contas.find(c=>c.id===id)?.nome||"";

// ---------- saldos ----------
function saldoConta(c){ let s=num(c.saldoInicial);
  for(const l of D.lancamentos){ if(l.pago===false) continue;
    if(l.tipo==="Receita"&&l.conta===c.id) s+=num(l.valor);
    if(l.tipo==="Despesa"&&l.conta===c.id) s-=num(l.valor);
    if(l.tipo==="Transferência"){ if(l.conta===c.id) s-=num(l.valor); if(l.contaDestino===c.id) s+=num(l.valor); } }
  return s; }
function totais(m=mesSel()){ let r=0,d=0; for(const l of D.lancamentos){ if(!noMes(l.data,m)) continue; if(l.tipo==="Receita") r+=num(l.valor); if(l.tipo==="Despesa") d+=num(l.valor);} return {r,d,s:r-d}; }

// ---------- PAINEL ----------
const VIEWS={};
VIEWS.painel=()=>{
  const {r,d,s}=totais(); const tot=D.contas.filter(c=>c.tipo!=="Cartão de crédito").reduce((a,c)=>a+saldoConta(c),0);
  const pend=D.agenda.filter(a=>!a.pago&&a.tipo!=="receber"); const venc=pend.filter(a=>a.vencimento<hoje()); const prox=pend.filter(a=>a.vencimento>=hoje()&&a.vencimento<=addDias(hoje(),7));
  const porCat={}; D.lancamentos.filter(l=>l.tipo==="Despesa"&&noMes(l.data)).forEach(l=>porCat[l.categoria]=(porCat[l.categoria]||0)+num(l.valor));
  const cats=Object.entries(porCat).sort((a,b)=>b[1]-a[1]); const max=cats[0]?.[1]||1;
  $("#main").innerHTML=`<h2>Painel de ${mesNome(mesSel())}</h2>
  <div class="cards">
   <div class="card"><div class="lbl">Entradas do mês</div><div class="val pos">${brl(r)}</div></div>
   <div class="card"><div class="lbl">Saídas do mês</div><div class="val neg">${brl(d)}</div></div>
   <div class="card"><div class="lbl">Sobra do mês</div><div class="val ${s<0?"neg":"pos"}">${brl(s)}</div></div>
   <div class="card"><div class="lbl">Dinheiro nas contas</div><div class="val">${brl(tot)}</div></div>
   <div class="card"><div class="lbl">Contas vencidas</div><div class="val ${venc.length?"neg":""}">${venc.length} · ${brl(venc.reduce((a,x)=>a+num(x.valor),0))}</div></div>
   <div class="card"><div class="lbl">Vencem em 7 dias</div><div class="val warn">${prox.length} · ${brl(prox.reduce((a,x)=>a+num(x.valor),0))}</div></div>
  </div>
  <div class="box"><h3>Próximos vencimentos</h3>${tabelaAgenda([...venc,...prox].sort((a,b)=>a.vencimento.localeCompare(b.vencimento)),true)||'<p class="muted">Nada vencendo nos próximos 7 dias. 🎉</p>'}</div>
  <div class="box"><h3>Para onde foi o dinheiro</h3>${cats.map(([c,v])=>`<div class="chart-row"><span class="name">${esc(c)}</span><div class="bar"><span style="width:${v/max*100}%"></span></div><span class="v">${brl(v)}</span></div>`).join("")||'<p class="muted">Nenhum gasto lançado neste mês.</p>'}</div>
  <div class="box"><h3>Sonhos</h3>${D.sonhos.map(x=>{const p=Math.min(100,num(x.guardado)/Math.max(1,num(x.valor))*100);return `<div class="chart-row"><span class="name">${esc(x.nome)}</span><div class="bar"><span style="width:${p}%"></span></div><span class="v">${p.toFixed(0)}%</span></div>`;}).join("")||'<p class="muted">Cadastre os sonhos da família em "Sonhos e metas".</p>'}</div>
  <div class="actions" style="margin-top:14px"><button class="btn primary" onclick="novoLanc('Despesa')">+ Gasto</button><button class="btn" onclick="novoLanc('Receita')">+ Entrada</button><button class="btn" onclick="window.print()">Exportar PDF</button></div>`;
};
function mesNome(m){ const [a,b]=m.split("-"); return new Date(a,b-1,1).toLocaleDateString("pt-BR",{month:"long",year:"numeric"}); }

// ---------- LANÇAMENTOS ----------
let filtro={tipo:"",cat:"",conta:"",quem:"",busca:""};
VIEWS.lancamentos=()=>{
  let L=D.lancamentos.filter(l=>noMes(l.data)).sort((a,b)=>(b.data||"").localeCompare(a.data||""));
  if(filtro.tipo) L=L.filter(l=>l.tipo===filtro.tipo); if(filtro.cat) L=L.filter(l=>l.categoria===filtro.cat);
  if(filtro.conta) L=L.filter(l=>l.conta===filtro.conta); if(filtro.quem) L=L.filter(l=>l.quem===filtro.quem);
  if(filtro.busca) L=L.filter(l=>(l.descricao+" "+(l.obs||"")+" "+(l.local||"")).toLowerCase().includes(filtro.busca.toLowerCase()));
  const tr=L.filter(l=>l.tipo==="Receita").reduce((a,l)=>a+num(l.valor),0), td=L.filter(l=>l.tipo==="Despesa").reduce((a,l)=>a+num(l.valor),0);
  $("#main").innerHTML=`<h2>Lançamentos · ${mesNome(mesSel())}</h2>
  <div class="toolbar">
   <label>Tipo<select id="f-tipo"><option value="">Todos</option>${opts(["Despesa","Receita","Transferência"],filtro.tipo)}</select></label>
   <label>Categoria<select id="f-cat"><option value="">Todas</option>${opts([...categorias("Despesa"),...categorias("Receita")],filtro.cat)}</select></label>
   <label>Conta<select id="f-conta">${optsContas(filtro.conta).replace("—","Todas")}</select></label>
   <label>Quem<select id="f-quem"><option value="">Todos</option>${opts(membrosNomes(),filtro.quem)}</select></label>
   <label>Buscar<input id="f-busca" value="${esc(filtro.busca)}" placeholder="descrição, local..."></label>
  </div>
  <div class="actions" style="margin-top:10px"><button class="btn primary" onclick="novoLanc('Despesa')">+ Gasto</button><button class="btn" onclick="novoLanc('Receita')">+ Entrada</button><button class="btn" onclick="novoLanc('Transferência')">⇄ Transferência</button><button class="btn" onclick="exportarExcel('lancamentos')">Excel</button><button class="btn" onclick="window.print()">PDF</button></div>
  <div class="box"><p>Entradas <b class="pos">${brl(tr)}</b> · Saídas <b class="neg">${brl(td)}</b> · Saldo <b>${brl(tr-td)}</b> · ${L.length} lançamento(s)</p>
  <table><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th>Quem</th><th class="num">Valor</th><th></th></tr>
  ${L.map(l=>`<tr><td>${dBR(l.data)}</td><td>${esc(l.descricao)}${l.local?`<br><span class="muted">📍 ${esc(l.local)}</span>`:""}${l.anexos?.length?` 📎${l.anexos.length}`:""}</td><td>${esc(l.categoria||l.tipo)}</td><td>${esc(nomeConta(l.conta))}${l.contaDestino?" → "+esc(nomeConta(l.contaDestino)):""}<br><span class="muted">${esc(l.forma||"")}</span></td><td>${esc(l.quem||"")}</td><td class="num ${l.tipo==="Receita"?"pos":l.tipo==="Despesa"?"neg":""}">${l.tipo==="Despesa"?"-":""}${brl(l.valor)}</td><td><button class="btn sm" onclick="editarLanc('${l.id}')">Abrir</button></td></tr>`).join("")}
  </table>${L.length?"":'<p class="muted">Nenhum lançamento neste mês com esses filtros.</p>'}</div>`;
  ["tipo","cat","conta","quem"].forEach(k=>$("#f-"+k).onchange=e=>{filtro[k]=e.target.value;render();});
  $("#f-busca").onchange=e=>{filtro.busca=e.target.value;render();};
};
window.novoLanc=(tipo,pre={})=>formLanc({tipo,data:hoje(),quem:"Família",pago:true,...pre});
window.editarLanc=id=>formLanc(D.lancamentos.find(l=>l.id===id));
function formLanc(l){
  const t=l.tipo; const cats=t==="Transferência"?[]:categorias(t);
  abrirModal(`<h3>${l.id?"Editar":"Novo"} lançamento · ${t}</h3><form id="fl">
   <div class="grid2"><label>Data<input type="date" name="data" value="${l.data||hoje()}" required></label><label>Valor (R$)<input name="valor" inputmode="decimal" value="${l.valor??""}" required></label></div>
   <label>Descrição<input name="descricao" value="${esc(l.descricao||"")}" required placeholder="Ex.: Mercado do mês"></label>
   ${t!=="Transferência"?`<div class="grid2"><label>Categoria<select name="categoria">${opts(cats,l.categoria)}</select></label><label>Detalhe<input name="detalhe" value="${esc(l.detalhe||"")}" placeholder="Ex.: gasolina"></label></div>`:""}
   <div class="grid2"><label>${t==="Transferência"?"Sai da conta":"Conta"}<select name="conta">${optsContas(l.conta)}</select></label>
   ${t==="Transferência"?`<label>Vai para a conta<select name="contaDestino">${optsContas(l.contaDestino)}</select></label>`:`<label>Forma de pagamento<select name="forma">${opts(FORMAS,l.forma)}</select></label>`}</div>
   <div class="grid2"><label>Quem<select name="quem">${opts(membrosNomes(),l.quem)}</select></label><label>Onde (loja/local)<input name="local" value="${esc(l.local||"")}"></label></div>
   <label>Observação<textarea name="obs">${esc(l.obs||"")}</textarea></label>
   <label>Anexos (foto, PDF, Word, Excel… JPEG/PNG são reduzidos automaticamente)<input type="file" id="fl-arq" multiple></label>
   <div id="fl-anexos">${(l.anexos||[]).map(a=>`<div><a href="#" onclick="verAnexo('${a.id}');return false">📎 ${esc(a.nome)}</a></div>`).join("")}</div>
   <div class="actions">${l.id?`<button type="button" class="btn ghost" id="fl-del">Excluir</button>`:""}<button type="button" class="btn" onclick="fecharModal()">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  window.fecharModal=fecharModal;
  if(l.id) $("#fl-del").onclick=async()=>{ if(!confirm("Excluir este lançamento?")) return; for(const a of l.anexos||[]) await deleteDoc(ref("anexos",a.id)).catch(()=>{}); await deleteDoc(ref("lancamentos",l.id)); fecharModal(); toast("Excluído."); };
  $("#fl").onsubmit=async e=>{ e.preventDefault(); const f=Object.fromEntries(new FormData(e.target));
    const dados={...f,tipo:t,valor:num(f.valor),pago:true,atualizadoPor:perfil.nome,atualizadoEm:serverTimestamp()};
    try{ let id=l.id; if(id) await updateDoc(ref("lancamentos",id),dados); else { dados.criadoPor=perfil.nome; id=(await addDoc(col("lancamentos"),dados)).id; }
      const arqs=$("#fl-arq").files; if(arqs.length){ const novos=[]; for(const a of arqs){ const an=await salvarAnexo(a,"lancamentos",id); if(an) novos.push(an);} if(novos.length) await updateDoc(ref("lancamentos",id),{anexos:[...(l.anexos||[]),...novos]}); }
      if(l._agendaId) await pagarAgendaPos(l._agendaId);
      fecharModal(); toast("Salvo!"); }catch(x){ toast(erroPt(x)); } };
}

// ---------- ANEXOS (gravados no próprio banco, até ~700 KB cada) ----------
async function comprimirImagem(file){ const img=await createImageBitmap(file); let w=img.width,h=img.height; const M=1400; if(Math.max(w,h)>M){ const k=M/Math.max(w,h); w=Math.round(w*k); h=Math.round(h*k); }
  const c=document.createElement("canvas"); c.width=w; c.height=h; c.getContext("2d").drawImage(img,0,0,w,h);
  for(const q of [0.8,0.65,0.5,0.4]){ const url=c.toDataURL("image/jpeg",q); if(url.length<900000) return url; } return c.toDataURL("image/jpeg",0.3); }
const lerBase64=f=>new Promise((ok,er)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=er; r.readAsDataURL(f); });
async function salvarAnexo(file,dono,donoId){
  let dados; if(/^image\/(jpeg|png|webp|heic|gif|bmp)/.test(file.type)) dados=await comprimirImagem(file); else { if(file.size>700*1024){ toast(`"${file.name}" passou de 700 KB. Salve no Google Drive e cole o link na observação.`); return null; } dados=await lerBase64(file); }
  const r=await addDoc(col("anexos"),{nome:file.name,tipo:file.type,dados,dono,donoId,criadoEm:serverTimestamp(),criadoPor:perfil.nome});
  return {id:r.id,nome:file.name,tipo:file.type}; }
window.verAnexo=async id=>{ const s=await getDoc(ref("anexos",id)); if(!s.exists()) return toast("Anexo não encontrado."); const a=s.data();
  const b=await (await fetch(a.dados)).blob(); const u=URL.createObjectURL(b); const link=document.createElement("a"); link.href=u; link.target="_blank";
  if(!/^image|pdf/.test(a.tipo)) link.download=a.nome; link.click(); setTimeout(()=>URL.revokeObjectURL(u),60000); };
// anexos são carregados sob demanda; não ficam no D para economizar leituras
D.anexos=undefined; delete D.anexos;

// ---------- CONTAS A PAGAR / RECEBER ----------
function tabelaAgenda(lista,curta){ if(!lista.length) return ""; return `<table><tr><th>Vencimento</th><th>Descrição</th>${curta?"":"<th>Categoria</th><th>Repete</th>"}<th class="num">Valor</th><th>Situação</th><th></th></tr>${lista.map(a=>{
  const st=a.pago?'<span class="tag green">Pago</span>':a.vencimento<hoje()?'<span class="tag red">Vencida</span>':a.vencimento<=addDias(hoje(),7)?'<span class="tag amber">Vence logo</span>':'<span class="tag">A vencer</span>';
  return `<tr><td>${dBR(a.vencimento)}</td><td>${esc(a.descricao)}${a.parcelas?` <span class="muted">(${a.parcelaAtual||1}/${a.parcelas})</span>`:""}</td>${curta?"":`<td>${esc(a.categoria||"")}</td><td>${esc(a.repete||"Não")}</td>`}<td class="num">${brl(a.valor)}</td><td>${st}</td><td style="white-space:nowrap">${a.pago?"":`<button class="btn sm primary" onclick="pagarAgenda('${a.id}')">${a.tipo==="receber"?"Recebi":"Paguei"}</button>`} <button class="btn sm" onclick="editarAgenda('${a.id}')">Abrir</button></td></tr>`;}).join("")}</table>`; }
function viewAgenda(tipo){ const titulo=tipo==="receber"?"Contas a receber":"Contas a pagar";
  const A=D.agenda.filter(a=>(a.tipo||"pagar")===tipo).sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  const venc=A.filter(a=>!a.pago&&a.vencimento<hoje()), aVencer=A.filter(a=>!a.pago&&a.vencimento>=hoje()), pagas=A.filter(a=>a.pago&&noMes(a.pagoEm||a.vencimento));
  $("#main").innerHTML=`<h2>${titulo}</h2><div class="actions"><button class="btn primary" onclick="novaAgenda('${tipo}')">+ Nova conta ${tipo==="receber"?"a receber":"a pagar"}</button><button class="btn" onclick="exportarExcel('agenda')">Excel</button><button class="btn" onclick="window.print()">PDF</button></div>
  <div class="box"><h3>⚠️ Vencidas (${venc.length}) · ${brl(venc.reduce((s,a)=>s+num(a.valor),0))}</h3>${tabelaAgenda(venc)||'<p class="muted">Nenhuma vencida.</p>'}</div>
  <div class="box"><h3>📅 A vencer (${aVencer.length}) · ${brl(aVencer.reduce((s,a)=>s+num(a.valor),0))}</h3>${tabelaAgenda(aVencer)||'<p class="muted">Nada a vencer cadastrado.</p>'}</div>
  <div class="box"><h3>✅ ${tipo==="receber"?"Recebidas":"Pagas"} em ${mesNome(mesSel())} (${pagas.length})</h3>${tabelaAgenda(pagas)||'<p class="muted">Nenhuma neste mês.</p>'}</div>`; }
VIEWS.pagar=()=>viewAgenda("pagar"); VIEWS.receber=()=>viewAgenda("receber");
window.novaAgenda=tipo=>formAgenda({tipo,vencimento:hoje(),repete:"Não"});
window.editarAgenda=id=>formAgenda(D.agenda.find(a=>a.id===id));
function formAgenda(a){ const tipo=a.tipo||"pagar"; const cats=categorias(tipo==="receber"?"Receita":"Despesa");
  abrirModal(`<h3>${a.id?"Editar":"Nova"} conta ${tipo==="receber"?"a receber":"a pagar"}</h3><form id="fa">
   <label>Descrição<input name="descricao" value="${esc(a.descricao||"")}" required placeholder="Ex.: Conta de luz, Parcela acordo"></label>
   <div class="grid2"><label>Vencimento<input type="date" name="vencimento" value="${a.vencimento}" required></label><label>Valor (R$)<input name="valor" inputmode="decimal" value="${a.valor??""}" required></label></div>
   <div class="grid2"><label>Categoria<select name="categoria">${opts(cats,a.categoria)}</select></label><label>Conta que paga/recebe<select name="conta">${optsContas(a.conta)}</select></label></div>
   <div class="grid2"><label>Repete<select name="repete">${opts(["Não","Todo mês","Parcelado"],a.repete)}</select></label><label>Nº de parcelas (se parcelado)<input name="parcelas" type="number" min="1" value="${a.parcelas||""}"></label></div>
   <div class="grid2"><label>Parcela atual<input name="parcelaAtual" type="number" min="1" value="${a.parcelaAtual||1}"></label><label>Avisar quantos dias antes<input name="aviso" type="number" min="0" value="${a.aviso??3}"></label></div>
   <label>Observação<textarea name="obs">${esc(a.obs||"")}</textarea></label>
   <div class="actions">${a.id?`<button type="button" class="btn ghost" id="fa-del">Excluir</button>`:""}<button type="button" class="btn" onclick="fecharModal()">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  if(a.id) $("#fa-del").onclick=async()=>{ if(confirm("Excluir esta conta?")){ await deleteDoc(ref("agenda",a.id)); fecharModal(); } };
  $("#fa").onsubmit=async e=>{ e.preventDefault(); const f=Object.fromEntries(new FormData(e.target));
    const dados={...f,tipo,valor:num(f.valor),parcelas:f.parcelas?parseInt(f.parcelas):null,parcelaAtual:parseInt(f.parcelaAtual||1),aviso:parseInt(f.aviso||0),pago:a.pago||false};
    try{ if(a.id) await updateDoc(ref("agenda",a.id),dados); else await addDoc(col("agenda"),{...dados,criadoPor:perfil.nome}); fecharModal(); toast("Salvo!"); }catch(x){toast(erroPt(x));} }; }
window.pagarAgenda=id=>{ const a=D.agenda.find(x=>x.id===id);
  novoLanc(a.tipo==="receber"?"Receita":"Despesa",{descricao:a.descricao+(a.parcelas?` (${a.parcelaAtual||1}/${a.parcelas})`:""),valor:a.valor,categoria:a.categoria,conta:a.conta,data:hoje(),_agendaId:id}); };
async function pagarAgendaPos(id){ const a=D.agenda.find(x=>x.id===id); if(!a) return;
  await updateDoc(ref("agenda",id),{pago:true,pagoEm:hoje()});
  const prox = a.repete==="Todo mês" || (a.repete==="Parcelado" && (a.parcelaAtual||1) < (a.parcelas||1));
  if(prox){ const {id:_,...resto}=a; await addDoc(col("agenda"),{...resto,vencimento:addMeses(a.vencimento,1),pago:false,pagoEm:null,parcelaAtual:a.repete==="Parcelado"?(a.parcelaAtual||1)+1:null}); } }

// ---------- BANCOS E CARTÕES ----------
VIEWS.bancos=()=>{ const tot=D.contas.filter(c=>c.tipo!=="Cartão de crédito").reduce((s,c)=>s+saldoConta(c),0);
  $("#main").innerHTML=`<h2>Bancos e cartões</h2><div class="actions"><button class="btn primary" onclick="formConta({})">+ Cadastrar conta ou cartão</button></div>
  <div class="cards" style="margin-top:12px">${D.contas.map(c=>{const s=saldoConta(c); return `<div class="card" onclick="formConta(D_contas('${c.id}'))" style="cursor:pointer"><div class="lbl">${esc(c.banco||"")} · ${esc(c.tipo)}</div><b>${esc(c.nome)}</b><div class="val ${s<0?"neg":""}">${c.tipo==="Cartão de crédito"?"Fatura "+brl(-s):brl(s)}</div><div class="muted" style="font-size:12px">${esc(c.titular||"")}${c.tipo==="Cartão de crédito"&&c.vencimento?` · vence dia ${c.vencimento}`:""}${c.limite?` · limite ${brl(c.limite)}`:""}</div></div>`;}).join("")}</div>
  <div class="box"><b>Total em contas (sem cartões): ${brl(tot)}</b><p class="muted">O saldo é calculado a partir do saldo inicial + entradas − saídas lançadas. Para conferir com o banco, use "Ajustar saldo".</p></div>`; };
window.D_contas=id=>D.contas.find(c=>c.id===id);
window.formConta=c=>{ abrirModal(`<h3>${c.id?"Editar":"Nova"} conta / cartão</h3><form id="fc">
  <label>Nome (como vocês chamam)<input name="nome" value="${esc(c.nome||"")}" required placeholder="Ex.: Nubank Pedro"></label>
  <div class="grid2"><label>Banco<input name="banco" value="${esc(c.banco||"")}"></label><label>Tipo<select name="tipo">${opts(TIPOS_CONTA,c.tipo)}</select></label></div>
  <div class="grid2"><label>Titular<select name="titular">${opts(membrosNomes(),c.titular)}</select></label><label>Saldo inicial (R$)<input name="saldoInicial" inputmode="decimal" value="${c.saldoInicial??0}"></label></div>
  <div class="grid2"><label>Limite do cartão (R$)<input name="limite" inputmode="decimal" value="${c.limite??""}"></label><label>Dia de vencimento da fatura<input name="vencimento" type="number" min="1" max="31" value="${c.vencimento??""}"></label></div>
  <label>Agência / conta / observação<input name="obs" value="${esc(c.obs||"")}"></label>
  <div class="actions">${c.id?`<button type="button" class="btn ghost" id="fc-del">Excluir</button><button type="button" class="btn" id="fc-aj">Ajustar saldo</button>`:""}<button type="button" class="btn" onclick="fecharModal()">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  if(c.id){ $("#fc-del").onclick=async()=>{ if(confirm("Excluir esta conta? Os lançamentos continuam.")){ await deleteDoc(ref("contas",c.id)); fecharModal(); } };
    $("#fc-aj").onclick=async()=>{ const real=prompt("Saldo real que aparece no banco hoje (R$):"); if(real===null) return; const dif=num(real)-saldoConta(c);
      if(Math.abs(dif)<0.005) return toast("Já está certinho!"); await addDoc(col("lancamentos"),{tipo:dif>0?"Receita":"Despesa",valor:Math.abs(dif),data:hoje(),descricao:"Ajuste de saldo",categoria:dif>0?"Outras receitas":"Outros gastos",conta:c.id,quem:"Família",pago:true,criadoPor:perfil.nome}); fecharModal(); toast("Saldo ajustado."); }; }
  $("#fc").onsubmit=async e=>{ e.preventDefault(); const f=Object.fromEntries(new FormData(e.target)); const dados={...f,saldoInicial:num(f.saldoInicial),limite:f.limite?num(f.limite):null};
    try{ if(c.id) await updateDoc(ref("contas",c.id),dados); else await addDoc(col("contas"),dados); fecharModal(); toast("Salvo!"); }catch(x){toast(erroPt(x));} }; };

// ---------- ORÇAMENTO ----------
VIEWS.orcamento=()=>{ const lim={}; D.orcamento.forEach(o=>lim[o.categoria]=o);
  const gasto={}; D.lancamentos.filter(l=>l.tipo==="Despesa"&&noMes(l.data)).forEach(l=>gasto[l.categoria]=(gasto[l.categoria]||0)+num(l.valor));
  let tL=0,tG=0; const rows=categorias("Despesa").map(c=>{ const L=num(lim[c]?.limite), G=gasto[c]||0; tL+=L; tG+=G; const p=L?G/L*100:0;
    return `<tr><td>${esc(c)}</td><td class="num"><input style="width:110px;text-align:right" inputmode="decimal" value="${L||""}" data-cat="${esc(c)}" class="orc-in" placeholder="limite"></td><td class="num">${brl(G)}</td><td style="min-width:120px"><div class="bar ${p>100?"over":""}"><span style="width:${Math.min(100,p)}%"></span></div></td><td>${!L?'<span class="muted">—</span>':p>100?'<span class="tag red">Estourou</span>':p>80?'<span class="tag amber">Atenção</span>':'<span class="tag green">Ok</span>'}</td></tr>`; }).join("");
  $("#main").innerHTML=`<h2>Orçamento · ${mesNome(mesSel())}</h2><p class="muted">Digite o limite mensal de cada categoria. Vale para todos os meses.</p>
  <div class="box"><table><tr><th>Categoria</th><th class="num">Limite</th><th class="num">Gasto</th><th></th><th>Situação</th></tr>${rows}
  <tr><th>Total</th><th class="num">${brl(tL)}</th><th class="num">${brl(tG)}</th><th></th><th></th></tr></table></div>`;
  document.querySelectorAll(".orc-in").forEach(i=>i.onchange=async()=>{ const c=i.dataset.cat; const ex=lim[c]; const v=num(i.value);
    if(ex) await updateDoc(ref("orcamento",ex.id),{limite:v}); else await addDoc(col("orcamento"),{categoria:c,limite:v}); toast("Limite salvo."); }); };

// ---------- SONHOS ----------
VIEWS.sonhos=()=>{ $("#main").innerHTML=`<h2>Sonhos e metas</h2><div class="actions"><button class="btn primary" onclick="formSonho({})">+ Novo sonho</button></div>
  <div class="cards" style="margin-top:12px">${D.sonhos.map(s=>{ const p=Math.min(100,num(s.guardado)/Math.max(1,num(s.valor))*100); const falta=Math.max(0,num(s.valor)-num(s.guardado));
    let meses=s.data?Math.max(1,Math.round((new Date(s.data)-new Date())/2629800000)):null;
    return `<div class="card"><b>🌱 ${esc(s.nome)}</b><div class="muted" style="font-size:12px">${esc(s.paraQuem||"Família")}${s.data?" · até "+dBR(s.data):""} · prioridade ${esc(s.prioridade||"média")}</div>
    <div class="bar" style="margin:8px 0"><span style="width:${p}%"></span></div><div>${brl(s.guardado)} de ${brl(s.valor)} (${p.toFixed(0)}%)</div>
    ${falta>0&&meses?`<div class="muted" style="font-size:13px">Guardar ${brl(falta/meses)} por mês</div>`:falta<=0?'<div class="pos">Conquistado! 🎉</div>':""}
    <div class="actions" style="margin-top:8px"><button class="btn sm primary" onclick="guardarSonho('${s.id}')">+ Guardar</button><button class="btn sm" onclick="formSonho(D_sonho('${s.id}'))">Editar</button></div></div>`; }).join("")||'<p class="muted">Cadastrem os sonhos da família: reserva de emergência, viagem, carro, reforma...</p>'}</div>`; };
window.D_sonho=id=>D.sonhos.find(s=>s.id===id);
window.formSonho=s=>{ abrirModal(`<h3>${s.id?"Editar":"Novo"} sonho</h3><form id="fs"><label>Sonho / compra<input name="nome" value="${esc(s.nome||"")}" required></label>
  <div class="grid2"><label>Para quem<select name="paraQuem">${opts(membrosNomes(),s.paraQuem)}</select></label><label>Prioridade<select name="prioridade">${opts(["alta","média","baixa"],s.prioridade||"média")}</select></label></div>
  <div class="grid2"><label>Valor total (R$)<input name="valor" inputmode="decimal" value="${s.valor??""}" required></label><label>Já guardado (R$)<input name="guardado" inputmode="decimal" value="${s.guardado??0}"></label></div>
  <label>Data desejada<input type="date" name="data" value="${s.data||""}"></label><label>Observação<textarea name="obs">${esc(s.obs||"")}</textarea></label>
  <div class="actions">${s.id?`<button type="button" class="btn ghost" id="fs-del">Excluir</button>`:""}<button type="button" class="btn" onclick="fecharModal()">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  if(s.id) $("#fs-del").onclick=async()=>{ if(confirm("Excluir este sonho?")){ await deleteDoc(ref("sonhos",s.id)); fecharModal(); } };
  $("#fs").onsubmit=async e=>{ e.preventDefault(); const f=Object.fromEntries(new FormData(e.target)); const d={...f,valor:num(f.valor),guardado:num(f.guardado)};
    if(s.id) await updateDoc(ref("sonhos",s.id),d); else await addDoc(col("sonhos"),d); fecharModal(); toast("Salvo!"); }; };
window.guardarSonho=async id=>{ const s=D.sonhos.find(x=>x.id===id); const v=prompt(`Quanto guardar para "${s.nome}"? (R$)`); if(!v) return;
  await updateDoc(ref("sonhos",id),{guardado:num(s.guardado)+num(v)}); toast("Guardado! Continue assim 💪"); };

// ---------- DÍVIDAS E ACORDOS ----------
VIEWS.dividas=()=>{ const tot=D.dividas.filter(d=>d.status!=="Quitado").reduce((s,d)=>s+num(d.parcela)*Math.max(0,(num(d.total)||0)-(num(d.pagas)||0)),0);
  $("#main").innerHTML=`<h2>Dívidas e acordos</h2><div class="actions"><button class="btn primary" onclick="formDivida({})">+ Nova dívida/acordo</button></div>
  <div class="box"><p>Falta pagar (parcelas conhecidas): <b class="neg">${brl(tot)}</b> · Parcelas por mês: <b>${brl(D.dividas.filter(d=>d.status==="Ativo").reduce((s,d)=>s+num(d.parcela),0))}</b></p>
  <table><tr><th>Credor</th><th>Descrição</th><th class="num">Parcela</th><th>Pagas</th><th>Vence dia</th><th>Situação</th><th></th></tr>
  ${D.dividas.map(d=>`<tr><td>${esc(d.credor)}</td><td>${esc(d.descricao||"")}</td><td class="num">${brl(d.parcela)}</td><td>${d.pagas||0}/${d.total||"?"}</td><td>${esc(d.dia||"")}</td><td><span class="tag ${d.status==="Atrasado"?"red":d.status==="Quitado"?"green":""}">${esc(d.status||"Ativo")}</span></td><td style="white-space:nowrap"><button class="btn sm primary" onclick="pagarParcela('${d.id}')">Paguei parcela</button> <button class="btn sm" onclick="formDivida(D_div('${d.id}'))">Abrir</button></td></tr>`).join("")}</table></div>`; };
window.D_div=id=>D.dividas.find(d=>d.id===id);
window.formDivida=d=>{ abrirModal(`<h3>${d.id?"Editar":"Nova"} dívida / acordo</h3><form id="fd">
  <div class="grid2"><label>Credor<input name="credor" value="${esc(d.credor||"")}" required placeholder="Ex.: Mercado Livre"></label><label>Descrição<input name="descricao" value="${esc(d.descricao||"")}" placeholder="Ex.: Acordo do cartão"></label></div>
  <div class="grid2"><label>Valor da parcela (R$)<input name="parcela" inputmode="decimal" value="${d.parcela??""}" required></label><label>Dia do vencimento<input name="dia" type="number" min="1" max="31" value="${d.dia??""}"></label></div>
  <div class="grid2"><label>Total de parcelas<input name="total" type="number" min="0" value="${d.total??""}"></label><label>Parcelas pagas<input name="pagas" type="number" min="0" value="${d.pagas??0}"></label></div>
  <label>Situação<select name="status">${opts(["Ativo","Atrasado","Negociando","Quitado"],d.status||"Ativo")}</select></label><label>Observação<textarea name="obs">${esc(d.obs||"")}</textarea></label>
  <label><span><input type="checkbox" name="agenda" ${d.id?"":"checked"} style="width:auto"> Criar lembrete em Contas a pagar</span></label>
  <div class="actions">${d.id?`<button type="button" class="btn ghost" id="fd-del">Excluir</button>`:""}<button type="button" class="btn" onclick="fecharModal()">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  if(d.id) $("#fd-del").onclick=async()=>{ if(confirm("Excluir?")){ await deleteDoc(ref("dividas",d.id)); fecharModal(); } };
  $("#fd").onsubmit=async e=>{ e.preventDefault(); const f=Object.fromEntries(new FormData(e.target)); const ag=!!f.agenda; delete f.agenda;
    const x={...f,parcela:num(f.parcela),total:f.total?parseInt(f.total):null,pagas:parseInt(f.pagas||0),dia:f.dia?parseInt(f.dia):null};
    if(d.id) await updateDoc(ref("dividas",d.id),x); else await addDoc(col("dividas"),x);
    if(ag&&x.dia){ let v=hoje().slice(0,8)+String(x.dia).padStart(2,"0"); if(v<hoje()) v=addMeses(v,1);
      await addDoc(col("agenda"),{tipo:"pagar",descricao:`${x.credor} - ${x.descricao||"parcela"}`,valor:x.parcela,vencimento:v,categoria:"Dívidas e acordos",repete:x.total?"Parcelado":"Todo mês",parcelas:x.total,parcelaAtual:(x.pagas||0)+1,aviso:3,pago:false}); }
    fecharModal(); toast("Salvo!"); }; };
window.pagarParcela=async id=>{ const d=D.dividas.find(x=>x.id===id); const pagas=(d.pagas||0)+1; await updateDoc(ref("dividas",id),{pagas,status:d.total&&pagas>=d.total?"Quitado":"Ativo"});
  novoLanc("Despesa",{descricao:`${d.credor} - parcela ${pagas}${d.total?"/"+d.total:""}`,valor:d.parcela,categoria:"Dívidas e acordos"}); };

// ---------- RELATÓRIOS ----------
VIEWS.relatorios=()=>{ const ano=mesSel().slice(0,4); const meses=[...Array(12)].map((_,i)=>`${ano}-${String(i+1).padStart(2,"0")}`);
  const linhas=meses.map(m=>({m,...totais(m)})); const max=Math.max(1,...linhas.map(l=>Math.max(l.r,l.d)));
  const porCat={}; D.lancamentos.filter(l=>l.tipo==="Despesa"&&(l.data||"").startsWith(ano)).forEach(l=>porCat[l.categoria]=(porCat[l.categoria]||0)+num(l.valor));
  const porQuem={}; D.lancamentos.filter(l=>l.tipo==="Despesa"&&(l.data||"").startsWith(ano)).forEach(l=>porQuem[l.quem||"Família"]=(porQuem[l.quem||"Família"]||0)+num(l.valor));
  const porLocal={}; D.lancamentos.filter(l=>l.tipo==="Despesa"&&l.local&&(l.data||"").startsWith(ano)).forEach(l=>porLocal[l.local]=(porLocal[l.local]||0)+num(l.valor));
  const tot=linhas.reduce((a,l)=>({r:a.r+l.r,d:a.d+l.d}),{r:0,d:0});
  const bloco=(t,o)=>{ const e=Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,15); const mx=e[0]?.[1]||1; return `<div class="box"><h3>${t}</h3>${e.map(([k,v])=>`<div class="chart-row"><span class="name">${esc(k)}</span><div class="bar"><span style="width:${v/mx*100}%"></span></div><span class="v">${brl(v)}</span></div>`).join("")||'<p class="muted">Sem dados.</p>'}</div>`; };
  $("#main").innerHTML=`<h2>Relatório de ${ano}</h2><div class="actions"><button class="btn" onclick="window.print()">Exportar PDF</button><button class="btn" onclick="exportarExcel('tudo')">Excel completo</button></div>
  <div class="cards" style="margin-top:12px"><div class="card"><div class="lbl">Entradas no ano</div><div class="val pos">${brl(tot.r)}</div></div><div class="card"><div class="lbl">Saídas no ano</div><div class="val neg">${brl(tot.d)}</div></div><div class="card"><div class="lbl">Resultado</div><div class="val">${brl(tot.r-tot.d)}</div></div></div>
  <div class="box"><h3>Mês a mês</h3><table><tr><th>Mês</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Sobra</th><th style="width:35%"></th></tr>${linhas.map(l=>`<tr><td>${mesNome(l.m)}</td><td class="num pos">${brl(l.r)}</td><td class="num neg">${brl(l.d)}</td><td class="num">${brl(l.s)}</td><td><div class="bar"><span style="width:${l.d/max*100}%;background:var(--coral)"></span></div></td></tr>`).join("")}</table></div>
  ${bloco("Gastos por categoria no ano",porCat)}${bloco("Gastos por pessoa no ano",porQuem)}${bloco("Onde mais gastamos (lojas/locais)",porLocal)}`; };

// ---------- IMPORTAR / EXPORTAR ----------
VIEWS.importar=()=>{ $("#main").innerHTML=`<h2>Importar e exportar</h2>
  <div class="box"><h3>Importar extrato do banco</h3><p class="muted">No app do banco, baixe o extrato em <b>OFX</b> ou <b>CSV</b> (funciona com quase todos: Nubank, Inter, Caixa, BB, Itaú, Bradesco, Santander, C6, PicPay, Mercado Pago). Se o banco só der PDF, mande o PDF para o Hark que ele converte.</p>
  <div class="grid2"><label>Arquivo (OFX ou CSV)<input type="file" id="imp-arq" accept=".ofx,.csv,.txt"></label><label>Conta<select id="imp-conta">${optsContas("")}</select></label></div><div id="imp-prev"></div></div>
  <div class="box"><h3>Exportar</h3><div class="actions" style="justify-content:flex-start"><button class="btn" onclick="exportarExcel('tudo')">Excel (tudo)</button><button class="btn" onclick="exportarCSV()">CSV dos lançamentos</button><button class="btn" onclick="backupJSON()">Cópia de segurança (backup)</button></div>
  <p class="muted">PDF: abra qualquer tela (Painel, Lançamentos, Relatórios) e toque em "PDF". No celular, escolha "Salvar como PDF".</p></div>`;
  $("#imp-arq").onchange=async e=>{ const f=e.target.files[0]; if(!f) return; const txt=await f.text(); const itens=/<OFX>|<STMTTRN>/i.test(txt)?lerOFX(txt):lerCSV(txt);
    if(!itens.length) return $("#imp-prev").innerHTML='<p class="msg err">Não encontrei lançamentos nesse arquivo.</p>';
    window._imp=itens; $("#imp-prev").innerHTML=`<p>${itens.length} lançamento(s) encontrados. Confira e escolha a categoria:</p><table><tr><th></th><th>Data</th><th>Descrição</th><th class="num">Valor</th><th>Categoria</th></tr>${itens.map((x,i)=>`<tr><td><input type="checkbox" checked data-i="${i}" class="imp-ck" style="width:auto"></td><td>${dBR(x.data)}</td><td>${esc(x.descricao)}</td><td class="num ${x.valor<0?"neg":"pos"}">${brl(x.valor)}</td><td><select data-i="${i}" class="imp-cat">${opts(categorias(x.valor<0?"Despesa":"Receita"),x.valor<0?adivinhaCat(x.descricao):"Outras receitas")}</select></td></tr>`).join("")}</table><button class="btn primary" id="imp-ok">Importar selecionados</button>`;
    $("#imp-ok").onclick=async()=>{ const conta=$("#imp-conta").value; const cats=[...document.querySelectorAll(".imp-cat")]; const cks=[...document.querySelectorAll(".imp-ck")];
      let b=writeBatch(db), n=0, tot=0;
      for(const ck of cks){ if(!ck.checked) continue; const x=_imp[ck.dataset.i]; const r=doc(col("lancamentos"));
        b.set(r,{tipo:x.valor<0?"Despesa":"Receita",valor:Math.abs(x.valor),data:x.data,descricao:x.descricao,categoria:cats[ck.dataset.i].value,conta,quem:"Família",forma:"",pago:true,importado:true,criadoPor:perfil.nome});
        n++; tot++; if(n===400){ await b.commit(); b=writeBatch(db); n=0; } }
      await b.commit(); toast(`${tot} lançamento(s) importados!`); view="lancamentos"; render(); }; }; };
function lerOFX(t){ const out=[]; const blocos=t.split(/<STMTTRN>/i).slice(1);
  for(const b of blocos){ const g=tag=>{ const m=b.match(new RegExp("<"+tag+">([^<\\r\\n]*)","i")); return m?m[1].trim():""; };
    const dt=g("DTPOSTED"); const v=num(g("TRNAMT").replace(",",".")); if(!dt) continue;
    out.push({data:`${dt.slice(0,4)}-${dt.slice(4,6)}-${dt.slice(6,8)}`,valor:v,descricao:g("MEMO")||g("NAME")||"Lançamento"}); } return out; }
function lerCSV(t){ const sep=(t.split("\n")[0].match(/;/g)||[]).length>(t.split("\n")[0].match(/,/g)||[]).length?";":",";
  const linhas=t.trim().split(/\r?\n/).map(l=>l.split(sep).map(c=>c.replace(/^"|"$/g,"").trim())); const cab=linhas[0].map(c=>c.toLowerCase());
  const iD=cab.findIndex(c=>/data|date/.test(c)), iV=cab.findIndex(c=>/valor|amount|quantia/.test(c)), iT=cab.findIndex(c=>/descri|hist|title|estab|memo|lan/.test(c));
  if(iD<0||iV<0) return []; return linhas.slice(1).filter(l=>l[iD]).map(l=>{ let d=l[iD]; if(/^\d{2}\/\d{2}\/\d{4}/.test(d)) d=d.slice(6,10)+"-"+d.slice(3,5)+"-"+d.slice(0,2); return {data:d.slice(0,10),valor:num(l[iV]),descricao:l[iT]||"Lançamento"}; }); }
function adivinhaCat(s){ s=s.toLowerCase(); const r=[[/mercado|super|atacad|assai|carrefour|padaria|açoug|acoug/,"Mercado"],[/posto|combust|shell|ipiranga|petrobras|br mania|uber|99/,"Carro e transporte"],[/farm|drog|droga|raia|pague menos|hospital|clinic|laborat/,"Saúde"],[/ifood|restaur|lanch|pizza|burger|bar /,"Alimentação fora"],[/netflix|spotify|prime|disney|youtube|globoplay/,"Assinaturas"],[/energia|cpfl|elektro|sabesp|agua|água|vivo|claro|tim|oi |internet/,"Contas de consumo"],[/pet|ração|racao|veterin/,"Pet"],[/igreja|dizimo|dízimo|oferta/,"Igreja e doações"],[/das|simples nacional|mei/,"Trabalho e MEI"]]; for(const [re,c] of r) if(re.test(s)) return c; return "Outros gastos"; }
async function carregarXLSX(){ if(window.XLSX) return window.XLSX; window.XLSX=await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs"); return window.XLSX; }
window.exportarExcel=async(o)=>{ try{ const X=await carregarXLSX(); const wb=X.utils.book_new();
  const L=D.lancamentos.slice().sort((a,b)=>(a.data||"").localeCompare(b.data||"")).map(l=>({Data:dBR(l.data),Tipo:l.tipo,Descrição:l.descricao,Categoria:l.categoria||"",Detalhe:l.detalhe||"",Valor:num(l.valor)*(l.tipo==="Despesa"?-1:1),Conta:nomeConta(l.conta),"Conta destino":nomeConta(l.contaDestino),Forma:l.forma||"",Quem:l.quem||"",Local:l.local||"",Observação:l.obs||""}));
  const A=D.agenda.map(a=>({Tipo:a.tipo==="receber"?"A receber":"A pagar",Vencimento:dBR(a.vencimento),Descrição:a.descricao,Valor:num(a.valor),Categoria:a.categoria||"",Repete:a.repete||"",Parcela:a.parcelas?`${a.parcelaAtual||1}/${a.parcelas}`:"",Situação:a.pago?"Pago":"Pendente"}));
  if(o==="lancamentos"||o==="tudo") X.utils.book_append_sheet(wb,X.utils.json_to_sheet(L),"Lançamentos");
  if(o==="agenda"||o==="tudo") X.utils.book_append_sheet(wb,X.utils.json_to_sheet(A),"Contas a pagar e receber");
  if(o==="tudo"){ X.utils.book_append_sheet(wb,X.utils.json_to_sheet(D.contas.map(c=>({Conta:c.nome,Banco:c.banco,Tipo:c.tipo,Titular:c.titular,Saldo:saldoConta(c)}))),"Bancos");
    X.utils.book_append_sheet(wb,X.utils.json_to_sheet(D.sonhos.map(s=>({Sonho:s.nome,Para:s.paraQuem,Valor:num(s.valor),Guardado:num(s.guardado),Data:dBR(s.data)}))),"Sonhos");
    X.utils.book_append_sheet(wb,X.utils.json_to_sheet(D.dividas.map(d=>({Credor:d.credor,Descrição:d.descricao,Parcela:num(d.parcela),Pagas:d.pagas,Total:d.total,Dia:d.dia,Situação:d.status}))),"Dívidas"); }
  X.writeFile(wb,`financeiro-${(FAM?.nome||"familia").replace(/\s+/g,"-")}-${hoje()}.xlsx`); }catch(x){ toast("Não consegui gerar o Excel: "+x.message); } };
window.exportarCSV=()=>{ const L=D.lancamentos.map(l=>[l.data,l.tipo,l.descricao,l.categoria||"",String(num(l.valor)*(l.tipo==="Despesa"?-1:1)).replace(".",","),nomeConta(l.conta),l.quem||""].map(c=>`"${String(c).replace(/"/g,'""')}"`).join(";"));
  baixar(new Blob(["\ufeffData;Tipo;Descrição;Categoria;Valor;Conta;Quem\n"+L.join("\n")],{type:"text/csv"}),`lancamentos-${hoje()}.csv`); };
window.backupJSON=()=>baixar(new Blob([JSON.stringify({familia:FAM?.nome,gerado:new Date().toISOString(),...D},null,1)],{type:"application/json"}),`backup-${hoje()}.json`);
function baixar(blob,nome){ const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=nome; a.click(); }

// ---------- CONFIGURAÇÕES ----------
VIEWS.config=()=>{ const ehAdm=FAM?.dono===U.uid; const membros=Object.entries(FAM?.membrosInfo||{});
  $("#main").innerHTML=`<h2>Configurações</h2>
  <div class="box"><h3>Meu usuário</h3><p>${esc(perfil.nome)} · ${esc(U.email)}</p><div class="grid2"><label>Nome<input id="cf-nome" value="${esc(perfil.nome)}"></label><label>Nova senha<input id="cf-senha" type="password" placeholder="deixe vazio para manter"></label></div><button class="btn primary" id="cf-salvar">Salvar</button></div>
  <div class="box"><h3>Família</h3><label>Nome da família<input id="cf-fam" value="${esc(FAM?.nome||"")}" ${ehAdm?"":"disabled"}></label>
   <p><b>Pessoas com acesso:</b></p><ul>${membros.map(([uid,m])=>`<li>${esc(m.nome)} (${esc(m.email)}) · ${esc(m.papel)} ${ehAdm&&uid!==U.uid?`<button class="btn sm ghost" onclick="removerMembro('${uid}')">remover</button>`:""}</li>`).join("")}</ul>
   ${ehAdm?`<div class="grid2"><label>Convidar por e-mail<input id="cf-conv" type="email" placeholder="ex.: esposa@email.com"></label><div style="display:flex;align-items:end"><button class="btn" id="cf-convidar">Enviar convite</button></div></div><p class="muted">A pessoa cria o usuário dela no app com esse e-mail e aparece o botão "Entrar nessa família".</p>`:""}
   <label>Filhos e dependentes (sem login), separados por vírgula<input id="cf-dep" value="${esc((FAM?.dependentes||[]).join(", "))}" placeholder="Ex.: Maria, Rebeca, Bolota"></label>
   ${ehAdm?'<button class="btn primary" id="cf-fam-salvar">Salvar família</button>':""}</div>
  <div class="box"><h3>Categorias extras</h3><p class="muted">As categorias principais já vêm prontas. Acrescente as suas:</p>
   <div class="grid2"><label>Nova categoria<input id="cat-nome"></label><label>Tipo<select id="cat-tipo"><option>Despesa</option><option>Receita</option></select></label></div><button class="btn" id="cat-add">Adicionar</button>
   <p>${D.categorias.map(c=>`<span class="tag">${esc(c.nome)} (${c.tipo}) <a href="#" onclick="delCat('${c.id}');return false">×</a></span> `).join("")}</p></div>
  <div class="box"><h3>Instalar no notebook e no celular</h3><p>• <b>Notebook (Chrome/Edge):</b> clique no ícone de instalar na barra de endereço (⊕) ou menu ⋮ → "Instalar app". Ele abre como um programa, com ícone.<br>• <b>Android:</b> no Chrome, menu ⋮ → "Adicionar à tela inicial" / "Instalar app".<br>• <b>iPhone:</b> no Safari, Compartilhar → "Adicionar à Tela de Início".</p></div>`;
  $("#cf-salvar").onclick=async()=>{ const n=$("#cf-nome").value.trim(); try{ if(n&&n!==perfil.nome){ await updateDoc(doc(db,"usuarios",U.uid),{nome:n}); await updateProfile(U,{displayName:n}); perfil.nome=n; await updateDoc(doc(db,"familias",FID),{[`membrosInfo.${U.uid}.nome`]:n}); }
    const s=$("#cf-senha").value; if(s){ await updatePassword(U,s); } toast("Salvo!"); }catch(x){toast(erroPt(x));} };
  if(ehAdm){ $("#cf-fam-salvar").onclick=async()=>{ await updateDoc(doc(db,"familias",FID),{nome:$("#cf-fam").value.trim(),dependentes:$("#cf-dep").value.split(",").map(s=>s.trim()).filter(Boolean)}); toast("Família salva."); };
    $("#cf-convidar").onclick=async()=>{ const em=$("#cf-conv").value.trim().toLowerCase(); if(!em) return; try{ await setDoc(doc(db,"convites",em),{familiaId:FID,nomeFamilia:FAM.nome,convidadoPor:perfil.nome,criadoEm:serverTimestamp()}); toast("Convite criado para "+em); }catch(x){toast(erroPt(x));} }; }
  $("#cat-add").onclick=async()=>{ const n=$("#cat-nome").value.trim(); if(!n) return; await addDoc(col("categorias"),{nome:n,tipo:$("#cat-tipo").value}); toast("Categoria criada."); };
};
window.delCat=async id=>{ if(confirm("Remover categoria?")) await deleteDoc(ref("categorias",id)); };
window.removerMembro=async uid=>{ if(!confirm("Remover o acesso dessa pessoa?")) return; const info={...FAM.membrosInfo}; delete info[uid]; await updateDoc(doc(db,"familias",FID),{membros:arrayRemove(uid),membrosInfo:info}); };
window.fecharModal=fecharModal;

// ---------- service worker (instalar como app) ----------
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
