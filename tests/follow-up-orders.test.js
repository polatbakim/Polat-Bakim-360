const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8')
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')

test('iş emri olmayan açık takipte iş emri oluşturma eylemi görünür', () => {
  const start = app.indexOf('function followUpLinkedOrder(')
  const end = app.indexOf('function renderFollowUps(', start)
  const context = vm.createContext({ state: { orders: [] }, escapeHtml: value => String(value) })
  vm.runInContext(app.slice(start, end), context)
  const withoutOrder = vm.runInContext("followUpActionButtons({id:'TKP-1'},false,false)", context)
  assert.match(withoutOrder, /data-follow-up-order="TKP-1"/)
  context.state.orders.push({ id: 'IE-1' })
  const withOrder = vm.runInContext("followUpActionButtons({id:'TKP-1',linkedOrderId:'IE-1'},false,false)", context)
  assert.match(withOrder, /data-order="IE-1"/)
  assert.doesNotMatch(withOrder, /data-follow-up-order/)
})

test('takip tamamlanmadan önce kullanıcı onayı gerekir', () => {
  const start = app.indexOf('function followUpLinkedOrder(')
  const end = app.indexOf('function deleteFollowUp(', start)
  const item = { id: 'TKP-1', title: 'Servis aranacak', status: 'open' }
  let allow = false
  let saved = 0
  const context = vm.createContext({
    state: { orders: [], followUps: [item] },
    currentApproverId: 'Y1',
    approverById: () => ({ id: 'Y1', name: 'Yönetici' }),
    confirm: () => allow,
    addActivity: () => {},
    appendOrderEvent: () => {},
    saveState: () => { saved++ },
    toast: () => {},
    openSimple: () => {},
    $: () => ({ elements: {} }),
    today: () => '2026-11-16',
    switchView: () => {},
    showOrder: () => {},
  })
  vm.runInContext(app.slice(start, end), context)
  vm.runInContext("toggleFollowUp('TKP-1')", context)
  assert.equal(item.status, 'open')
  assert.equal(saved, 0)
  allow = true
  vm.runInContext("toggleFollowUp('TKP-1')", context)
  assert.equal(item.status, 'completed')
  assert.equal(saved, 1)
})

test('takipten oluşturulan iş emri kısa atama ekranını kullanır ve iki yönlü bağlanır', () => {
  assert.match(app, /openSimple\('follow-up-assign',item\.id\)/)
  assert.match(app, /simpleMode==='follow-up-assign'/)
  assert.match(app, /followUp\.linkedOrderId=id/)
  assert.match(app, /sourceFollowUpId:followUp\.id/)
  assert.match(app, /notificationNo:String\(data\.get\('notificationNo'\)/)
  assert.match(app, /data-follow-up-order/)
})

test('iş emrine bağlı takipte satın alma bilgileri isteğe bağlıdır ve girilirse iş emrine kaydedilir', () => {
  assert.match(html, /class="full" data-linked-follow-up-field>Satın alma talep numarası/)
  assert.match(html, /class="full" data-linked-follow-up-field>Satın alma talep açılış tarihi/)
  assert.match(app, /field\.required=false/)
  assert.doesNotMatch(app, /İş emrine bağlı takipte satın alma talep numarası ve açılış tarihi zorunludur/)
  assert.match(app, /linkedOrder\.managementPurchaseRequestNo=purchaseRequestNo/)
  assert.match(app, /linkedOrder\.managementPurchaseRequestOpenedAt=purchaseRequestOpenedAt/)
  assert.match(app, /notificationNo:String\(data\.get\('notificationNo'\).*purchaseRequestNo,purchaseRequestOpenedAt,requestOpenedAt/)
})

test('satın alma bilgileri iş emri bağlantısı olmasa da görünür ve kaydedilir', () => {
  assert.match(app, /label\.classList\.remove\('hidden'\)/)
  assert.match(app, /field\.disabled=false;field\.required=false/)
  assert.match(app, /purchaseRequestNo=String\(data\.get\('purchaseRequestNo'\)\|\|''\)\.trim\(\)/)
  assert.match(app, /purchaseRequestOpenedAt=String\(data\.get\('purchaseRequestOpenedAt'\)\|\|''\)/)
  assert.match(app, /renderOrderTimeline\(record,250\)/)
})

test('iş emrine bağlı takip penceresi iş emrinin değişiklik geçmişini ikinci sayfada gösterir', () => {
  assert.match(html, /data-follow-up-page-button="details">Takip Bilgileri/)
  assert.match(html, /data-follow-up-page-button="history">Değişiklik Geçmişi/)
  assert.match(app, /renderOrderTimeline\(linkedOrder,250\)/)
  assert.match(app, /function setFollowUpPage\(/)
  assert.match(app, /Bağlı takip konusu güncellendi/)
})

test('takipten iş emri oluştururken normal aranabilir ekipman seçimi kullanılır', () => {
  assert.match(app, /id="followUpAssetSelect"/)
  assert.match(app, /if\(mode==='follow-up-assign'\)enhanceSearchableAssetSelects\(\)/)
  assert.match(app, /fields\.querySelector\('\.searchable-select-input'\)\?\.focus\(\)/)
})

test('bildirim numarası yeni iş emrinin görünen numarası olur', () => {
  const start = app.indexOf('function syncFollowUpOrderNotificationNumbers(')
  const end = app.indexOf('function orderRow(', start)
  const context = vm.createContext({state:{followUps:[{id:'TKP-1',notificationNo:'10017326'}]}})
  vm.runInContext(app.slice(start, end), context)
  assert.equal(vm.runInContext("visibleWorkOrderNo({id:'IE-2026-0001',notificationNo:'10017325'})", context), '10017325')
  assert.equal(vm.runInContext("visibleWorkOrderNo({id:'IE-2026-0002',notificationNo:'',sourceFollowUpId:'TKP-1'})", context), '10017326')
  assert.equal(vm.runInContext("visibleWorkOrderNo({id:'IE-2026-0002',notificationNo:''})", context), 'IE-2026-0002')
  const target={followUps:[{id:'TKP-2',notificationNo:'10017327'}],orders:[{id:'IE-2026-0003',notificationNo:'',sourceFollowUpId:'TKP-2'}]};context.syncFollowUpOrderNotificationNumbers(target);assert.equal(target.orders[0].notificationNo,'10017327');assert.equal(target.orders[0].notificationStatus,'Var')
  assert.match(app, /notificationNo=String\(followUp\.notificationNo\|\|f\.get\('notificationNo'\)\|\|''\)\.trim\(\)/)
  assert.match(app, /secondary=o\.ptNo\|\|o\.type\|\|o\.id/)
})
