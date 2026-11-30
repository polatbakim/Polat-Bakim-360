const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8')
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')

test('arıza kapanışı ile yönetim takibi ana iş emri durumundan ayrıdır', () => {
  const start = app.indexOf('function orderResolutionOpen(')
  const end = app.indexOf('function orderManagementLabel(', start)
  const context = vm.createContext({})
  vm.runInContext(app.slice(start, end), context)
  assert.equal(context.orderResolutionOpen({status:'Tamamlandı', resolutionStatus:'open', managementStatus:'Servis Bekleniyor'}), true)
  assert.equal(context.orderResolutionOpen({status:'Tamamlandı', resolutionStatus:'resolved', managementStatus:''}), false)
  assert.equal(context.orderResolutionOpen({status:'Beklemede', resolutionStatus:'open', managementStatus:'Parça Bekliyor'}), true)
})

test('yönetici onayı arıza kapanış tarihi ve takip alanlarını içerir', () => {
  assert.match(html, /name="managerFaultClosedAt"/)
  assert.match(html, /name="managerManagementStatus"/)
  assert.match(html, /name="managerManagementOwnerId"/)
  assert.match(html, /name="managerManagementDueAt"/)
  assert.match(html, /name="managerManagementPurchaseRequestNo"/)
  assert.match(html, /name="managerManagementPurchaseRequestOpenedAt"/)
  assert.match(app, /satın alma talep bilgileri zorunludur/)
  assert.match(app, /managementPurchaseRequestNo/)
  assert.match(app, /managementPurchaseRequestOpenedAt/)
})

test('tüm açık yönetim durumlarında satın alma talep bilgileri zorunlu ve kalıcıdır', () => {
  assert.match(app, /\['managementStatus','managementOwnerId','managementDueAt','managementPurchaseRequestNo','managementPurchaseRequestOpenedAt'\]/)
  assert.match(app, /\['managerManagementStatus','managerManagementOwnerId','managerManagementDueAt','managerManagementPurchaseRequestNo','managerManagementPurchaseRequestOpenedAt'\]/)
  assert.match(app, /order\.managementPurchaseRequestNo=managementPurchaseRequestNo/)
  assert.match(app, /order\.managementPurchaseRequestOpenedAt=managementPurchaseRequestOpenedAt/)
  assert.match(app, /order\.managementPurchaseRequestNo='';order\.managementPurchaseRequestOpenedAt=''/)
  assert.match(app, /value="\$\{escapeHtml\(order\.managementPurchaseRequestNo\|\|''\)\}"/)
  assert.match(app, /managerManagementPurchaseRequestNo\.value=o\.managementPurchaseRequestNo\|\|''/)
})

test('yönetim takibi penceresinde iş emrinin değişiklik geçmişi ikinci sayfada gösterilir', () => {
  assert.match(app, /data-management-page-button="details">Takip Bilgileri/)
  assert.match(app, /data-management-page-button="history">Değişiklik Geçmişi/)
  assert.match(app, /renderOrderTimeline\(order,250\)/)
  assert.match(app, /function setSimpleManagementPage\(/)
  assert.match(app, /submit\.classList\.toggle\('hidden',history\)/)
})

test('arıza kapanmamış işte tarih boş kalır ve yönetim takibi açılabilir', () => {
  const start = app.indexOf('function managerDateTimeInput(')
  const end = app.indexOf('function managerLaborRow(', start)
  const context = vm.createContext({})
  vm.runInContext(app.slice(start, end), context)

  assert.equal(context.managerDateTimeInput('2026-11-25T09:30:00'), '2026-11-25T09:30')
  assert.equal(context.managerDateTimeInput('25.11.2026 09:30'), '2026-11-25T09:30')
  assert.equal(context.managerDateTimeInput('30'), '')
  assert.match(app, /if\(order&&!order\.faultClosedAt\)field\.value=''/)
  assert.match(app, /field\.required=!closed/)
})

test('dashboard, iş emri listesi ve takip konuları aynı yönetim kaydını kullanır', () => {
  assert.match(html, /id="managementTrackingSummary"/)
  assert.match(html, /id="orderManagementFilter"/)
  assert.match(html, /Yönetim Takibi/)
  assert.match(app, /managementTrackingOrders\(\)\.map\(managementFollowUpForOrder\)/)
  assert.match(app, /data-management-status=/)
  assert.match(app, /data-management-drill=/)
})

test('takip konularında talep açılışı otomatik gösterilir ve yalnızca Admin Yönetici düzeltebilir', () => {
  assert.match(html, /name="requestOpenedAt" required/)
  assert.match(html, /yalnızca Admin Yönetici düzeltebilir/)
  assert.match(app, /function followUpRequestOpenedAt\(item\)/)
  assert.match(app, /class="follow-up-opened"><small>Açılış tarihi<\/small>/)
  assert.ok(app.indexOf('class="follow-up-opened"') < app.indexOf('class="follow-up-owner"'))
  assert.match(app, /requestOpenedAt\.readOnly=!isAdminManager\(\)/)
  assert.match(app, /requestOpenedAt=isAdminManager\(\)\?/)
  assert.match(app, /requestOpenedAt:order\.requestOpenedAt\|\|order\.createdAt/)
})

test('tüm takip özetleri tıklanarak ilgili kayıtları süzer', () => {
  assert.match(app, /counts\.open,'Açık','open'/)
  assert.match(app, /counts\.today,'Bugün','today'/)
  assert.match(app, /counts\.overdue,'Geciken','overdue'/)
  assert.match(app, /counts\.completed,'Tamamlanan','completed'/)
  assert.match(app, /followUpStatusFilter=button\.dataset\.followUpSummaryStatus/)
  assert.match(app, /\$\('#followUpStatusFilter'\)\.value=followUpStatusFilter/)
  assert.match(app, /followUpStatusFilter==='today'/)
  assert.match(app, /followUpStatusFilter==='overdue'/)
  assert.match(html, /option value="today">Bugün/)
  assert.match(html, /option value="overdue">Gecikenler/)
})

test('iş emri olan ve olmayan takip satırları aynı sütun genişliklerini kullanır', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8')
  assert.match(css, /grid-template-columns:10px minmax\(280px,2fr\) minmax\(125px,\.65fr\) minmax\(150px,\.8fr\) minmax\(150px,\.8fr\) 250px/)
  assert.match(css, /\.follow-up-actions\{display:flex;align-items:center;justify-content:flex-end/)
})

test('takip türü listesinde servis süreçleri bulunur', () => {
  assert.match(html, /<option>Servis Gelecek<\/option>/)
  assert.match(html, /<option>Servise Gönderilecek<\/option>/)
  assert.match(html, /<option>Serviste<\/option>/)
})

test('takip konuları araması metin ve bağlı iş bilgileriyle birlikte çalışır', () => {
  assert.match(html, /id="followUpSearch" type="search"/)
  assert.match(html, /id="followUpSearchBtn"/)
  assert.match(app, /let followUpSearch = ''/)
  assert.match(app, /followUpSearch\.trim\(\)\.toLocaleLowerCase\('tr-TR'\)/)
  assert.match(app, /item\.id,item\.title,item\.type,item\.ownerName,item\.notificationNo,item\.contact,item\.note/)
  assert.match(app, /linkedOrder&&visibleWorkOrderNo\(linkedOrder\)/)
  assert.match(app, /asset\?\.department,asset\?\.category,asset\?\.location/)
  assert.match(app, /function applyFollowUpSearch\(\)/)
  assert.match(app, /\$\('#followUpSearchBtn'\)\.addEventListener\('click',applyFollowUpSearch\)/)
  assert.match(app, /Aramayla eşleşen takip bulunamadı/)
})

test('takip özet kutuları iki ayırıcı çizgi arasında dikey ortalanır', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8')
  assert.match(css, /\.follow-up-summary\{[^}]*padding:7px 18px/)
})

test('işçiliği bitmiş fakat arızası açık iş SCADA ve makine kartında açık kalır', () => {
  assert.match(app, /state\.orders\.filter\(order=>isActive\(order\)\|\|orderResolutionOpen\(order\)\)/)
  assert.match(app, /openJobs=jobs\.filter\(order=>isActive\(order\)\|\|orderResolutionOpen\(order\)\)/)
  assert.match(app, /order\.faultClosedAt\|\|\(orderResolutionOpen\(order\)\?new Date\(\)\.toISOString\(\):order\.completionTime/)
})
