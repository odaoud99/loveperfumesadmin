// Translate interface text in place. Product names, descriptions and form values
// are never passed through this dictionary or rebuilt when the language changes.
(() => {
  const words=window.LoveAdminArabic || {};
  const saved=new WeakMap();
  let language='en';
  try { if(localStorage.getItem('love-admin-language')==='ar') language='ar'; } catch {}
  let observer;
  function translated(source){
    if(Object.prototype.hasOwnProperty.call(words,source))return words[source];
    let m;
    if((m=/^Variant (\d+): (.*), (\d+) ml — stock (\d+), reserved (\d+)$/.exec(source)))return `المتغير ${m[1]}: ${m[2]}، ${m[3]} مل — المخزون ${m[4]}، المحجوز ${m[5]}`;
    if((m=/^Delivery (\d+\.\d{3}) JOD · Total (\d+\.\d{3}) JOD$/.exec(source)))return `التوصيل ${m[1]} د.أ · الإجمالي ${m[2]} د.أ`;
    if((m=/^Edit variant (\d+)$/.exec(source)))return `تعديل المتغير ${m[1]}`;
    if((m=/^Candidate (\d+)$/.exec(source)))return `المنتج المقترح ${m[1]}`;
    return source;
  }
  function textNode(node){
    const parent=node.parentElement;if(!parent||parent.closest('#admin-language,script,style,textarea,input,[contenteditable="true"]')) return;
    let state=saved.get(node);
    if(!state || (node.nodeValue!==state.source && node.nodeValue!==state.rendered)) state={source:node.nodeValue,rendered:node.nodeValue};
    const next=language==='ar'?translated(state.source):state.source;
    state.rendered=next;saved.set(node,state);if(node.nodeValue!==next)node.nodeValue=next;
  }
  function initial(node){if(node.nodeType===3){textNode(node);return;} if(node.nodeType!==1)return; if(node.matches('#products,#inventory-list,#pending-orders,#review-candidates,#flash-campaigns,#staff-list,#delivery-list,#brands,#flash-variants'))return;for(const child of node.childNodes)initial(child);}
  function dynamic(node){
    if(node.nodeType===3){const p=node.parentElement;if(p && (p.closest('button,label,summary,legend,[role=status]')||['notice','sync-result','delivery-message'].includes(p.id)||(p.matches('h2,h3,h4') && p.parentElement?.matches('section'))||/^Variant \d+: .*?, \d+ ml — stock \d+, reserved \d+$/.test(node.nodeValue)||/^Delivery \d+\.\d{3} JOD · Total \d+\.\d{3} JOD$/.test(node.nodeValue)||/^Edit variant \d+$/.test(node.nodeValue)))textNode(node);return;}
    if(node.nodeType!==1)return;
    if(node.matches('input,textarea,select,option,script,style'))return;
    for(const child of node.childNodes)dynamic(child);
  }
  const button=document.createElement('button');button.type='button';button.id='admin-language';
  function apply(){
    document.documentElement.lang=language;document.documentElement.dir=language==='ar'?'rtl':'ltr';
    button.textContent=language==='ar'?'English':'العربية';button.setAttribute('aria-label',language==='ar'?'Switch to English':'التبديل إلى العربية');
    // Only nodes already registered as interface text are revisited; new data is not translated.
    function revisit(n){if(n.nodeType===3){if(saved.has(n))textNode(n);return;}if(n.nodeType===1)for(const c of n.childNodes)revisit(c);}
    revisit(document.body);
    try {localStorage.setItem('love-admin-language',language);}catch{}
  }
  button.addEventListener('click',()=>{language=language==='en'?'ar':'en';apply();});
  initial(document.body);
  document.querySelector('header').insertBefore(button,document.getElementById('logout'));
  apply();
  observer=new MutationObserver(records=>{for(const record of records){if(record.type==='characterData')dynamic(record.target);else for(const node of record.addedNodes)dynamic(node);}});
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});
  const originalConfirm=window.confirm.bind(window), originalPrompt=window.prompt.bind(window);
  window.confirm=message=>originalConfirm(language==='ar'?translated(message):message);
  window.prompt=(message,...args)=>originalPrompt(language==='ar'?translated(message):message,...args);
})();
