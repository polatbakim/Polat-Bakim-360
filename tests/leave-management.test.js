const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.join(__dirname, '..')
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8')
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
const cloud = fs.readFileSync(path.join(root, 'supabase-cloud.js'), 'utf8')
const migration = fs.readFileSync(path.join(root, 'supabase', 'leave-management.sql'), 'utf8')

function extractFunction(name) {
  const start = app.indexOf(`function ${name}(`)
  assert.notEqual(start, -1, `${name} bulunamadı`)
  const bodyStart = app.indexOf('{', app.indexOf(')', start) + 1)
  let depth = 0
  for (let index = bodyStart; index < app.length; index += 1) {
    if (app[index] === '{') depth += 1
    if (app[index] === '}') depth -= 1
    if (depth === 0) return app.slice(start, index + 1)
  }
  throw new Error(`${name} tamamlanamadı`)
}

function leaveContext() {
  const context = vm.createContext({Date})
  vm.runInContext(extractFunction('localDateKey'), context)
  vm.runInContext(extractFunction('leaveDate'), context)
  vm.runInContext(extractFunction('completedServiceYears'), context)
  vm.runInContext(extractFunction('annualLeaveEntitlement'), context)
  vm.runInContext(extractFunction('leaveRenewalDate'), context)
  vm.runInContext(extractFunction('businessDaysBetween'), context)
  return context
}

test('beşinci hizmet yılı tamamlanana kadar 14, sonrasında 20 iş günü hak hesaplanır', () => {
  const context = leaveContext()
  const person = {employmentStartDate:'2021-12-01'}
  assert.equal(context.annualLeaveEntitlement(person, new Date('2026-11-30T12:00:00')), 14)
  assert.equal(context.annualLeaveEntitlement(person, new Date('2026-12-01T12:00:00')), 20)
})

test('izin yenileme tarihi bir sonraki işe giriş yıldönümüdür', () => {
  const context = leaveContext()
  const person = {employmentStartDate:'2021-04-15'}
  assert.equal(context.leaveRenewalDate(person, new Date('2026-03-01T12:00:00')), '2026-04-15')
  assert.equal(context.leaveRenewalDate(person, new Date('2026-04-15T12:00:00')), '2027-04-15')
})

test('izin süresi hafta sonunu iş gününe katmaz', () => {
  const context = leaveContext()
  assert.equal(context.businessDaysBetween('2026-11-27', '2026-12-01'), 3)
  assert.equal(context.businessDaysBetween('2026-11-28', '2026-11-29'), 0)
})

test('operatör ve yönetici izin ekranları ile negatif bakiye alanı bulunur', () => {
  assert.match(html, /class="nav-item" data-view="leave"/)
  assert.match(html, /id="leaveView"/)
  assert.match(html, /id="operatorLeavePanel"/)
  assert.match(html, /id="managerLeaveRequestBtn"/)
  assert.match(html, /id="leaveRequestModal"/)
  assert.match(html, /id="operatorLeaveHistoryBtn"/)
  assert.match(html, /id="managerLeaveHistoryBtn"/)
  assert.match(html, /id="leaveHistoryModal"/)
  assert.match(html, /name="employmentStartDate" type="date"/)
  assert.match(html, /name="leaveBalanceDays" type="number" step="1"/)
  assert.doesNotMatch(html, /name="leaveBalanceDays"[^>]*min=/)
})

test('operatör izin sayfasına genişleyebilir yan menüden ulaşır', () => {
  assert.match(html, /id="operatorPortalMenuBtn"/)
  assert.match(html, /id="operatorPortalMenu"/)
  assert.match(html, /data-operator-portal-view="operator"/)
  assert.match(html, /data-operator-portal-view="leave"/)
  assert.match(app, /\!\['operator','leave'\]\.includes\(view\)/)
  assert.match(app, /const MANAGER_PAGES=\[[^\]]*'manager','leave'/)
})

test('operatör izin talebi yalnızca kontrollü Supabase fonksiyonuyla kaydedilir', () => {
  assert.match(cloud, /function pushOperatorLeaveRequest/)
  assert.match(cloud, /create_operator_leave_request/)
  assert.match(migration, /create or replace function public\.create_operator_leave_request/)
  assert.match(migration, /p_request->>'technicianId'.*tid/)
  assert.match(migration, /item->>'technicianId'=tid/)
  assert.match(migration, /leaveBalanceDays/)
})

test('onaylanan yıllık izin bakiyeden düşülür ve alt sınır uygulanmaz', () => {
  const source = extractFunction('reviewLeaveRequest')
  assert.match(source, /leaveUsesAnnualBalance\(request\.leaveType\)/)
  assert.match(source, /leaveBalanceDays=Number\(technician\.leaveBalanceDays\|\|0\)-Number\(request\.businessDays\|\|0\)/)
  assert.doesNotMatch(source, /Math\.max\(0/)
})

test('izin türü listesi istenen altı seçeneği içerir', () => {
  const match = html.match(/<select name="leaveType"[^>]*>([\s\S]*?)<\/select>/)
  assert.ok(match)
  const options = [...match[1].matchAll(/<option>(.*?)<\/option>/g)].map(item => item[1])
  assert.deepEqual(options, ['Yıllık İzin','Ücretli İzin','Ücretsiz İzin','Ölüm İzni','Doğum İzni','Evlenme İzni'])
  const context = vm.createContext({})
  vm.runInContext(extractFunction('leaveUsesAnnualBalance'), context)
  assert.equal(context.leaveUsesAnnualBalance('Yıllık İzin'), true)
  assert.equal(context.leaveUsesAnnualBalance('Ücretli İzin'), false)
  assert.equal(context.leaveUsesAnnualBalance('Ücretsiz İzin'), false)
  assert.equal(context.leaveUsesAnnualBalance('Ölüm İzni'), false)
})

test('izin geçmişi personel, yıl ve durum bazında filtrelenebilir', () => {
  assert.match(app, /function openLeaveHistory\(/)
  assert.match(app, /function renderLeaveHistory\(/)
  assert.match(html, /id="leaveHistoryPersonFilter"/)
  assert.match(html, /id="leaveHistoryYearFilter"/)
  assert.match(html, /id="leaveHistoryStatusFilter"/)
})
