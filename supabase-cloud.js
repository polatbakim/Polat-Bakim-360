(function(){
  const config=window.POLAT_BAKIM_CONFIG||{};
  const configured=Boolean(config.supabaseUrl&&config.supabasePublishableKey);
  let client=null,profile=null,version=0,syncReady=false,saveTimer=null,activeSaves=0,subscription=null,initializing=null,pushEnabled=false,queuedState=null,saveRunning=false,realtimeReceiver=null,deferredRemote=false,lastSyncedState=null;
  const listeners=new Set();

  function cloneJson(value){return value===undefined?undefined:JSON.parse(JSON.stringify(value))}
  function sameJson(left,right){return JSON.stringify(left)===JSON.stringify(right)}
  function recordKey(item){if(!item||typeof item!=='object'||Array.isArray(item))return'';for(const key of ['id','technicianId','code'])if(item[key]!==undefined&&item[key]!==null&&String(item[key])!=='')return`${key}:${item[key]}`;return''}
  function mergeRecordArrays(base,local,remote){
    const baseMap=new Map(base.map(item=>[recordKey(item),item])),localMap=new Map(local.map(item=>[recordKey(item),item])),remoteMap=new Map(remote.map(item=>[recordKey(item),item])),keys=[...new Set([...baseMap.keys(),...localMap.keys(),...remoteMap.keys()])],result=[];
    keys.forEach(key=>{const baseHas=baseMap.has(key),localHas=localMap.has(key),remoteHas=remoteMap.has(key),baseItem=baseMap.get(key),localItem=localMap.get(key),remoteItem=remoteMap.get(key);if(!localHas&&baseHas){if(remoteHas&&!sameJson(remoteItem,baseItem))result.push(remoteItem);return}if(!remoteHas&&baseHas){if(localHas&&!sameJson(localItem,baseItem))result.push(localItem);return}if(localHas&&remoteHas)result.push(mergeSnapshotValue(baseItem,localItem,remoteItem));else if(localHas)result.push(localItem);else if(remoteHas)result.push(remoteItem)});return result
  }
  function mergeSnapshotValue(base,local,remote){
    if(sameJson(local,base))return cloneJson(remote);if(sameJson(remote,base))return cloneJson(local);if(sameJson(local,remote))return cloneJson(local);
    if(Array.isArray(local)&&Array.isArray(remote)){const baseArray=Array.isArray(base)?base:[],keyed=[...baseArray,...local,...remote].every(item=>item&&typeof item==='object'&&!Array.isArray(item)&&recordKey(item));if(keyed)return mergeRecordArrays(baseArray,local,remote);const seen=new Set();return[...local,...remote].filter(item=>{const key=JSON.stringify(item);if(seen.has(key))return false;seen.add(key);return true}).map(cloneJson)}
    if(local&&remote&&typeof local==='object'&&typeof remote==='object'&&!Array.isArray(local)&&!Array.isArray(remote)){const source=base&&typeof base==='object'&&!Array.isArray(base)?base:{},result={};new Set([...Object.keys(source),...Object.keys(local),...Object.keys(remote)]).forEach(key=>{const merged=mergeSnapshotValue(source[key],local[key],remote[key]);if(merged!==undefined)result[key]=merged});return result}
    return cloneJson(local)
  }
  function hasPendingWrites(){return Boolean(saveTimer||saveRunning||activeSaves>0||queuedState)}
  function isSnapshotConflict(error){return /SNAPSHOT_CONFLICT/i.test(String(error?.message||error||''))}

  function emit(status,detail={}){
    const payload={status,configured,profile,version,...detail};
    listeners.forEach(fn=>{try{fn(payload)}catch{}});
    window.dispatchEvent(new CustomEvent('polat-cloud-status',{detail:payload}));
  }
  async function init(){
    if(initializing)return initializing;
    initializing=(async()=>{
      if(!configured||config.syncEnabled===false){emit('local');return false}
      try{
        const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
        client=createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
        client.auth.onAuthStateChange((_event,session)=>{if(!session){profile=null;syncReady=false;stopRealtime();emit('signed-out')}});
        const {data}=await client.auth.getSession();
        if(data.session)await loadProfile();else emit('signed-out');
        return true
      }catch(error){emit('error',{message:error.message});return false}
    })();
    return initializing
  }
  async function loadProfile(){
    const {data:{user}}=await client.auth.getUser();
    if(!user){profile=null;emit('signed-out');return null}
    const {data,error}=await client.from('profiles').select('id,email,full_name,role,technician_id,active,manager_access,operator_access,is_admin,must_change_password,visible_pages,delete_permissions,specialty,phone,hourly_rate').eq('id',user.id).single();
    if(error)throw error;profile=data;
    try{await refreshWebPushState()}catch(error){console.warn('Telefon bildirim durumu okunamadı.',error)}
    emit('ready');return profile
  }
  async function signIn(email,password){
    await init();if(!client)throw new Error('Supabase bağlantısı henüz yapılandırılmamış.');
    const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;
    await loadProfile();if(!profile?.active||!profile?.manager_access){await signOut();throw new Error('Bu hesap için yönetici girişi açık değil.');}
    if(profile.must_change_password)stopRealtime();else await startRealtime();return profile
  }
  async function signInOperator(technicianId,password){
    await init();if(!client)throw new Error('Supabase bağlantısı henüz yapılandırılmamış.');
    const domain=config.operatorEmailDomain||'operators.polat.local',email=`${String(technicianId).toLocaleLowerCase('en-US')}@${domain}`;
    const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;
    await loadProfile();if(!profile?.active||!profile?.operator_access||String(profile.technician_id)!==String(technicianId)){await signOut();throw new Error('Supabase operatör hesabı seçilen personelle eşleşmiyor.');}
    if(profile.must_change_password)stopRealtime();else await startRealtime();return profile
  }
  async function signInOperatorEmail(email,password){
    await init();if(!client)throw new Error('Supabase bağlantısı yapılandırılmamış.');
    const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;
    await loadProfile();if(!profile?.active||!profile?.operator_access||!profile.technician_id){await signOut();throw new Error('Bu hesap için operatör girişi açık değil.');}
    if(profile.must_change_password)stopRealtime();else await startRealtime();return profile
  }
  async function listProfiles(){
    await init();if(!client||!profile?.manager_access)return[];
    const {data,error}=await client.from('profiles').select('id,email,full_name,role,technician_id,active,manager_access,operator_access,is_admin,must_change_password,visible_pages,delete_permissions,specialty,phone,hourly_rate').order('full_name');
    if(error)throw error;return data||[]
  }
  async function callManageUser(payload){
    const {data,error}=await client.functions.invoke('manage-user',{body:payload});
    if(error){let message=error.message;try{const body=await error.context?.json();message=body?.error||message}catch{}throw new Error(message)}
    if(data?.error)throw new Error(data.error);return data
  }
  async function manageUser(payload){
    await init();if(!client||!profile?.is_admin)throw new Error('Admin Yönetici yetkisi gerekir.');
    return callManageUser(payload)
  }
  async function changeOwnPassword(currentPassword,newPassword){
    await init();if(!client||!profile?.must_change_password)throw new Error('İlk giriş şifresi değiştirme işlemi beklenmiyor.');
    const result=await callManageUser({action:'change-own-password',currentPassword,newPassword});
    await loadProfile();return result
  }
  async function uploadLayout(file){
    if(!client||!profile?.manager_access)throw new Error('Yönetici girişi gerekir.');
    const path=`scada/main-${crypto.randomUUID()}.pdf`;
    const {error}=await client.storage.from('maintenance-attachments').upload(path,file,{contentType:'application/pdf',upsert:false});
    if(error)throw error;return path
  }
  async function downloadLayout(path){
    if(!client||!profile?.manager_access)throw new Error('Yönetici girişi gerekir.');
    const {data,error}=await client.storage.from('maintenance-attachments').download(path);
    if(error)throw error;return data
  }
  async function deleteLayout(path){
    if(!client||!profile?.manager_access)throw new Error('Yönetici girişi gerekir.');
    const {error}=await client.storage.from('maintenance-attachments').remove([path]);if(error)throw error
  }
  function vapidKeyBytes(value){
    const base64=String(value||'').replace(/-/g,'+').replace(/_/g,'/');
    const decoded=atob(base64.padEnd(Math.ceil(base64.length/4)*4,'='));
    return Uint8Array.from(decoded,character=>character.charCodeAt(0))
  }
  function subscriptionUsesCurrentVapidKey(subscription){
    const storedKey=subscription?.options?.applicationServerKey;
    if(!storedKey)return true;
    const actual=new Uint8Array(storedKey),expected=vapidKeyBytes(config.pushVapidPublicKey);
    return actual.length===expected.length&&actual.every((byte,index)=>byte===expected[index])
  }
  async function refreshWebPushState(){
    pushEnabled=false;
    if(!client||!profile?.active||!config.pushVapidPublicKey||!('Notification' in window)||Notification.permission!=='granted'||!('serviceWorker' in navigator))return false;
    const registration=await navigator.serviceWorker.getRegistration('./');
    const subscription=await registration?.pushManager?.getSubscription();
    if(!subscription||!subscriptionUsesCurrentVapidKey(subscription))return false;
    const {data,error}=await client.from('push_subscriptions').select('endpoint').eq('user_id',profile.id).eq('endpoint',subscription.endpoint).maybeSingle();
    if(error)return false;pushEnabled=Boolean(data);return pushEnabled
  }
  async function enableWebPush(){
    await init();
    if(!client||!profile?.active||profile.must_change_password)throw new Error('Önce aktif hesabınızla giriş yapın.');
    if(!config.pushVapidPublicKey)throw new Error('Arka plan bildirimleri henüz yapılandırılmadı.');
    if(!('serviceWorker' in navigator)||!('PushManager' in window))throw new Error('Bu cihaz Web Push desteklemiyor.');
    if(Notification.permission!=='granted')throw new Error('Önce telefonun bildirim iznini verin.');
    await navigator.serviceWorker.register('./sw.js');
    const registration=await navigator.serviceWorker.ready;
    let subscription=await registration.pushManager.getSubscription();
    if(subscription&&!subscriptionUsesCurrentVapidKey(subscription)){
      const {error:removeError}=await client.from('push_subscriptions').delete().eq('endpoint',subscription.endpoint).eq('user_id',profile.id);
      if(removeError)throw new Error('Eski telefon aboneliği kaldırılamadı: '+removeError.message);
      if(!await subscription.unsubscribe())throw new Error('Eski telefon aboneliği kaldırılamadı. Telefon bildirimlerini kapatıp yeniden açın.');
      subscription=null;
    }
    const created=!subscription;
    subscription=subscription||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidKeyBytes(config.pushVapidPublicKey)});
    const endpoint=new URL(subscription.endpoint);
    if(endpoint.protocol!=='https:'||endpoint.hostname!=='fcm.googleapis.com'){
      if(created)await subscription.unsubscribe();
      throw new Error('Bu tarayıcının bildirim servisi henüz desteklenmiyor. Android Chrome kullanın.');
    }
    const {error}=await client.from('push_subscriptions').upsert({
      endpoint:subscription.endpoint,user_id:profile.id,subscription:subscription.toJSON(),updated_at:new Date().toISOString(),
    },{onConflict:'endpoint'});
    if(error)throw new Error('Telefon Supabase bildirimlerine kaydedilemedi: '+error.message);
    pushEnabled=true;return true
  }
  async function disableWebPush(){
    if(!('serviceWorker' in navigator))return;
    const registration=await navigator.serviceWorker.getRegistration('./');
    const subscription=await registration?.pushManager?.getSubscription();
    if(!subscription)return;
    if(client&&profile)await client.from('push_subscriptions').delete().eq('endpoint',subscription.endpoint);
    await subscription.unsubscribe();pushEnabled=false
  }
  async function listOwnPushEvents(){
    await init();
    if(!client||!profile?.active||!profile.operator_access)throw new Error('Operatör girişi gerekir.');
    const {data,error}=await client.from('push_events')
      .select('id,kind,title,body,target_url,status,created_at')
      .eq('recipient_id',profile.id).order('created_at',{ascending:false}).limit(40);
    if(error)throw new Error('Bildirimler okunamadı: '+error.message);
    return data||[]
  }
  async function signOut(){
    try{await disableWebPush()}catch(error){console.warn('Telefon bildirimi aboneliği kaldırılamadı.',error)}
    if(client)await client.auth.signOut();profile=null;syncReady=false;pushEnabled=false;stopRealtime();emit('signed-out')
  }
  async function pullState(){
    await init();if(!client||!profile?.manager_access)return null;
    emit('syncing');
    const {data,error}=await client.from('app_snapshots').select('payload,version,updated_at').eq('id',config.workspaceId||'polat-bakim-main').maybeSingle();
    if(error)throw error;if(!data){version=0;syncReady=true;emit('empty');return null}
    version=Number(data.version||0);syncReady=true;lastSyncedState=cloneJson(data.payload);emit('synced',{updatedAt:data.updated_at});return data.payload
  }
  async function pushState(payload,expectedVersion=version){
    await init();if(!client||!profile?.manager_access)return null;
    const snapshot=cloneJson(payload);emit('syncing');
    const {data,error}=await client.rpc('save_app_snapshot',{p_id:config.workspaceId||'polat-bakim-main',p_payload:snapshot,p_expected_version:expectedVersion});
    if(error)throw error;version=Number(data?.version??data?.[0]?.version??version+1);syncReady=true;lastSyncedState=snapshot;emit('synced',{updatedAt:new Date().toISOString()});return data
  }
  async function checkLegacyLaborImportGuard(){
    await init();if(!client||!profile?.is_admin||!profile?.manager_access)return false;
    const {data,error}=await client.rpc('legacy_labor_import_guard_v1');
    if(error)return false;
    return data===true
  }
  async function checkOperatorCrewGuard(){
    await init();if(!client||!profile?.operator_access)return false;
    const {data,error}=await client.rpc('operator_crew_guard_v1');
    return !error&&data===true
  }
  async function checkOperatorSharedCompletionGuard(){
    await init();if(!client||!profile?.operator_access)return false;
    const {data,error}=await client.rpc('operator_shared_completion_guard_v2');
    return !error&&data===true
  }
  async function checkOperatorIndividualLaborGuard(){
    await init();if(!client||!profile?.operator_access)return false;
    const {data,error}=await client.rpc('operator_individual_labor_guard_v5');
    return !error&&data===true
  }
  async function pullOperatorState(){
    await init();if(!client||!profile?.operator_access)return null;emit('syncing');
    const workspace=config.workspaceId||'polat-bakim-main';
    const [{data,error},{data:eventRow,error:eventError}]=await Promise.all([client.rpc('get_operator_snapshot',{p_id:workspace}),client.from('app_sync_events').select('version,updated_at').eq('id',workspace).maybeSingle()]);
    if(error)throw error;if(eventError)throw eventError;version=Number(eventRow?.version||0);syncReady=true;emit('synced',{updatedAt:eventRow?.updated_at});return data
  }
  function beginTrackedWrite(){activeSaves++}
  function endTrackedWrite(){activeSaves=Math.max(0,activeSaves-1);if(!hasPendingWrites()&&deferredRemote)setTimeout(refreshDeferredRemote,0)}
  async function pushOperatorOrder(order){
    if(!client||!profile?.operator_access||!order?.id)return null;beginTrackedWrite();emit('syncing');
    try{const {data,error}=await client.rpc('update_operator_order',{p_id:config.workspaceId||'polat-bakim-main',p_order_id:order.id,p_patch:cloneJson(order)});if(error)throw error;version=Number(data||version+1);emit('synced',{updatedAt:new Date().toISOString()});return data}finally{endTrackedWrite()}
  }
  async function pushOperatorLeaveRequest(request){
    if(!client||!profile?.operator_access||!request?.id)return null;beginTrackedWrite();emit('syncing');
    try{const {data,error}=await client.rpc('create_operator_leave_request',{p_id:config.workspaceId||'polat-bakim-main',p_request:cloneJson(request)});if(error)throw error;version=Number(data||version+1);emit('synced',{updatedAt:new Date().toISOString()});return data}finally{endTrackedWrite()}
  }
  async function pushOperatorDeliveryReceipt(deliveryId,receipt){
    if(!client||!profile?.operator_access||!deliveryId||!receipt)return null;beginTrackedWrite();emit('syncing');
    try{const {data,error}=await client.rpc('complete_operator_delivery',{p_id:config.workspaceId||'polat-bakim-main',p_delivery_id:deliveryId,p_receipt:cloneJson(receipt)});if(error)throw error;version=Number(data||version+1);emit('synced',{updatedAt:new Date().toISOString()});return data}finally{endTrackedWrite()}
  }
  function queueState(payload){
    if(!configured||config.syncEnabled===false||!profile?.manager_access||!syncReady)return;
    const snapshot=cloneJson(payload);if(queuedState)queuedState.payload=snapshot;else queuedState={payload:snapshot,base:cloneJson(lastSyncedState)};clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;flushStateQueue()},900)
  }
  async function flushStateQueue(){
    if(saveRunning||!queuedState)return;saveRunning=true;const job=queuedState;queuedState=null;beginTrackedWrite();let savedPayload=job.payload,failed=false;
    try{
      if(job.base&&lastSyncedState&&!sameJson(job.base,lastSyncedState))savedPayload=mergeSnapshotValue(job.base,savedPayload,lastSyncedState);
      try{await pushState(savedPayload)}catch(error){if(!isSnapshotConflict(error))throw error;const conflictBase=job.base,remote=await pullState();savedPayload=mergeSnapshotValue(conflictBase,savedPayload,remote||{});await pushState(savedPayload)}
    }catch(error){failed=true;if(queuedState)queuedState.base=job.base;else queuedState={payload:savedPayload,base:job.base};emit('error',{message:`Kayıt buluta aktarılamadı; otomatik olarak yeniden denenecek. ${error.message||error}`})}
    finally{endTrackedWrite();saveRunning=false}
    if(failed){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;flushStateQueue()},3000);return}
    if(queuedState){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;flushStateQueue()},100);return}
    if(realtimeReceiver)realtimeReceiver(cloneJson(savedPayload));if(deferredRemote)setTimeout(refreshDeferredRemote,0)
  }
  async function refreshDeferredRemote(){
    if(!deferredRemote||hasPendingWrites()||!realtimeReceiver)return;deferredRemote=false;
    try{const remote=profile?.manager_access?await pullState():await pullOperatorState();if(hasPendingWrites()){deferredRemote=true;return}if(remote)realtimeReceiver(remote)}catch(error){emit('error',{message:error.message})}
  }
  async function startRealtime(onRemote){
    if(!client||!profile)return;stopRealtime();realtimeReceiver=onRemote;
    subscription=client.channel('polat-bakim-sync').on('postgres_changes',{event:'*',schema:'public',table:'app_sync_events',filter:`id=eq.${config.workspaceId||'polat-bakim-main'}`},async payload=>{
      const next=payload.new;if(Number(next?.version||0)<=version)return;
      if(hasPendingWrites()){deferredRemote=true;return}
      try{const remote=profile?.manager_access?await pullState():await pullOperatorState();if(hasPendingWrites()){deferredRemote=true;return}if(remote)realtimeReceiver?.(remote);emit('synced',{updatedAt:next.updated_at,remote:true})}catch(error){emit('error',{message:error.message})}
    }).subscribe()
  }
  function stopRealtime(){if(client&&subscription)client.removeChannel(subscription);subscription=null;realtimeReceiver=null;deferredRemote=false}
  function onStatus(fn){listeners.add(fn);return()=>listeners.delete(fn)}
  function getInfo(){return{configured,connected:Boolean(client&&profile),profile,version,syncReady,pendingSave:hasPendingWrites(),pushConfigured:Boolean(config.pushVapidPublicKey),pushEnabled}}

  window.PolatBakimCloud={configured,init,signIn,signInOperator,signInOperatorEmail,listProfiles,manageUser,changeOwnPassword,uploadLayout,downloadLayout,deleteLayout,enableWebPush,disableWebPush,listOwnPushEvents,signOut,pullState,pullOperatorState,pushState,checkLegacyLaborImportGuard,checkOperatorCrewGuard,checkOperatorSharedCompletionGuard,checkOperatorIndividualLaborGuard,pushOperatorOrder,pushOperatorLeaveRequest,pushOperatorDeliveryReceipt,queueState,startRealtime,onStatus,getInfo};
})();
